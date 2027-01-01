// The things in the shop film, in metres and at their real size: the screen
// of the customer's phone, the printer, the parcel and the scooter.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { ORANGE, createHead, vaseRadius } from "../sceneKit";
import { CARD, DARK, FONT, panel, pictureOf, solids } from "./kit";

const paintVase = (ctx, x, y, size) => {
  ctx.beginPath();
  for (let i = 0; i <= 40; i += 1) ctx.lineTo(x + vaseRadius(i / 40) * size * 0.42, y - (i / 40) * size);
  for (let i = 40; i >= 0; i -= 1) ctx.lineTo(x - vaseRadius(i / 40) * size * 0.42, y - (i / 40) * size);
  ctx.closePath();
  ctx.fillStyle = ORANGE;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = "rgba(120,30,0,.35)";
  ctx.lineWidth = size * 0.035;
  for (let k = -5; k <= 5; k += 1) {
    ctx.beginPath();
    ctx.moveTo(x + k * size * 0.16 - size * 0.12, y);
    ctx.quadraticCurveTo(x + k * size * 0.16 + size * 0.14, y - size * 0.5, x + k * size * 0.16 + size * 0.12, y - size);
    ctx.stroke();
  }
  ctx.restore();
};

// The website on the phone: the product, then the placed order.
const websiteScreen = (placed) => pictureOf(420, 840, (ctx) => {
  const round = (x, y, w, h, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };
  const text = (value, x, y, size, color, align = "left") => {
    ctx.font = `700 ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  };
  round(0, 0, 420, 840, 44, "#f7f8fb");
  round(0, 0, 420, 120, [44, 44, 0, 0], DARK);
  text("JP", 34, 84, 40, "#ff7a2a");
  text("SMART TECH LABS", 92, 82, 28, "#ffffff");
  if (placed) {
    ctx.fillStyle = "#1f9d55";
    ctx.beginPath();
    ctx.arc(210, 370, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 26;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(156, 374);
    ctx.lineTo(196, 414);
    ctx.lineTo(268, 330);
    ctx.stroke();
    text("Order placed", 210, 570, 46, DARK, "center");
    text("Thank you!", 210, 624, 32, "#5b6b82", "center");
  } else {
    round(28, 150, 364, 380, 26, "#e4eaf4");
    paintVase(ctx, 210, 505, 320);
    text("Twisted vase", 30, 580, 42, DARK);
    round(28, 606, 364, 96, 24, "#e24f00");
    text("Buy now", 210, 669, 42, "#ffffff", "center");
    round(30, 742, 360, 16, 8, "#c8d1e0");
    round(30, 770, 260, 16, 8, "#d8dfea");
  }
});

// The phone in the customer's hand, and its screen shown large beside them.
export const createPhone = () => {
  const phone = new THREE.Group();
  phone.add(solids().add(new RoundedBoxGeometry(0.074, 0.152, 0.009, 3, 0.004), DARK).mesh(0.3));

  const big = new THREE.Group();
  big.add(solids().add(new RoundedBoxGeometry(0.68, 1.33, 0.03, 5, 0.014), DARK).mesh(0.25));
  const [shop, placed] = [false, true].map((done) => {
    const map = websiteScreen(done);
    const screen = panel(0.63, 1.27, map);
    screen.position.z = 0.017;
    const small = panel(0.067, 0.142, map);
    small.position.z = 0.0055;
    big.add(screen);
    phone.add(small);
    return [screen, small];
  });
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.05, 0.064, 40),
    new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false }),
  );
  ring.position.set(0.1, -0.36, 0.02);
  big.add(ring);
  return {
    phone,
    big,
    ring,
    show: (done) => {
      shop.forEach((screen) => { screen.visible = !done; });
      placed.forEach((screen) => { screen.visible = done; });
    },
  };
};

// An open-frame desktop printer with a 26 cm plate. y 0 is the table.
export const PLATE_HEIGHT = 0.095;
export const createPrinter = (spool = ORANGE) => {
  const group = new THREE.Group();
  const body = solids()
    .box("#2b3038", 0.4, 0.055, 0.36, 0, 0.012, 0)
    .box("#cfd5de", 0.3, 0.02, 0.37, 0, 0.066, 0)
    .box("#15181d", 0.26, 0.007, 0.26, 0, 0.088, 0)
    .box("#2b3038", 0.46, 0.045, 0.06, 0, 0.5, -0.1)
    .box("#e7ebf1", 0.1, 0.06, 0.012, 0.14, 0.018, 0.186, [-0.35, 0, 0])
    .box("#2f9bd8", 0.085, 0.045, 0.004, 0.14, 0.026, 0.195, [-0.35, 0, 0]);
  [-1, 1].forEach((side) => {
    body.box("#2b3038", 0.045, 0.5, 0.06, side * 0.21, 0.01, -0.1);
    body.box("#cfd5de", 0.012, 0.4, 0.02, side * 0.187, 0.08, -0.075);
    body.box("#15181d", 0.05, 0.014, 0.05, side * 0.16, 0, 0.13);
  });
  // The spool of filament on top
  [-0.132, -0.068].forEach((z) => body.add(new THREE.TorusGeometry(0.097, 0.005, 8, 40), "#eef1f5", 0.05, 0.655, z));
  body.add(new THREE.CylinderGeometry(0.092, 0.092, 0.062, 40), spool, 0.05, 0.655, -0.1, [Math.PI / 2, 0, 0]);
  body.add(new THREE.CylinderGeometry(0.03, 0.03, 0.068, 24), "#eef1f5", 0.05, 0.655, -0.1, [Math.PI / 2, 0, 0]);
  body.box("#2b3038", 0.03, 0.13, 0.03, 0.05, 0.54, -0.1);
  group.add(body.mesh(0.45));

  const gantry = solids().box("#aeb8c6", 0.42, 0.024, 0.028, 0, 0, 0).mesh(0.3);
  gantry.position.z = -0.065;
  const head = createHead();
  head.scale.setScalar(0.15);
  const cover = solids().add(new RoundedBoxGeometry(0.075, 0.085, 0.06, 3, 0.012), "#e7ebf1", 0, 0.085, -0.012).add(new THREE.CylinderGeometry(0.016, 0.016, 0.004, 20), ORANGE, 0, 0.09, 0.019, [Math.PI / 2, 0, 0]).mesh(0.4);
  group.add(gantry, head, cover);
  return {
    group,
    // The tip of the nozzle, in the printer's own space
    moveTo(x, y, z) {
      gantry.position.y = y + 0.085;
      head.position.set(x, y, z);
      cover.position.set(x, y, z);
    },
  };
};

// The product leaves the box through its two flaps.
export const PARCEL = 0.28;
export const createParcel = () => {
  const group = new THREE.Group();
  const S = PARCEL;
  const wall = 0.006;
  const tape = 0.05;
  const shell = solids()
    .box(CARD, S, wall, S, 0, 0, 0)
    .box(CARD, S, S, wall, 0, 0, S / 2 - wall / 2).box(CARD, S, S, wall, 0, 0, -S / 2 + wall / 2)
    .box(CARD, wall, S, S, S / 2 - wall / 2, 0, 0).box(CARD, wall, S, S, -S / 2 + wall / 2, 0, 0)
    .box(ORANGE, tape, S * 0.98, 0.002, 0, 0.002, S / 2 + 0.0005).box(ORANGE, tape, S * 0.98, 0.002, 0, 0.002, -S / 2 - 0.0005)
    .box("#f4f1ea", 0.085, 0.06, 0.002, 0.08, 0.16, S / 2 + 0.0005);
  group.add(shell.mesh(0.85));
  const flaps = [-1, 1].map((side) => {
    const flap = new THREE.Group();
    flap.position.set(0, S, side * (S / 2));
    flap.add(solids().box(CARD, S, wall, S / 2, 0, 0, (-side * S) / 4).box(ORANGE, tape, 0.002, S / 2, 0, wall, (-side * S) / 4).mesh(0.85));
    group.add(flap);
    return { flap, side };
  });
  return {
    group,
    open(share) {
      flaps.forEach(({ flap, side }) => {
        flap.rotation.x = side * share * 2.5;
      });
    },
  };
};

// Side outline [x, y] made into a rounded body `width` wide.
const body = (outline, width, round = 0.03) => {
  const shape = new THREE.Shape(new THREE.CatmullRomCurve3(outline.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, "centripetal").getPoints(60).map((p) => new THREE.Vector2(p.x, p.y)));
  return new THREE.ExtrudeGeometry(shape, { depth: width - round * 2, bevelThickness: round, bevelSize: round, bevelOffset: -round, bevelSegments: 5, curveSegments: 4 }).translate(0, 0, -(width / 2 - round));
};

// Points to +x and stands on its wheels at y 0. Where the rider sits, holds
// and stands, and where the parcel goes, in its own space:
export const WHEEL = 0.215;
export const SCOOTER = { seat: [-0.2, 0.86], grip: [0.36, 1.03, 0.29], floor: [0.2, 0.33, 0.1], rack: [-0.76, 0.785] };
export const createScooter = () => {
  const group = new THREE.Group();
  const paint = "#e8530c";
  const metal = "#b4bcc8";
  const kit = solids()
    .add(body([[-0.86, 0.6], [-0.7, 0.7], [-0.3, 0.7], [0, 0.66], [0.03, 0.42], [-0.05, 0.3], [-0.3, 0.33], [-0.52, 0.45], [-0.74, 0.47]], 0.32, 0.06), paint)
    .add(body([[-0.64, 0.73], [-0.5, 0.79], [-0.28, 0.77], [-0.05, 0.77], [0.04, 0.7], [-0.1, 0.68], [-0.62, 0.68]], 0.27, 0.035), DARK)
    .add(body([[-0.06, 0.33], [0.4, 0.33], [0.46, 0.28], [0.36, 0.22], [-0.04, 0.22]], 0.34, 0.025), "#2b3038")
    .add(body([[0.37, 0.28], [0.36, 0.55], [0.3, 0.9], [0.36, 0.95], [0.44, 0.88], [0.5, 0.6], [0.5, 0.34]], 0.4, 0.05), paint)
    .add(body([[0.26, 1.0], [0.3, 1.08], [0.4, 1.07], [0.48, 0.98], [0.44, 0.9], [0.32, 0.92]], 0.24, 0.045), paint)
    // Engine, exhaust, fork and stand
    .box("#3a3f47", 0.42, 0.14, 0.2, -0.42, 0.2, 0)
    .add(new THREE.CapsuleGeometry(0.045, 0.3, 6, 16), metal, -0.62, 0.27, 0.17, [0, 0, Math.PI / 2 - 0.12])
    .add(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 12), metal, 0.55, 0.38, 0.06, [0, 0, 0.42])
    .add(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 12), metal, 0.55, 0.38, -0.06, [0, 0, 0.42])
    .add(new THREE.CylinderGeometry(0.014, 0.014, 0.66, 12), DARK, 0.35, 1.03, 0, [Math.PI / 2, 0, 0])
    // Rack behind the seat
    .box(metal, 0.3, 0.018, 0.28, -0.76, 0.765, 0).box(metal, 0.02, 0.12, 0.2, -0.68, 0.65, 0).box(metal, 0.02, 0.12, 0.2, -0.82, 0.65, 0)
    .box("#f2f4f7", 0.006, 0.1, 0.18, -0.885, 0.46, 0)
    .ball("#e0301e", 0.045, -0.85, 0.63, 0).ball("#fff8e2", 0.055, 0.435, 0.975, 0);
  [-1, 1].forEach((side) => {
    kit.add(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 14), "#15181d", 0.35, 1.03, side * 0.29, [Math.PI / 2, 0, 0]);
    kit.add(new THREE.CylinderGeometry(0.005, 0.005, 0.11, 8), DARK, 0.34, 1.09, side * 0.25, [side * 0.5, 0, 0.3]);
    kit.add(new THREE.SphereGeometry(0.05, 18, 12).scale(0.18, 0.62, 1), DARK, 0.325, 1.145, side * 0.29);
    kit.ball("#ff9d2e", 0.02, 0.47, 0.72, side * 0.17);
  });
  // Mudguards
  [[0.64, 0.5], [-0.58, 0.7]].forEach(([x, from]) =>
    kit.add(new THREE.TorusGeometry(0.222, 0.045, 12, 30, 1.9).rotateZ(from).scale(1, 1, 1.9), paint, x, WHEEL + 0.012, 0));
  const mesh = kit.mesh(0.3);
  mesh.material.side = THREE.DoubleSide;
  group.add(mesh);
  const wheels = [-0.58, 0.64].map((x) => {
    const wheel = solids()
      .add(new THREE.TorusGeometry(0.165, 0.05, 14, 40), "#1a1c20")
      .add(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 20), metal, 0, 0, 0, [Math.PI / 2, 0, 0])
      .add(new THREE.TorusGeometry(0.122, 0.012, 8, 32), metal);
    for (let i = 0; i < 5; i += 1) wheel.add(new THREE.BoxGeometry(0.12, 0.028, 0.03).translate(0.065, 0, 0), metal, 0, 0, 0, [0, 0, (i * Math.PI * 2) / 5]);
    const turning = wheel.mesh(0.5);
    turning.position.set(x, WHEEL, 0);
    group.add(turning);
    return turning;
  });
  return { group, wheels };
};

// The rider's helmet, around the middle of the head.
export const createHelmet = () => {
  const mesh = solids()
    .add(new THREE.SphereGeometry(0.132, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.6).scale(0.93, 1.02, 1.1), "#e8530c")
    .add(new THREE.TorusGeometry(0.123, 0.007, 8, 40).rotateX(Math.PI / 2).scale(0.94, 1, 1.12), "#16181c", 0, -0.036, 0)
    .add(new THREE.SphereGeometry(0.137, 30, 10, Math.PI * 1.18, Math.PI * 0.64, Math.PI * 0.36, Math.PI * 0.12).rotateY(Math.PI).scale(0.95, 1, 1.12), "#16181c")
    .mesh(0.28);
  mesh.material.side = THREE.DoubleSide;
  return mesh;
};
