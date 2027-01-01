// The film behind the shop page's title (see PageScene.jsx): the story of one
// order. A customer orders on the phone, we print and pack it, the delivery
// rider picks it up, crosses several cities and brings it to the customer.
//
// Everything stands along one street (x) at its real size in metres, and the
// camera travels with the order. All movement is worked out from the time
// alone, so any moment can be drawn on its own.
import * as THREE from "three";
import { filamentMaterial, glowSprite } from "../../home/hero3d/materials";
import { ORANGE, VASE_HEIGHT, WHITE, createStage, ease, twistedVase, vaseRadius } from "../sceneKit";
import { HAZE, clamp, mix, shotAt, solids, span } from "./kit";
import { loadPeople } from "./people";
import {
  BENCH, DOOR, LANE_Z, PACKING_X, PARKED_X, PRINTER_X, ROOM, STOP_X, TABLE,
  createCities, createDistance, createHome, createRoom, createStreet, createWorkshop, skyPicture,
} from "./places";
import { PARCEL, PLATE_HEIGHT, SCOOTER, WHEEL, createHelmet, createParcel, createPhone, createScooter } from "./things";

// ---------- the script ----------

// Seconds from the start of the film.
const AT = {
  tap: 2.2, sent: 3.1, received: 5,
  print: 5.2, printed: 10.4, grabbed: 11.2, lifted: 11.9, atBox: 13.3, inBox: 14.4, closing: 14.8, closed: 15.7, picked: 16.5,
  atRider: 19.1, given: 19.9, atRack: 21.6, loaded: 22.3, atSeat: 23, seated: 24,
  ride: 24.2, arrived: 34.2,
  standing: 35.3, atParcel: 36, taken: 36.6, atDoor: 38.5, received2: 39.3, atTable: 41, placed: 41.6, opened: 42.5, shown: 43.5,
  fade: 46.8, end: 47.5,
};

const CAPTIONS = [
  [0, "You order on our website"],
  [AT.received, "We 3D print your product"],
  [AT.grabbed, "We pack it and hand it over"],
  [AT.ride, "It travels across the cities"],
  [AT.standing, "Delivered to your door"],
];

// What the camera looks at: [time, x, y, z, distance]. While riding it follows
// the scooter instead.
const SHOTS = [
  [0, 0, 1.12, -1.5, 5.3], [3.1, 0.05, 1.12, -1.5, 4.9], [5.2, 13.1, 1.32, -1.6, 4.4], [6.6, 13.2, 1.3, -1.6, 3.5], [10.4, 13.2, 1.3, -1.7, 3.3],
  [13, 13.75, 1.28, -1.7, 3.6], [15.6, 14.1, 1.25, -1.7, 3.5], [19.1, 17.4, 1.05, -0.6, 5.4], [21.6, 19, 1, 0.5, 5.9], [24.2, 20.2, 1.02, LANE_Z, 6.2],
];
const LAST_SHOTS = [[34.2, 112.3, 1.02, 0.8, 6.4], [38.5, 113.8, 1.04, -0.7, 5.2], [39.5, 113.9, 1.08, -0.8, 5], [41.8, 115.05, 1.15, -1.4, 3.8], [46.8, 115.2, 1.2, -1.5, 3.3]];

const vec = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- walking ----------

