// Turning an uploaded model on the bed. A turn is a row-major 3x3 matrix, in
// STL axes (mm, z up). The turned model is written as a new STL, so the 3D
// view, the weight, the slicer and the quote all use the same position.
import { placeOnBed, PROCESS } from "./layerEstimate";
import { readStl, stlTriangles } from "./stlInfo";

export const NO_TURN = [1, 0, 0, 0, 1, 0, 0, 0, 1];

// Quarter turns, as the customer sees them.
export const TURNS = {
  forward: [1, 0, 0, 0, 0, -1, 0, 1, 0], // about x
  sideways: [0, 0, 1, 0, 1, 0, -1, 0, 0], // about y
  spin: [0, -1, 0, 1, 0, 0, 0, 0, 1], // about z, staying on the same side
};

export const isTurned = (turn) => turn.some((value, i) => value !== NO_TURN[i]);

/** The turn that does first, then second. */
export const combineTurns = (second, first) => {
  const out = [];
  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      const value = second[i * 3] * first[j] + second[i * 3 + 1] * first[3 + j] + second[i * 3 + 2] * first[6 + j];
      out.push(Math.round(value * 1e6) / 1e6 + 0); // + 0 turns -0 into 0
    }
  }
  return out;
};

/** Turns an STL and sets it on the bed. Returns a binary STL. */
export function turnStl(buffer, turn) {
  const tri = stlTriangles(buffer);
  for (let i = 0; i < tri.length; i += 3) {
    const x = tri[i], y = tri[i + 1], z = tri[i + 2];
    for (let r = 0; r < 3; r += 1) tri[i + r] = turn[r * 3] * x + turn[r * 3 + 1] * y + turn[r * 3 + 2] * z;
  }
  const placed = placeOnBed(tri);
  const count = placed.length / 9;
  const out = new ArrayBuffer(84 + count * 50);
  const view = new DataView(out);
  view.setUint32(80, count, true);
  for (let t = 0; t < count; t += 1) {
    const base = 84 + t * 50;
    const [x, y, z] = normalOf(placed, t * 9);
    const length = Math.hypot(x, y, z) || 1;
    [x, y, z].forEach((value, k) => view.setFloat32(base + k * 4, value / length, true));
    for (let k = 0; k < 9; k += 1) view.setFloat32(base + 12 + k * 4, placed[t * 9 + k], true);
  }
  return out;
}

// Direction a triangle faces; its length is twice the triangle's area.
const normalOf = (tri, o) => {
  const ax = tri[o + 3] - tri[o], ay = tri[o + 4] - tri[o + 1], az = tri[o + 5] - tri[o + 2];
  const bx = tri[o + 6] - tri[o], by = tri[o + 7] - tri[o + 1], bz = tri[o + 8] - tri[o + 2];
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
};

/**
 * The turn that prints best from here, chosen as in the JP Billing app: tries
 * the main flat sides as the base and scores support, contact with the bed and
 * height. Keeps the present position unless another is clearly better.
 */
export function bestTurn(buffer) {
  const tri = placeOnBed(stlTriangles(buffer));
  const count = tri.length / 9;
  const facing = new Float64Array(count * 4); // unit normal and area
  const sides = new Map(); // triangles facing the same way, together
  for (let t = 0; t < count; t += 1) {
    let [x, y, z] = normalOf(tri, t * 9);
    const length = Math.hypot(x, y, z);
    if (!length) continue;
    x /= length; y /= length; z /= length;
    facing.set([x, y, z, length / 2], t * 4);
    const key = [x, y, z].map((value) => Math.round(value * 20)).join();
    const side = sides.get(key) || [0, 0, 0, 0];
    side[0] += x * length; side[1] += y * length; side[2] += z * length; side[3] += length;
    sides.set(key, side);
  }

  // Directions that could face the bed.
  const candidates = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
  for (const [x, y, z] of [...sides.values()].sort((a, b) => b[3] - a[3]).slice(0, 14)) {
    const length = Math.hypot(x, y, z);
    if (length) candidates.push([x / length, y / length, z / length]);
  }

  const limit = -Math.sin((PROCESS.overhangAngle * Math.PI) / 180);
  let best = null;
  for (const down of candidates) {
    const heightAt = (o) => -(tri[o] * down[0] + tri[o + 1] * down[1] + tri[o + 2] * down[2]);
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < tri.length; i += 3) {
      const z = heightAt(i);
      if (z < low) low = z;
      if (z > high) high = z;
    }
    let over = 0, volume = 0, base = 0; // overhang, room below it, contact with the bed
    for (let t = 0; t < count; t += 1) {
      const q = t * 4;
      const up = -(facing[q] * down[0] + facing[q + 1] * down[1] + facing[q + 2] * down[2]);
      if (up >= limit) continue;
      const o = t * 9;
      const z = (heightAt(o) + heightAt(o + 3) + heightAt(o + 6)) / 3 - low;
      const size = facing[q + 3] * -up;
      if (z < 0.15) base += size;
      else {
        over += size;
        volume += size * z;
      }
    }
    const height = high - low;
    const wobbly = base < 25 || base < 0.1 * over ? 3000 + 20 * height : 0;
    const score = volume * 0.18 + over * 0.6 + height * 3 + wobbly;
    if (!best || score < best.score * 0.98) best = { score, down };
  }

  // Turn the opposite of "down" onto +z.
  const [a, b, c] = best.down.map((value) => -value);
  if (c > 0.99999) return NO_TURN;
  if (c < -0.99999) return [1, 0, 0, 0, -1, 0, 0, 0, -1];
  const k = 1 / (1 + c);
  return [1 - a * a * k, -a * b * k, -a, -a * b * k, 1 - b * b * k, -b, a, b, c];
}

/** The parts of a page model that change with its turn; always from the uploaded file. */
export function turnModel(model, turn) {
  const buffer = isTurned(turn) ? turnStl(model.upload.buffer, turn) : model.upload.buffer;
  return {
    turn,
    buffer,
    file: isTurned(turn) ? new File([buffer], model.name, { type: "model/stl" }) : model.upload.file,
    info: readStl(buffer).info,
  };
}
