// The people of the shop film: real human figures on a skeleton (see
// assets/story). pose() puts the hips, feet and hands where they should be and
// works out the knees and elbows, so hands hold things and feet stand on floors.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import customerModel from "../../../assets/story/customer.glb?url";
import customerSkin from "../../../assets/story/customer.webp";
import makerModel from "../../../assets/story/maker.glb?url";
import makerSkin from "../../../assets/story/maker.webp";
import riderModel from "../../../assets/story/rider.glb?url";
import riderSkin from "../../../assets/story/rider.webp";

const FILES = {
  customer: [customerModel, customerSkin],
  maker: [makerModel, makerSkin],
  rider: [riderModel, riderSkin],
};

// In a person's own space: +x is their left, +y up, +z where they face.
const SIDES = [["L", 1], ["R", -1]];
const PARENT = { waist: "hips", chest: "waist", neck: "chest", head: "neck" };
SIDES.forEach(([s]) => Object.assign(PARENT, {
  [`clavicle${s}`]: "chest", [`upperarm${s}`]: `clavicle${s}`, [`forearm${s}`]: `upperarm${s}`, [`hand${s}`]: `forearm${s}`, [`fingers${s}`]: `hand${s}`,
  [`thigh${s}`]: "hips", [`shin${s}`]: `thigh${s}`, [`foot${s}`]: `shin${s}`, [`toes${s}`]: `foot${s}`,
}));
// How the left hand hangs in the model; the right one mirrors it.
const REST_FINGERS = [0.43, -0.48, 0.764];
const REST_PALM = [-0.747, -0.664, 0];
const PALM_FROM_WRIST = 0.085;
const PALM_DEPTH = 0.022;

// How far hip, knee and ankle bend through one stride (two steps), in
// degrees, as measured on walking people. It starts as the heel lands.
const HIP = [[0, 28], [0.1, 26], [0.2, 19], [0.3, 9], [0.4, -1], [0.5, -10], [0.56, -9], [0.63, 0], [0.72, 15], [0.82, 28], [0.9, 31], [1, 28]];
const KNEE = [[0, 4], [0.12, 16], [0.2, 15], [0.3, 9], [0.4, 6], [0.5, 13], [0.6, 36], [0.7, 58], [0.75, 60], [0.85, 36], [0.94, 7], [1, 4]];
const ANKLE = [[0, 1], [0.07, -6], [0.2, 4], [0.4, 10], [0.5, 4], [0.62, -18], [0.72, -8], [0.8, 0], [1, 1]];
export const STRIDE = 1.25;

// The smooth curve through the points, which goes round and round.
const readCurve = (curve, phase) => {
  const at = ((phase % 1) + 1) % 1;
  const next = Math.max(1, curve.findIndex(([t]) => t >= at));
  const [a, b] = [curve[next - 1], curve[next]];
  const before = next > 1 ? curve[next - 2] : [curve.at(-2)[0] - 1, curve.at(-2)[1]];
  const after = next < curve.length - 1 ? curve[next + 1] : [curve[1][0] + 1, curve[1][1]];
  const wide = b[0] - a[0];
  const [slopeA, slopeB] = [((b[1] - before[1]) / (b[0] - before[0])) * wide, ((after[1] - a[1]) / (after[0] - a[0])) * wide];
  const t = (at - a[0]) / wide;
  const [t2, t3] = [t * t, t * t * t];
  return THREE.MathUtils.degToRad((2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * slopeA + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * slopeB);
};

const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const X = vec(1, 0, 0);
const Y = vec(0, 1, 0);
const Z = vec(0, 0, 1);
const around = (axis, angle) => new THREE.Quaternion().setFromAxisAngle(axis, angle);

const frame = (along, side) => {
  const a = along.clone().normalize();
  const b = side.clone().addScaledVector(a, -side.dot(a)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b)));
};
// The turn that brings a part from how it rests to how it should be.
const aim = (restAlong, restSide, along, side) => frame(along, side).multiply(frame(restAlong, restSide).invert());

// Where the elbow points: out, down and back, unless the hand says otherwise.
const poleOf = ({ at, pole }) => pole || vec(Math.sign(at.x) * 0.45, -0.55, -0.7);
const mixHand = (a, b, t) => (t <= 0 ? a : t >= 1 ? b : {
  at: a.at.clone().lerp(b.at, t),
  palm: a.palm.clone().lerp(b.palm, t),
  fingers: a.fingers.clone().lerp(b.fingers, t),
  curl: a.curl + (b.curl - a.curl) * t,
  pole: poleOf(a).clone().lerp(poleOf(b), t),
});