const route = (...points) => new THREE.CatmullRomCurve3(points.map(([x, z]) => vec(x, 0, z)), false, "centripetal");
const turnTo = (a, b, t) => a + ((((b - a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI) * t;

// Speeds up, walks steadily and slows down.
const travel = (t, ramp) => {
  const way = t < ramp ? (t * t) / (2 * ramp) : t > 1 - ramp ? 1 - ramp - ((1 - t) ** 2) / (2 * ramp) : t - ramp / 2;
  return way / (1 - ramp);
};

// Brings a person along a route between two times, turning from where they
// faced to where they go and then to `after`. Returns their steps for pose().
const walkAlong = (person, way, time, from, to, before, after) => {
  const t = clamp((time - from) / (to - from));
  const done = travel(t, 0.22);
  const spot = way.getPointAt(done);
  const going = way.getTangentAt(clamp(done));
  const heading = Math.atan2(going.x, going.z);
  const turning = Math.min(0.55, (to - from) * 0.4);
  const facing = turnTo(turnTo(before, heading, span(time, from, from + turning)), after, span(time, to - turning, to));
  person.group.position.copy(spot);
  person.group.rotation.y = facing;
  person.group.updateMatrixWorld(true);
  const amount = span(time, from, from + 0.45) * (1 - span(time, to - 0.45, to));
  return { step: done * way.getLength(), amount };
};

// ---------- the caption ----------

// The words under the film: the part of the story, and how far it is.
const createCaption = (mount) => {
  const caption = document.createElement("div");
  caption.className = "page-scene-caption";
  const words = document.createElement("span");
  const steps = document.createElement("i");
  const bars = CAPTIONS.map(() => {
    const bar = document.createElement("b");
    steps.appendChild(bar);
    return bar;
  });
  caption.append(words, steps);
  mount.appendChild(caption);
  let shown = -1;
  return {
    show(time) {
      const now = CAPTIONS.findLastIndex(([at]) => time >= at);
      if (now !== shown) words.textContent = CAPTIONS[now][1];
      shown = now;
      bars.forEach((bar, i) => {
        const end = CAPTIONS[i + 1]?.[0] ?? AT.fade;
        bar.style.setProperty("--done", clamp((time - CAPTIONS[i][0]) / (end - CAPTIONS[i][0])).toFixed(3));
      });
    },
    remove: () => caption.remove(),
  };
};

// ---------- the film ----------

/** Fills mount with the story and runs it until dispose(). at: the moment shown when still. */
export async function createShopStory(mount, { still = false, at = 29.4 } = {}) {
  const people = await loadPeople();
  const caption = createCaption(mount);

  const stage = createStage(mount, { still, start: still ? at : 0 }, ({ scene, camera, key, canvas }) => {
    key.color.set("#fff0da");
    key.intensity = 2.8;
    scene.environmentIntensity = 0.6;
    scene.add(new THREE.HemisphereLight("#d5e4f4", "#948a78", 1.5));
    const fill = new THREE.DirectionalLight("#fff6ea", 0.9);
    scene.add(fill, fill.target);
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 1, far: 30 });
    key.shadow.mapSize.setScalar(2048);
    key.shadow.normalBias = 0.02;
    camera.near = 0.3;
    camera.far = 120;

    const { customer, maker, rider } = people;
    const room = createRoom();
    const workshop = createWorkshop();
    const home = createHome();
    const scooter = createScooter();
    const parcel = createParcel();
    const screen = createPhone();
    const helmet = createHelmet();
    helmet.position.set(0, 0.07, 0.005);
    rider.head.add(helmet);
    scene.add(
      createStreet(), createCities(), createDistance(), room, workshop.group, home, scooter.group, parcel.group, screen.phone, screen.big,
      customer.group, maker.group, rider.group,
    );
    scene.background = skyPicture();
    scene.fog = new THREE.Fog(HAZE, 18, 78);

    // The product. While it prints, all above the nozzle is hidden.
    const SIZE = 0.2 / VASE_HEIGHT;
    const HEIGHT = 0.2;
    const WIDTH = 0.19;
    const cut = new THREE.Plane(vec(0, -1, 0), 100);
    const plastic = filamentMaterial(ORANGE);
    plastic.clippingPlanes = [cut];
    plastic.clipShadows = true;
    const product = new THREE.Mesh(twistedVase(), plastic);
    product.scale.setScalar(SIZE);
    product.castShadow = true;
    product.receiveShadow = true;

    const glow = glowSprite("#ff7a2a", 0.07);
    // The order on its way to the workshop
    const order = new THREE.Group();
    order.add(solids().box(WHITE, 0.24, 0.17, 0.02, 0, -0.085, 0).box(ORANGE, 0.24, 0.045, 0.024, 0, 0.04, 0).box("#9aa6b8", 0.15, 0.014, 0.024, -0.025, -0.005, 0).box("#9aa6b8", 0.1, 0.014, 0.024, -0.05, -0.045, 0).mesh(0.4));
    const trail = Array.from({ length: 9 }, () => glowSprite("#ff7a2a", 0.3));
    scene.add(product, glow, order, ...trail);

    let fit = 1;
    const resize = (width, tall) => {
      camera.aspect = width / tall;
      fit = Math.max(1, 1.75 / camera.aspect);
      // A little higher and smaller, to leave room for the caption.
      fit *= tall > 300 ? 1.06 : 1.1;
      camera.setViewOffset(width, tall, 0, tall * (tall > 300 ? 0.07 : 0.1), width, tall);
    };

    // ---------- where things are ----------

    const scooterX = (time) => mix(PARKED_X, STOP_X, travel(clamp((time - AT.ride) / (AT.arrived - AT.ride)), 0.16));
    const onScooter = ([x, y, z = 0], side = 1) => scooter.group.localToWorld(vec(x, y, z * side));
    const inFront = (person, height, ahead) => person.group.localToWorld(vec(0, height, ahead));
    const packingPlace = vec(PACKING_X, BENCH.height + PARCEL / 2, BENCH.z);
    const tablePlace = vec(TABLE.x, TABLE.height + PARCEL / 2, TABLE.z);
    const plate = vec(PRINTER_X, BENCH.height + PLATE_HEIGHT, BENCH.z);
    const bothHands = (make) => [0, 1].map(make);

    // ---------- people ----------

    const makerWay = route([13.42, -2.14], [PACKING_X, -2.14]);
    const makerOut = route([PACKING_X, -2.14], [15.3, -2.0], [16.1, -1.15], [17.12, -0.6]);
    const riderToRack = route([18.06, -0.6], [18.75, -0.2], [PARKED_X + SCOOTER.rack[0], 0.56]);
    const riderToSeat = route([PARKED_X + SCOOTER.rack[0], 0.56], [PARKED_X + SCOOTER.seat[0], 0.55]);
    const riderBack = route([STOP_X + SCOOTER.seat[0], 0.55], [STOP_X + SCOOTER.rack[0], 0.56]);
    const riderToDoor = route([STOP_X + SCOOTER.rack[0], 0.56], [112.1, -0.15], [113.32, -0.72]);
    const customerOut = route([DOOR.x, -3.3], [115.5, -2.1], [114.28, -0.76]);
    const customerToTable = route([114.28, -0.76], [114.5, -1.35], [TABLE.x, -1.52]);

    const placeMaker = (time) => {
      if (time < AT.picked) return walkAlong(maker, makerWay, time, AT.lifted, AT.atBox, 0, 0);
      return walkAlong(maker, makerOut, time, AT.picked, AT.atRider, 0, Math.PI / 2);
    };
    const poseMaker = (time, walk) => {
      const eyes = rider.group.localToWorld(vec(0, rider.eyes, 0));
      let hands = bothHands((i) => maker.hang(i, 0));
      let look = plate.clone().add(vec(0, 0.1, 0));
      let bend = 0;
      let twist = 0;
      if (time < AT.picked) {
        // Hands on the bench while it prints, then takes the product to the box
        const rested = bothHands((i) => ({ at: maker.local(vec(maker.group.position.x + (i ? -0.24 : 0.24), BENCH.height + 0.025, -1.78)), palm: vec(0, -1, 0), fingers: vec(i ? 0.25 : -0.25, 0, 1), curl: 0.05 }));
        const atProduct = bothHands((i) => maker.hold(i, product.position.clone().add(vec(0, HEIGHT * 0.55, 0)), WIDTH, { curl: 0.55, inwards: 0.3 }));
        const atFlaps = bothHands((i) => {
          const folded = span(time, AT.closing, AT.closed - 0.15);
          const press = vec(PACKING_X + (i ? -0.07 : 0.07), BENCH.height + PARCEL + 0.03 + Math.sin(folded * Math.PI) * 0.06, BENCH.z + mix(-0.22, -0.02, folded) * (i ? -1 : 1));
          return { at: maker.local(press), palm: vec(0, -1, 0.1), fingers: vec(i ? 0.3 : -0.3, -0.1, 1), curl: 0.1 };
        });
        const atBox = bothHands((i) => maker.hold(i, parcel.centre, PARCEL + 0.012, { up: -0.03 }));
        const grab = span(time, AT.printed + 0.1, AT.grabbed);
        const let1 = span(time, AT.inBox - 0.05, AT.closing + 0.1);
        const take = span(time, AT.closed - 0.1, AT.closed + 0.35);
        hands = bothHands((i) => maker.mixHand(maker.mixHand(maker.mixHand(rested[i], atProduct[i], grab), atFlaps[i], let1), atBox[i], take));
        const reaching = grab * (1 - span(time, AT.grabbed, AT.lifted));
        const packing = span(time, AT.atBox - 0.1, AT.inBox) * (1 - span(time, AT.closed, AT.picked));
        bend = 0.1 + reaching * 0.22 + packing * 0.2 - 0.08 * span(time, AT.grabbed, AT.lifted);
        twist = -0.35 * reaching - 0.14 * (1 - span(time, AT.printed, AT.grabbed));
        const thing = time < AT.inBox ? product.position.clone().add(vec(0, 0.1, 0)) : packingPlace;
        look = plate.clone().add(vec(0, 0.02 + 0.2 * clamp((time - AT.print) / (AT.printed - AT.print)), 0)).lerp(thing, grab);
        // A glance at us while it prints
        const glance = span(time, 7.6, 8) - span(time, 9, 9.4);
        look.lerp(vec(PRINTER_X + 0.9, 1.55, 3), glance);
      } else {
        const empty = span(time, AT.given - 0.25, AT.given + 0.4);
        const wave = span(time, AT.atRack + 0.3, AT.atRack + 0.9);
        hands = bothHands((i) => maker.mixHand(maker.hold(i, parcel.centre.clone(), PARCEL + 0.012, { up: -0.03 }), maker.hang(i, 0), empty));
        if (wave > 0) hands[1] = maker.mixHand(hands[1], waving(time), wave);
        look = eyes.lerp(parcel.centre, 0.3 * (1 - empty));
        if (time < AT.atRider - 0.6) look = inFront(maker, 1.5, 3);
      }
      maker.pose({ walk, hands, look, bend, twist, lookShare: 0.95 });
    };
    const waving = (time) => ({ at: vec(-0.42 + Math.sin(time * 8) * 0.07, 1.56, 0.24), palm: vec(0.1, 0, 1), fingers: vec(Math.sin(time * 8) * 0.28, 1, 0.05), curl: 0.05, pole: vec(-0.5, -1, -0.2) });

    const placeRider = (time, x) => {
      if (time < AT.loaded) return walkAlong(rider, riderToRack, time, AT.given + 0.25, AT.atRack, -Math.PI / 2, 0);
      if (time < AT.atSeat) return walkAlong(rider, riderToSeat, time, AT.loaded, AT.atSeat, 0, Math.PI / 2);
      if (time < AT.standing) {
        const on = span(time, AT.atSeat, AT.seated) - span(time, AT.arrived, AT.standing - 0.1);
        rider.group.position.set(x + SCOOTER.seat[0], 0, mix(0.55, LANE_Z, clamp(on * 1.5 - 0.3)));
        rider.group.rotation.y = Math.PI / 2;
        rider.group.updateMatrixWorld(true);
        return { on };
      }
      if (time < AT.taken) return walkAlong(rider, riderBack, time, AT.standing, AT.atParcel, Math.PI / 2, 0);
      return walkAlong(rider, riderToDoor, time, AT.taken, AT.atDoor, 0, Math.PI / 2 - 0.2);
    };
    const poseRider = (time, { on, ...walk }) => {
      const atBox = bothHands((i) => rider.hold(i, parcel.centre, PARCEL + 0.012, { up: -0.03 }));
      const down = bothHands((i) => rider.hang(i, 0));
      if (on !== undefined) {
        // Steps through the front, sits down, and rides with both feet on the floor
        const ride = span(time, AT.ride, AT.ride + 1) * (1 - span(time, AT.arrived - 0.8, AT.arrived));
        const seated = clamp(on * 1.4 - 0.4);
        const feet = [0, 1].map((i) => {
          const share = clamp(i ? on * 1.9 : on * 1.9 - 0.9);
          const side = i ? 1 : -1;
          const ground = vec(rider.group.position.x, 0.075, 0.55 + side * 0.1);
          const floor = onScooter([SCOOTER.floor[0] + (i ? 0.02 : -0.03), SCOOTER.floor[1] + 0.075, SCOOTER.floor[2] * side]);
          const spot = ground.lerp(floor, ease(share));
          spot.y += Math.sin(Math.PI * share) * 0.16;
          return { at: rider.local(spot), pitch: Math.sin(Math.PI * share) * 0.25, out: 0.25 };
        });
        const grips = [-1, 1].map((side) => ({ at: rider.local(onScooter([SCOOTER.grip[0] + 0.01, SCOOTER.grip[1] + 0.005, SCOOTER.grip[2] * side])), palm: vec(0, -0.75, 0.6), fingers: vec(0, 0.55, 1), curl: 1.15, pole: vec(-side * 0.5, -0.9, -0.3) }));
        const held = clamp(on * 1.6 - 0.35);
        rider.pose({
          hips: [0, mix(rider.hipHeight - 0.02, SCOOTER.seat[1], ease(seated)) + Math.sin(time * 15) * 0.0025 * ride, 0],
          bend: 0.1 * seated + Math.sin(Math.PI * on) * 0.22 + 0.05 * ride,
          sway: Math.sin(time * 1.3) * 0.015 * ride,
          feet,
          hands: grips.map((grip, i) => rider.mixHand(down[i], grip, ease(held))),
          look: rider.group.localToWorld(vec(Math.sin(time * 0.9) * 2.2 * ride, 1.35, 7)),
        });
        return;
      }
      let hands = down;
      let bend = 0;
      let look = maker.group.localToWorld(vec(0, maker.eyes, 0));
      if (time < AT.atSeat) {
        hands = bothHands((i) => rider.mixHand(rider.mixHand(down[i], atBox[i], span(time, AT.atRider - 0.35, AT.atRider + 0.25)), down[i], span(time, AT.loaded - 0.1, AT.loaded + 0.3)));
        bend = 0.3 * span(time, AT.atRack - 0.1, AT.loaded - 0.1) * (1 - span(time, AT.loaded, AT.loaded + 0.5));
        if (time > AT.atRider - 0.2) look.lerp(parcel.centre, span(time, AT.atRider, AT.given));
        if (time > AT.loaded) look = onScooter([0.6, 1, 0]);
      } else {
        const taking = span(time, AT.atParcel - 0.15, AT.atParcel + 0.25);
        const empty = span(time, AT.received2 - 0.25, AT.received2 + 0.4);
        const wave = span(time, AT.received2 + 0.5, AT.received2 + 1) * (1 - span(time, AT.placed + 0.5, AT.placed + 1.1));
        hands = bothHands((i) => rider.mixHand(rider.mixHand(down[i], atBox[i], taking), down[i], empty));
        if (wave > 0) hands[1] = rider.mixHand(hands[1], waving(time), wave);
        bend = 0.3 * taking * (1 - span(time, AT.atParcel + 0.3, AT.taken + 0.2));
        look = time < AT.taken ? parcel.centre : customer.group.localToWorld(vec(0, customer.eyes, 0));
      }
      rider.pose({ walk, hands, bend, look });
    };

    const placeCustomer = (time) => {
      if (time < AT.arrived) {
        customer.group.position.set(ROOM.x + 0.5, 0, -1.72);
        customer.group.rotation.y = -0.22;
        customer.group.updateMatrixWorld(true);
        return null;
      }
      if (time < AT.received2 + 0.1) return walkAlong(customer, customerOut, time, AT.taken - 0.3, AT.atDoor - 0.1, 0, -Math.PI / 2 + 0.2);
      return walkAlong(customer, customerToTable, time, AT.received2 + 0.15, AT.atTable, -Math.PI / 2 + 0.2, 0);
    };
    const poseCustomer = (time, walk) => {
      if (!walk) {
        // On the sofa with the phone: scrolls, then presses "Buy now"
        const breath = Math.sin(time * 1.9) * 0.006;
        const facing = vec(0.06, 0.55, -0.83).normalize();
        const along = vec(0.18, 0.82, 0.55).normalize();
        const at = vec(-0.03, 0.93 + breath, 0.35);
        const press = span(time, AT.tap - 0.35, AT.tap) - span(time, AT.tap + 0.15, AT.tap + 0.6);
        const scroll = time < AT.tap - 0.4 ? Math.sin(time * 4.4) * 0.02 : 0;
        const away = span(time, AT.tap + 0.7, AT.tap + 1.3);
        const thumb = at.clone().addScaledVector(facing, 0.1 - press * 0.045).add(vec(0.075, scroll - 0.015, 0));
        const tapping = { at: thumb, palm: vec(-0.5, -0.75, -0.1), fingers: vec(-0.75, 0.1 - press * 0.2, 0.62), curl: 0.35 };
        const resting = { at: vec(0.2, 0.62, 0.34), palm: vec(0, -1, 0), fingers: vec(-0.25, -0.1, 1), curl: 0.2 };
        customer.pose({
          hips: [0, ROOM.seat + 0.1, 0],
          bend: 0.03 + breath,
          feet: [{ at: vec(0.13, 0.07, 0.5) }, { at: vec(-0.13, 0.07, 0.44) }],
          hands: [customer.mixHand(tapping, resting, away), { at: at.clone().addScaledVector(facing, -0.012), palm: facing, fingers: along, curl: 0.45 }],
          look: customer.group.localToWorld(at.clone().lerp(vec(-0.5, 1.25, 1.6), 0.75 * (span(time, AT.sent - 0.2, AT.sent + 0.3)))),
        });
        screen.phone.position.copy(customer.group.localToWorld(at.clone().addScaledVector(facing, 0.006).addScaledVector(along, 0.03)));
        const side = along.clone().cross(facing).normalize();
        screen.phone.quaternion.copy(customer.group.quaternion).multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, facing.clone().cross(side), facing)));
        return;
      }
      const atBox = bothHands((i) => customer.hold(i, parcel.centre, PARCEL + 0.012, { up: -0.03 }));
      const down = bothHands((i) => customer.hang(i, 0));
      const atFlaps = bothHands((i) => {
        const opening = span(time, AT.placed, AT.opened);
        const spot = vec(TABLE.x + (i ? -0.07 : 0.07), TABLE.height + PARCEL + 0.03 + Math.sin(opening * Math.PI) * 0.08, TABLE.z + mix(-0.02, -0.2, opening) * (i ? -1 : 1));
        return { at: customer.local(spot), palm: vec(0, -1, 0.1), fingers: vec(i ? 0.3 : -0.3, -0.1, 1), curl: 0.15 };
      });
      const atProduct = bothHands((i) => customer.hold(i, product.position.clone().add(vec(0, HEIGHT * 0.5, 0)), WIDTH, { curl: 0.55, inwards: 0.3 }));
      const has = span(time, AT.atDoor - 0.2, AT.atDoor + 0.35);
      const unpack = span(time, AT.placed - 0.2, AT.placed + 0.15);
      const lift = span(time, AT.opened - 0.15, AT.opened + 0.2);
      const shown = span(time, AT.shown - 0.6, AT.shown);
      const hands = bothHands((i) => customer.mixHand(customer.mixHand(customer.mixHand(down[i], atBox[i], has), atFlaps[i], unpack), atProduct[i], lift));
      const bending = span(time, AT.atTable - 0.1, AT.placed) * (1 - span(time, AT.opened + 0.1, AT.shown));
      const look = rider.group.localToWorld(vec(0, rider.eyes, 0));
      look.lerp(parcel.centre, span(time, AT.atTable - 0.8, AT.atTable));
      look.lerp(product.position.clone().add(vec(0, 0.1, 0)), lift);
      look.lerp(vec(115.9, 1.45, 3), span(time, AT.shown + 0.9, AT.shown + 1.4));
      customer.pose({ walk, hands, look, bend: bending * 0.24, sway: Math.sin(time * 2.2) * 0.03 * shown });
    };

    // ---------- the parcel and the product ----------

    const moveParcel = (time) => {
      const rack = onScooter(SCOOTER.rack).add(vec(0, PARCEL / 2, 0));
      const carriedBy = (person) => () => inFront(person, person.hipHeight * 1.17, 0.42);
      // Where it is, from when on, and when it has arrived there
      const places = [
        [0, () => packingPlace.clone(), 0, 0],
        [AT.closed + 0.25, carriedBy(maker), AT.picked + 0.1, 0],
        [AT.atRider, carriedBy(rider), AT.given, 0],
        [AT.atRack, () => rack, AT.loaded, 0.12],
        [AT.atParcel + 0.1, carriedBy(rider), AT.taken + 0.15, 0.1],
        [AT.atDoor, carriedBy(customer), AT.received2, 0],
        [AT.atTable - 0.05, () => tablePlace.clone(), AT.placed, 0.1],
      ];
      const now = places.findLastIndex(([from]) => time >= from);
      const [from, where, there, arch] = places[now];
      const share = now ? span(time, from, there) : 1;
      const centre = where();
      const turnOf = [0, maker.group.rotation.y, rider.group.rotation.y + Math.PI, 0, rider.group.rotation.y, customer.group.rotation.y + Math.PI, 0];
      if (now) centre.lerp(places[now - 1][1](), 1 - share);
      centre.y += Math.sin(share * Math.PI) * arch;
      parcel.centre = centre;
      parcel.group.position.copy(centre).y -= PARCEL / 2;
      parcel.group.rotation.y = now ? turnTo(turnOf[now - 1], turnOf[now], share) : 0;
      parcel.open(time < AT.picked ? 1 - span(time, AT.closing, AT.closed - 0.15) : span(time, AT.placed, AT.opened));
      parcel.group.updateMatrixWorld(true);
    };

    const moveProduct = (time) => {
      const printing = time >= AT.print && time < AT.printed;
      const done = clamp((time - AT.print) / (AT.printed - AT.print));
      const level = done * VASE_HEIGHT;
      cut.constant = done < 1 ? plate.y + level * SIZE : 100;
      plastic.userData.uniforms.uHot.value = level;
      plastic.userData.uniforms.uHeat.value = printing ? 1 : 0;

      const inside = parcel.group.localToWorld(vec(0, 0.008, 0));
      product.position.copy(plate);
      product.rotation.y = 0;
      if (time >= AT.grabbed && time < AT.arrived) {
        const carried = inFront(maker, 1.08, 0.4);
        product.position.lerp(carried, span(time, AT.grabbed, AT.lifted + 0.15));
        product.position.y += Math.sin(span(time, AT.grabbed, AT.lifted) * Math.PI) * 0.03;
        // Over the rim first, then down into the box
        const over = inside.clone().setY(inside.y + PARCEL + 0.07);
        product.position.lerp(over, span(time, AT.atBox - 0.1, AT.atBox + 0.45)).lerp(inside, span(time, AT.atBox + 0.4, AT.inBox));
      } else if (time >= AT.arrived) {
        const shown = inFront(customer, 1.1, 0.34);
        product.position.copy(inside).y += (PARCEL + 0.05) * span(time, AT.opened, AT.opened + 0.6);
        product.position.lerp(shown, span(time, AT.opened + 0.45, AT.shown));
        product.rotation.y = 0.5 * Math.sin((time - AT.shown) * 1.1) * span(time, AT.shown, AT.shown + 0.5);
      }
      product.visible = time >= AT.print && (time < AT.closed || time > AT.placed);

      // The nozzle follows the outline and rises when it is done
      const radius = vaseRadius(done) * SIZE * (printing ? 1 : 0);
      const angle = time * 6;
      const lift = time < AT.print ? 0.25 * (1 - span(time, AT.print - 0.7, AT.print)) : 0.16 * span(time, AT.printed, AT.printed + 0.4);
      const [x, y, z] = [Math.cos(angle) * radius, PLATE_HEIGHT + 0.002 + level * SIZE + lift, Math.sin(angle) * radius];
      workshop.printer.moveTo(x, Math.min(y, 0.42), z);
      glow.position.set(plate.x + x, BENCH.height + y, plate.z + z);
      glow.material.opacity = printing ? 0.9 : 0;
    };

    const orderPlace = (t) => vec(mix(screen.big.position.x + 0.2, PRINTER_X, t), 1.35 + Math.sin(t * Math.PI) * 0.4, mix(-1.2, -0.95, t));
    const moveOrder = (time) => {
      screen.show(time >= AT.tap + 0.2);
      // The phone's screen grows out of the hand
      const grown = span(time, 0.25, 1) * (1 - span(time, 4.6, 5.1));
      screen.big.visible = grown > 0;
      screen.big.position.copy(screen.phone.position).lerp(vec(ROOM.x - 0.86, 1.2, -1.15), grown);
      screen.big.rotation.y = 0.16;
      screen.big.scale.setScalar(mix(0.1, 1, grown));
      const press = clamp((time - AT.tap) / 0.6);
      screen.ring.scale.setScalar(1 + press * 2.2);
      screen.ring.material.opacity = press > 0 && press < 1 ? 1 - press : 0;

      const way = span(time, AT.sent, AT.received);
      const flying = way > 0 && way < 1;
      order.visible = flying;
      order.position.copy(orderPlace(way));
      order.scale.setScalar(Math.min(1, way * 12, (1 - way) * 12));
      order.rotation.set(0, Math.sin(time * 3) * 0.25, 0.12 - way * 0.24);
      trail.forEach((dot, i) => {
        const behind = way - (i + 1) * 0.014;
        dot.position.copy(orderPlace(Math.max(0, behind)));
        dot.material.opacity = flying && behind > 0 ? 0.5 * (1 - i / trail.length) : 0;
      });
    };

    const draw = (running) => {
      const time = running % AT.end;
      const x = scooterX(time);
      const riding = time > AT.ride && time < AT.arrived;
      scooter.group.position.set(x, 0, LANE_Z);
      // On its stand, upright while ridden
      scooter.group.rotation.x = riding ? Math.sin(time * 1.3) * 0.012 : 0;
      scooter.group.updateMatrixWorld(true);
      scooter.wheels.forEach((wheel) => {
        wheel.rotation.z = -(x - PARKED_X) / WHEEL;
      });

      // First where everybody is, then what they hold, then how they move.
      const steps = [placeMaker(time), placeRider(time, x), placeCustomer(time)];
      moveParcel(time);
      moveProduct(time);
      poseMaker(time, steps[0]);
      poseRider(time, steps[1]);
      poseCustomer(time, steps[2]);
      moveOrder(time);
      maker.group.visible = workshop.group.visible = time < AT.ride + 3;
      room.visible = screen.phone.visible = time < AT.print + 1;
      home.visible = time > AT.ride;
      customer.group.visible = time < AT.print + 1 || time > AT.taken - 0.4;

      // The camera
      let [lookX, lookY, lookZ, distance] = shotAt(time < AT.arrived ? SHOTS : LAST_SHOTS, time);
      if (riding) {
        const settled = span(time, AT.ride, AT.ride + 1.8) * (1 - span(time, AT.arrived - 2, AT.arrived));
        const [first, last] = [SHOTS.at(-1), LAST_SHOTS[0]];
        const late = span(time, AT.ride + 4, AT.arrived - 2);
        lookX = x + mix(mix(first[1] - PARKED_X, last[1] - STOP_X, late), 0.5, settled);
        lookY = mix(mix(first[2], last[2], late), 1.3, settled);
        lookZ = mix(first[3], last[3], late);
        distance = mix(mix(first[4], last[4], late), 7.6, settled);
      }
      distance *= fit;
      camera.position.set(lookX + distance * 0.1, lookY + distance * 0.06, lookZ + distance);
      camera.lookAt(lookX, lookY, lookZ);
      key.position.set(lookX + 4, 9, lookZ + 7);
      key.target.position.set(lookX, 0.6, lookZ - 0.4);
      fill.position.set(lookX - 2, 2.2, lookZ + 8);
      fill.target.position.set(lookX, 1.2, lookZ);
      canvas.style.opacity = still ? 1 : Math.min(span(time, 0, 0.6), 1 - span(time, AT.fade, AT.end - 0.05)).toFixed(3);
      caption.show(time);
    };

    return { resize, draw };
  });

  return {
    dispose() {
      Object.values(people).forEach((person) => person.dispose());
      stage.dispose();
      caption.remove();
    },
  };
}