const createPerson = (gltf, map) => {
  const group = new THREE.Group();
  group.add(gltf.scene);
  const bones = {};
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((item) => {
    if (item.isBone) bones[item.name] = item;
    if (!item.isMesh) return;
    item.material = new THREE.MeshStandardMaterial({ map, roughness: 0.82, side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true });
    item.castShadow = true;
    item.receiveShadow = true;
    item.frustumCulled = false;
  });
  const rest = {};
  Object.entries(bones).forEach(([name, bone]) => {
    rest[name] = bone.getWorldPosition(vec(0, 0, 0));
  });

  const turn = {};
  const place = {};
  const set = (name, rotation) => {
    const parent = PARENT[name];
    turn[name] = rotation;
    if (parent) place[name] = rest[name].clone().sub(rest[parent]).applyQuaternion(turn[parent]).add(place[parent]);
  };
  const reach = (from, to, a, b, pole) => {
    const line = to.clone().sub(from);
    const length = Math.min(line.length(), (a + b) * 0.998);
    line.normalize();
    const bend = pole.clone().addScaledVector(line, -pole.dot(line)).normalize();
    const along = (a * a + length * length - b * b) / (2 * length);
    const out = Math.sqrt(Math.max(0, a * a - along * along));
    const upper = line.clone().multiplyScalar(along).addScaledVector(bend, out);
    const lower = line.clone().multiplyScalar(length).sub(upper);
    return { upper, lower, hinge: bend.clone().cross(line) };
  };
  const bone = (from, to) => rest[to].clone().sub(rest[from]);

  const setArm = (s, side, hand) => {
    set(`clavicle${s}`, turn.chest.clone());
    const names = [`upperarm${s}`, `forearm${s}`, `hand${s}`, `fingers${s}`];
    place[names[0]] = rest[names[0]].clone().sub(rest[`clavicle${s}`]).applyQuaternion(turn[`clavicle${s}`]).add(place[`clavicle${s}`]);
    const [upper, lower] = [bone(names[0], names[1]), bone(names[1], names[2])];
    const fingers = hand.fingers.clone().normalize();
    const palm = hand.palm.clone().addScaledVector(fingers, -hand.palm.dot(fingers)).normalize();
    const wrist = hand.at.clone().addScaledVector(fingers, -PALM_FROM_WRIST).addScaledVector(palm, -PALM_DEPTH);
    // A hanging arm pulls its shoulder in and down.
    const hanging = Math.max(0, wrist.clone().sub(place[names[0]]).normalize().y * -1);
    place[names[0]].add(vec(-side * 0.03 * hanging, -0.012 * hanging, 0));
    const shoulder = place[names[0]].clone();
    const bent = reach(shoulder, wrist, upper.length(), lower.length(), hand.pole || vec(side * 0.45, -0.55, -0.7));
    const hinge = upper.clone().cross(lower);
    set(names[0], aim(upper, hinge, bent.upper, bent.hinge));
    place[names[0]] = shoulder;
    const forearm = aim(lower, hinge, bent.lower, bent.hinge);

    const restFingers = vec(REST_FINGERS[0] * side, REST_FINGERS[1], REST_FINGERS[2]);
    const restPalm = vec(REST_PALM[0] * side, REST_PALM[1], REST_PALM[2]);
    const held = aim(restFingers, restPalm, fingers, palm);
    // The forearm takes half of the hand's turning, as real ones do.
    const between = forearm.clone().invert().multiply(held);
    const axis = lower.clone().normalize();
    let twist = 2 * Math.atan2(axis.dot(vec(between.x, between.y, between.z)), between.w);
    if (twist > Math.PI) twist -= Math.PI * 2;
    if (twist < -Math.PI) twist += Math.PI * 2;
    set(names[1], forearm.multiply(around(axis, twist / 2)));
    set(names[2], held);
    set(names[3], held.clone().multiply(around(restFingers.clone().cross(restPalm).normalize(), hand.curl)));
  };

  const setFoot = (s, pitch) => {
    set(`foot${s}`, around(X, pitch));
    // Toes stay flat while the heel lifts.
    set(`toes${s}`, around(X, Math.min(pitch, 0) + Math.max(0, pitch) * 0.35));
  };

  // step: metres walked; amount 0 stands, 1 walks.
  const setSteps = ({ step, amount }, lift) => {
    let lowest = Infinity;
    place.hips.y = rest.hips.y + lift;
    SIDES.forEach(([s, side], i) => {
      const phase = step / STRIDE + i / 2;
      const hip = readCurve(HIP, phase) * amount;
      const knee = readCurve(KNEE, phase) * amount + 0.03;
      const thigh = turn.hips.clone().multiply(around(X, -hip)).multiply(around(Z, -side * 0.1));
      set(`thigh${s}`, thigh);
      set(`shin${s}`, thigh.clone().multiply(around(X, knee)));
      const pitch = (knee - hip) - readCurve(ANKLE, phase) * amount;
      setFoot(s, pitch);
      const ankle = place[`foot${s}`];
      [-0.06, 0.13].forEach((z) => {
        lowest = Math.min(lowest, vec(0, -rest[`foot${s}`].y, z).applyQuaternion(turn[`foot${s}`]).y + ankle.y);
      });
    });
    return lowest;
  };

  const setLegs = (feet) => SIDES.forEach(([s, side], i) => {
    const [upper, lower] = [bone(`thigh${s}`, `shin${s}`), bone(`shin${s}`, `foot${s}`)];
    place[`thigh${s}`] = rest[`thigh${s}`].clone().sub(rest.hips).applyQuaternion(turn.hips).add(place.hips);
    const bent = reach(place[`thigh${s}`], feet[i].at, upper.length(), lower.length(), vec(side * (feet[i].out ?? 0.15), 0.25, 1));
    set(`thigh${s}`, aim(upper, X, bent.upper, bent.hinge));
    set(`shin${s}`, aim(lower, X, bent.lower, bent.hinge));
    setFoot(s, feet[i].pitch || 0);
  });

  const local = (point) => group.worldToLocal(point.clone());

  const person = {
    group,
    eyes: rest.head.y + 0.045,
    hipHeight: rest.hips.y,
    shoulder: rest.upperarmL.clone(),

    // Hanging beside the body; swing moves it to the front or back.
    hang: (i, swing = 0) => {
      const side = SIDES[i][1];
      const { x, y } = rest.upperarmL;
      const low = y - 0.64 * (y / 1.4);
      return { at: vec(side * (x + 0.055), low + Math.abs(swing) * 0.12, 0.05 + swing), palm: vec(-side, 0, -0.15), fingers: vec(-side * 0.06, -1, 0.16 + swing * 0.8), curl: 0.25, pole: vec(side * 0.35, 0, -1) };
    },
    // Both sides of a thing in front; `width` is how wide it is there.
    hold: (i, centre, width, { up = 0, curl = 0.1, inwards = 0.15 } = {}) => {
      const side = SIDES[i][1];
      const middle = local(centre);
      return { at: vec(middle.x + side * (width / 2), middle.y + up, middle.z - 0.02), palm: vec(-side, 0.1, 0.1), fingers: vec(-side * inwards, 0.05, 1), curl };
    },
    mixHand,
    local,

    /**
     * hips [x, y, z] from where they rest (y from the floor, standing if left out)
     * bend, twist, sway: of the upper body; look: a point in the world
     * walk {step, amount} or feet [{at, pitch, out}] (left, right; ankles, own space)
     * hands [left, right] from hang(), hold() or by hand
     */
    pose({ hips, bend = 0, twist = 0, sway = 0, look, lookShare = 1, walk = { step: 0, amount: 0 }, feet, hands }) {
      const stepping = walk.amount * Math.sin((walk.step / STRIDE) * Math.PI * 2);
      place.hips = vec(hips?.[0] || 0, hips?.[1] ?? rest.hips.y, rest.hips.z + (hips?.[2] || 0));
      turn.hips = around(Y, twist * 0.3 - stepping * 0.07).multiply(around(X, bend * 0.35)).multiply(around(Z, sway * 0.5));
      if (feet) setLegs(feet);
      else {
        const lowest = setSteps(walk, 0);
        setSteps(walk, -lowest);
      }
      const lean = bend + walk.amount * 0.045;
      const upper = (share) => around(Y, twist * share + stepping * 0.09 * (share * 2 - 1)).multiply(around(X, lean * (0.35 + share * 0.65))).multiply(around(Z, sway * (1 - share)));
      set("waist", upper(0.5));
      set("chest", upper(1));

      place.neck = rest.neck.clone().sub(rest.chest).applyQuaternion(turn.chest).add(place.chest);
      let [yaw, pitch] = [0, 0];
      if (look) {
        const to = local(look).sub(place.neck.clone().add(vec(0, 0.14, 0.05))).applyQuaternion(around(Y, -twist));
        yaw = THREE.MathUtils.clamp(Math.atan2(to.x, to.z), -1.05, 1.05) * lookShare;
        pitch = THREE.MathUtils.clamp(-Math.atan2(to.y, Math.hypot(to.x, to.z)), -0.5, 0.6) * lookShare;
      }
      const facing = (share) => around(Y, twist + yaw * share).multiply(around(X, lean * (1 - share) + pitch * share));
      set("neck", facing(0.45));
      set("head", facing(1));

      SIDES.forEach(([s, side], i) => setArm(s, side, hands?.[i] || person.hang(i, -stepping * (i ? -1 : 1) * 0.17)));

      Object.entries(bones).forEach(([name, item]) => {
        const parent = PARENT[name];
        if (name.startsWith("upperarm")) item.position.copy(place[name]).sub(place[parent]).applyQuaternion(turn[parent].clone().invert());
        item.quaternion.copy(parent ? turn[parent].clone().invert().multiply(turn[name]) : turn[name]);
      });
      bones.hips.position.copy(place.hips);
    },
    head: bones.head,
    dispose() {
      map.dispose();
      gltf.scene.traverse((item) => item.skeleton?.dispose());
    },
  };
  return person;
};

export const loadPeople = async () => {
  const models = new GLTFLoader();
  const pictures = new THREE.TextureLoader();
  const people = await Promise.all(Object.entries(FILES).map(async ([name, [model, skin]]) => {
    const [gltf, map] = await Promise.all([models.loadAsync(model), pictures.loadAsync(skin)]);
    map.flipY = false;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return [name, createPerson(gltf, map)];
  }));
  return Object.fromEntries(people);
};
