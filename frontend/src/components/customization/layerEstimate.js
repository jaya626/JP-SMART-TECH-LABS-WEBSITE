// Weight of a print, worked out exactly the way the JP Billing app does it
// (its slicing engine, "PrintCost" in cost.js), so a model weighs the same
// on the customise page and on the bill.
//
// The model is cut into layers. In every layer the wall lines, solid skins,
// infill lines and support branches are laid out as real extrusion lines, and
// their length (or, for solid areas, the area they fill) gives the volume of
// plastic. Weight = volume x flow of the material x density.
//
// The billing app also plans speeds and travel moves for its print time. Those
// don't change the weight, so they are left out here. If the engine changes in
// the billing app, change it here too: the test file holds its reference weights.
import ClipperLib from "clipper-lib";

import { INFILLS } from "./infills";

// The billing app's starting settings (Bambu Studio's standard profile).
// Infill, layer height and material come from the customer.
export const PROCESS = {
  walls: 2,
  topLayers: 5,
  topMinMm: 1, // more top layers when thin layers don't reach this
  bottomLayers: 3,
  overhangAngle: 60, // degrees from straight up; steeper is supported
  bridgeMm: 10, // longest gap printed without support
  xyGapMm: 0.35, // between a support and the side of the part
  zGapLayers: 1, // between a support and the part above it
  needsSupportMm2: 6, // a few specks of overhang droop a little but print
};

// Share of the drawn line each material is pushed out at. Nylon isn't in the
// billing app, so it keeps Bambu Studio's own value.
export const FLOW_RATIO = { PLA: 0.98, PETG: 0.95, TPU: 1, ABS: 0.95, Nylon: 0.96 };

// Coordinates are whole micrometres inside Clipper.
const U = 1000;
// Kinds of line, and their widths in mm for a 0.4 mm nozzle.
const OUTER = 0, INNER = 1, SPARSE = 2, SOLID = 3, SUPPORT = 4, INTERFACE = 5;
const LINE_WIDTH = [0.42, 0.45, 0.45, 0.42, 0.42, 0.42];
const FIRST_LAYER_WIDTH = 0.5;
const BRIDGE_HEIGHT = 0.2793; // plastic per mm² of a layer laid as round strands

const { ClipType, PolyType, PolyFillType, JoinType, EndType, Clipper, ClipperOffset, PolyTree } = ClipperLib;
const NON_ZERO = PolyFillType.pftNonZero;

/* ---------- polygon helpers ---------- */

const offset = (paths, mm) => {
  if (!paths.length) return [];
  const clipper = new ClipperOffset(3, 12);
  const out = [];
  clipper.AddPaths(paths, JoinType.jtMiter, EndType.etClosedPolygon);
  clipper.Execute(out, mm * U);
  return out;
};

const combine = (type, a, b) => {
  if (!a.length) return type === ClipType.ctUnion && b.length ? combine(type, b, []) : [];
  if (!b.length && type === ClipType.ctIntersection) return [];
  if (!b.length && type === ClipType.ctDifference) return a;
  const clipper = new Clipper();
  const out = [];
  clipper.AddPaths(a, PolyType.ptSubject, true);
  if (b.length) clipper.AddPaths(b, PolyType.ptClip, true);
  clipper.Execute(type, out, NON_ZERO, NON_ZERO);
  return out;
};
const union = (a, b) => combine(ClipType.ctUnion, a, b);
const diff = (a, b) => combine(ClipType.ctDifference, a, b);
const inter = (a, b) => combine(ClipType.ctIntersection, a, b);

const area = (paths) => {
  let sum = 0;
  for (const path of paths) sum += Clipper.Area(path);
  return sum / U / U;
};
const clean = (paths, mm) => Clipper.CleanPolygons(paths, mm * U).filter((path) => path.length > 2);
// Drops whatever is thinner than 2 x mm.
const open = (paths, mm) => offset(offset(paths, -mm), mm);

const same = (a, b) => {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const p = a[i], q = b[i];
    if (p.length !== q.length) return false;
    for (let j = 0; j < p.length; j += 1) if (p[j].X !== q[j].X || p[j].Y !== q[j].Y) return false;
  }
  return true;
};

// Splits a polygon set into islands, each an outline with its holes.
const islands = (paths) => {
  if (!paths.length) return [];
  const clipper = new Clipper();
  const tree = new PolyTree();
  const out = [];
  clipper.AddPaths(paths, PolyType.ptSubject, true);
  clipper.Execute(ClipType.ctUnion, tree, NON_ZERO, NON_ZERO);
  const walk = (node) => {
    for (const child of node.Childs()) {
      if (!child.IsHole()) out.push([child.Contour(), ...child.Childs().map((hole) => hole.Contour())]);
      walk(child);
    }
  };
  walk(tree);
  return out;
};

/* ---------- mesh to layer outlines ---------- */

// Turns an inside-out model the right way round, then sets it on the bed at
// the middle: the infill pattern is fixed to the bed, so the place matters.
export function placeOnBed(source) {
  const tri = Float32Array.from(source);
  let volume = 0;
  for (let i = 0; i < tri.length; i += 9) {
    volume +=
      tri[i] * (tri[i + 4] * tri[i + 8] - tri[i + 5] * tri[i + 7]) +
      tri[i + 1] * (tri[i + 5] * tri[i + 6] - tri[i + 3] * tri[i + 8]) +
      tri[i + 2] * (tri[i + 3] * tri[i + 7] - tri[i + 4] * tri[i + 6]);
  }
  if (volume < 0) {
    for (let i = 0; i < tri.length; i += 9) {
      for (let k = 0; k < 3; k += 1) {
        const x = tri[i + k];
        tri[i + k] = tri[i + 3 + k];
        tri[i + 3 + k] = x;
      }
    }
  }
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tri.length; i += 1) {
    const axis = i % 3;
    if (tri[i] < min[axis]) min[axis] = tri[i];
    if (tri[i] > max[axis]) max[axis] = tri[i];
  }
  const cx = (min[0] + max[0]) / 2;
  const cy = (min[1] + max[1]) / 2;
  for (let i = 0; i < tri.length; i += 3) {
    tri[i] -= cx;
    tri[i + 1] -= cy;
    tri[i + 2] -= min[2];
  }
  return tri;
}

// Cuts every triangle at the middle of each layer: [x1, y1, x2, y2, ...] per layer.
function cutLayers(tri, h, n) {
  const segments = Array.from({ length: n }, () => []);
  for (let o = 0; o + 8 < tri.length; o += 9) {
    const z0 = tri[o + 2], z1 = tri[o + 5], z2 = tri[o + 8];
    const from = Math.max(0, Math.ceil(Math.min(z0, z1, z2) / h - 0.5 - 1e-9));
    const to = Math.min(n - 1, Math.ceil(Math.max(z0, z1, z2) / h - 0.5));
    for (let i = from; i <= to; i += 1) {
      const z = (i + 0.5) * h;
      const u0 = z0 >= z, u1 = z1 >= z, u2 = z2 >= z;
      if (u0 === u1 && u1 === u2) continue;
      let sx, sy, ex, ey;
      for (let e = 0; e < 3; e += 1) {
        const p = o + e * 3;
        const q = o + ((e + 1) % 3) * 3;
        const up = tri[p + 2] >= z;
        if (up === tri[q + 2] >= z) continue;
        // Always from the lower end, so both triangles on an edge get the same point.
        const low = up ? q : p;
        const high = up ? p : q;
        const f = (z - tri[low + 2]) / (tri[high + 2] - tri[low + 2]);
        const x = Math.round((tri[low] + (tri[high] - tri[low]) * f) * U);
        const y = Math.round((tri[low + 1] + (tri[high + 1] - tri[low + 1]) * f) * U);
        if (up) { sx = x; sy = y; } else { ex = x; ey = y; }
      }
      if (sx !== ex || sy !== ey) segments[i].push(sx, sy, ex, ey);
    }
  }
  return segments;
}

const pointKey = (x, y) => (x + 4e6) * 8388608 + (y + 4e6);

// Joins the cut lines of one layer into closed outlines.
function outlines(s) {
  const count = s.length / 4;
  const from = new Map();
  const next = new Int32Array(count).fill(-1);
  const used = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    const key = pointKey(s[i * 4], s[i * 4 + 1]);
    const was = from.get(key);
    if (was !== undefined) next[i] = was;
    from.set(key, i);
  }
  const take = (key) => {
    let i = from.get(key);
    while (i !== undefined && i >= 0 && used[i]) i = next[i];
    if (i === undefined || i < 0) {
      from.delete(key);
      return -1;
    }
    from.set(key, i);
    return i;
  };
  const loops = [];
  const loose = [];
  for (let i = 0; i < count; i += 1) {
    if (used[i]) continue;
    const path = [];
    const start = pointKey(s[i * 4], s[i * 4 + 1]);
    let j = i;
    for (;;) {
      used[j] = 1;
      path.push({ X: s[j * 4], Y: s[j * 4 + 1] });
      const x = s[j * 4 + 2], y = s[j * 4 + 3];
      const key = pointKey(x, y);
      if (key === start) { loops.push(path); break; }
      j = take(key);
      if (j < 0) { path.push({ X: x, Y: y }); loose.push(path); break; }
    }
  }
  // Holes in the mesh leave loose ends: join each to the nearest start within 2 mm.
  while (loose.length) {
    const path = loose.pop();
    const end = path[path.length - 1];
    const closing = Math.hypot(end.X - path[0].X, end.Y - path[0].Y);
    let best = -1;
    let bestGap = 2 * U;
    for (let i = 0; i < loose.length; i += 1) {
      const gap = Math.hypot(end.X - loose[i][0].X, end.Y - loose[i][0].Y);
      if (gap < bestGap) { bestGap = gap; best = i; }
    }
    if (best >= 0 && bestGap < closing) {
      loose[best] = path.concat(loose[best]);
      continue;
    }
    if (closing <= 2 * U && path.length > 2) loops.push(path);
  }
  return loops.length ? clean(union(loops, []), 0.008) : [];
}

/* ---------- straight-line filling ---------- */

// Crossings of a polygon set with parallel lines, by row, in the turned frame.
function scan(paths, angle, gap, phase = 0) {
  const c = Math.cos(angle), s = Math.sin(angle), g = gap * U, ph = phase * U;
  const rows = new Map();
  for (const path of paths) {
    for (let i = 0, n = path.length; i < n; i += 1) {
      const a = path[i];
      const b = path[i + 1 === n ? 0 : i + 1];
      const ax = a.X * c + a.Y * s, ay = a.Y * c - a.X * s;
      const bx = b.X * c + b.Y * s, by = b.Y * c - b.X * s;
      if (ay === by) continue;
      const high = Math.max(ay, by);
      for (let r = Math.ceil((Math.min(ay, by) - ph) / g); r * g + ph < high; r += 1) {
        let row = rows.get(r);
        if (!row) rows.set(r, (row = []));
        row.push(ax + ((bx - ax) * (r * g + ph - ay)) / (by - ay));
      }
    }
  }
  for (const row of rows.values()) row.sort((a, b) => a - b);
  return rows;
}

// Length in mm of the lines that fill an area. Neighbouring lines join into
// zigzags when the hop between them is shorter than link; linkShare is how
// much of each hop counts.
function hatchLength(paths, angle, gap, link, minLength, linkShare = 1) {
  const c = Math.cos(angle), s = Math.sin(angle), g = gap * U;
  const scanned = scan(paths, angle, gap);
  const rows = [...scanned.keys()].sort((a, b) => a - b);
  const lines = new Map();
  for (const r of rows) {
    const row = scanned.get(r);
    const list = [];
    for (let i = 0; i + 1 < row.length; i += 2) {
      if (row[i + 1] - row[i] > minLength * U) list.push({ a: row[i], b: row[i + 1], used: false });
    }
    lines.set(r, list);
  }
  let total = 0;
  for (const first of rows) {
    for (const start of lines.get(first)) {
      if (start.used) continue;
      let r = first, line = start, forward = true, px = 0, py = 0, fresh = true;
      for (;;) {
        line.used = true;
        const y = r * g;
        const from = forward ? line.a : line.b;
        const to = forward ? line.b : line.a;
        const x1 = Math.round(from * c - y * s), y1 = Math.round(from * s + y * c);
        const x2 = Math.round(to * c - y * s), y2 = Math.round(to * s + y * c);
        if (!fresh) total += Math.hypot(((x1 - px) / U) * linkShare, ((y1 - py) / U) * linkShare);
        total += Math.hypot((x2 - x1) / U, (y2 - y1) / U);
        px = x2; py = y2; fresh = false;

        let best = null, bestGap = link * U, bestForward = true;
        for (const other of lines.get(r + 1) || []) {
          if (other.used) continue;
          const toA = Math.abs(other.a - to), toB = Math.abs(other.b - to);
          if (toA < bestGap) { bestGap = toA; best = other; bestForward = true; }
          if (toB < bestGap) { bestGap = toB; best = other; bestForward = false; }
        }
        if (!best) break;
        line = best; forward = bestForward; r += 1;
      }
    }
  }
  return total;
}

// Length in mm once round every outline.
const loopLength = (paths) => {
  let total = 0;
  for (const path of paths) {
    for (let i = 0; i < path.length; i += 1) {
      const a = path[i], b = path[(i + 1) % path.length];
      total += Math.hypot((b.X - a.X) / U, (b.Y - a.Y) / U);
    }
  }
  return total;
};

/* ---------- which overhangs can hold themselves ---------- */

// True when nearly all of the piece lies in a gap that is closed at both ends
// in the layer below, short enough to bridge, and roofed over a little higher
// up (a bridge or a small hole).
function selfHolding(piece, below, layers, i, h, max) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const q of piece[0]) {
    x0 = Math.min(x0, q.X); x1 = Math.max(x1, q.X);
    y0 = Math.min(y0, q.Y); y1 = Math.max(y1, q.Y);
  }
  const step = Math.max(0.15, Math.min(1, Math.min(x1 - x0, y1 - y0) / U / 5));
  let best = 0;
  for (let k = 0; k < 8 && best < 0.85; k += 1) {
    const angle = (k * Math.PI) / 8;
    const pieceRows = scan(piece, angle, step, 0.037);
    const belowRows = scan(below, angle, step, 0.037);
    const roofs = new Map();
    let all = 0, good = 0;
    for (const [r, row] of pieceRows) {
      const edges = belowRows.get(r) || [];
      for (let j = 0; j + 1 < row.length; j += 2) {
        const mid = (row[j] + row[j + 1]) / 2;
        const length = row[j + 1] - row[j];
        all += length;
        let left = null, right = null;
        for (let q = 0; q + 1 < edges.length; q += 2) {
          if (edges[q + 1] <= mid) left = edges[q + 1];
          if (edges[q] >= mid && right === null) right = edges[q];
        }
        if (left === null || right === null || right - left > max * U) continue;
        const at = Math.min(layers.length - 1, i + Math.ceil((right - left) / U / 2 / h));
        if (!roofs.has(at)) roofs.set(at, scan(layers[at], angle, step, 0.037));
        const roof = roofs.get(at).get(r) || [];
        for (let q = 0; q + 1 < roof.length; q += 2) {
          if (roof[q] <= left + 60 && roof[q + 1] >= right - 60) { good += length; break; }
        }
      }
    }
    if (all) best = Math.max(best, good / all);
  }
  return best >= 0.85;
}

/* ---------- tree supports ---------- */

const CELL = 6 * U;
const cellKey = (x, y) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
const addToCells = (cells, node) => {
  const key = cellKey(node.x, node.y);
  if (cells.has(key)) cells.get(key).push(node);
  else cells.set(key, [node]);
};
const toCells = (nodes) => {
  const cells = new Map();
  for (const node of nodes) addToCells(cells, node);
  return cells;
};

const isInside = (paths, x, y) => {
  let odd = false;
  for (const p of paths) {
    for (let a = 0, b = p.length - 1; a < p.length; b = a, a += 1) {
      if (p[a].Y > y !== p[b].Y > y && x < ((p[b].X - p[a].X) * (y - p[a].Y)) / (p[b].Y - p[a].Y) + p[a].X) odd = !odd;
    }
  }
  return odd;
};

// Nearest point on the outlines: [x, y, distance in mm].
const nearestEdge = (paths, x, y) => {
  let best = Infinity, bx = x, by = y;
  for (const p of paths) {
    for (let a = 0, b = p.length - 1; a < p.length; b = a, a += 1) {
      const dx = p[a].X - p[b].X, dy = p[a].Y - p[b].Y;
      const len2 = dx * dx + dy * dy;
      const t = len2 ? Math.max(0, Math.min(1, ((x - p[b].X) * dx + (y - p[b].Y) * dy) / len2)) : 0;
      const qx = p[b].X + t * dx, qy = p[b].Y + t * dy;
      const d = (qx - x) ** 2 + (qy - y) ** 2;
      if (d < best) { best = d; bx = qx; by = qy; }
    }
  }
  return [bx, by, Math.sqrt(best) / U];
};

// Nearest other branch within max mm, looking further out ring by ring.
const nearestNode = (cells, node, max) => {
  const cx = Math.floor(node.x / CELL), cy = Math.floor(node.y / CELL);
  let best = null, bestGap = max * U;
  for (let ring = 0; ring * 6 <= max + 6; ring += 1) {
    for (let a = -ring; a <= ring; a += 1) {
      for (let b = -ring; b <= ring; b += 1) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== ring) continue;
        for (const other of cells.get(`${cx + a},${cy + b}`) || []) {
          if (other === node || other.gone) continue;
          const d = Math.hypot(other.x - node.x, other.y - node.y);
          if (d < bestGap) { bestGap = d; best = other; }
        }
      }
    }
    if (best && bestGap < ring * CELL) break;
  }
  return [best, bestGap / U];
};

const CIRCLE = Array.from({ length: 16 }, (_, k) => [Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)]);

// A tip under every few millimetres of overhang. Going down, each branch leans
// towards its nearest neighbour, joins it and gets thicker, and keeps clear of
// the model. Returns, per layer, { rings, lid } or null.
function growTrees(layers, contact, h, tell) {
  const TIP = 1.1, WIDER = Math.tan((5 * Math.PI) / 180), MOST = 5.5, STEP = h * 0.5, SPREAD = 3;
  const n = layers.length;
  const supports = new Array(n).fill(null);
  const lids = [];
  let nodes = [];

  for (let i = n - 1; i >= 0; i -= 1) {
    const wall = offset(layers[i], PROCESS.xyGapMm);
    const above = contact[i + 1 + PROCESS.zGapLayers];
    // Two dense layers right under a flat overhang.
    lids.unshift(above ? diff(open(above, 0.8), wall) : []);
    if (lids.length > 2) lids.pop();
    const lid = lids.some((paths) => paths.length) ? clean(diff(union(lids.flat(), []), wall), 0.02) : [];

    const under = contact[i + 1 + PROCESS.zGapLayers + 2];
    const wide = under ? open(under, 0.8) : [];
    const thin = above ? diff(above, offset(open(above, 0.8), 0.3)) : [];
    for (const [zone, solid] of [[wide, true], [thin, false]]) {
      for (const isle of islands(zone)) {
        const g = SPREAD * U;
        const cells = toCells(nodes);
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, added = 0;
        for (const q of isle[0]) {
          if (q.X < x0) x0 = q.X;
          if (q.X > x1) x1 = q.X;
          if (q.Y < y0) y0 = q.Y;
          if (q.Y > y1) y1 = q.Y;
        }
        const add = (x, y) => {
          const node = { x, y, up: 0 };
          if (nearestNode(cells, node, solid ? 0.6 * SPREAD : SPREAD)[0]) return;
          nodes.push(node);
          addToCells(cells, node);
          added += 1;
        };
        if (solid) {
          for (let a = Math.ceil(x0 / g); a * g <= x1; a += 1) {
            for (let b = Math.ceil(y0 / g); b * g <= y1; b += 1) if (isInside(isle, a * g, b * g)) add(a * g, b * g);
          }
        }
        // Along the rim, and for strips too narrow for the grid.
        for (const p of solid ? offset(isle, -0.7) : isle) {
          for (let a = 0; a < p.length; a += 1) {
            const q = p[(a + 1) % p.length];
            const parts = Math.max(1, Math.ceil(Math.hypot(q.X - p[a].X, q.Y - p[a].Y) / g));
            for (let t = 0; t < parts; t += 1) {
              add(p[a].X + ((q.X - p[a].X) * t) / parts, p[a].Y + ((q.Y - p[a].Y) * t) / parts);
            }
          }
        }
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
        if (!added && solid && !nearestNode(cells, { x: mx, y: my }, SPREAD)[0]) add(mx, my);
      }
    }

    if (nodes.length) {
      const cells = toCells(nodes);
      const kept = [];
      for (const q of nodes) {
        if (q.gone) continue;
        const [other, gap] = nearestNode(cells, q, 40);
        q.to = other;
        q.gap = gap;
        if (other && gap < 2 * STEP + 0.5) {
          other.gone = true;
          q.x = (q.x + other.x) / 2;
          q.y = (q.y + other.y) / 2;
          q.up = Math.max(q.up, other.up);
          q.to = null;
        }
        kept.push(q);
      }
      for (const q of kept) {
        const length = q.gap * U || 1;
        q.nx = q.to ? q.x + ((q.to.x - q.x) / length) * STEP * U : q.x;
        q.ny = q.to ? q.y + ((q.to.y - q.y) / length) * STEP * U : q.y;
      }
      nodes = [];
      for (const q of kept) {
        const radius = Math.min(MOST, TIP + q.up * WIDER);
        let x = q.nx, y = q.ny;
        q.close = false;
        if (layers[i].length) {
          const [ex, ey, d] = nearestEdge(layers[i], x, y);
          const want = PROCESS.xyGapMm + radius;
          const within = isInside(layers[i], x, y);
          q.close = d < want + 2;
          if (within || d < want) {
            if (within && d > 2 * h + 0.3) continue; // landed on top of the model
            const go = Math.min(h * 1.2, within ? d + want : want - d);
            const dx = within ? ex - x : x - ex, dy = within ? ey - y : y - ey;
            const length = Math.hypot(dx, dy) || 1;
            x += (dx / length) * go * U;
            y += (dy / length) * go * U;
          }
        }
        q.x = x;
        q.y = y;
        q.up += h;
        q.r = radius;
        nodes.push(q);
      }
    }

    // Only branches that touch are joined into one outline: thousands of loose tips stay quick.
    const cells = toCells(nodes);
    const reach = (q) => (q.r + (i ? 0 : 1.5)) * U;
    const rings = [];
    for (const q of nodes) q.seen = false;
    for (const first of nodes) {
      if (first.seen) continue;
      const group = [first];
      first.seen = true;
      let cut = lid.length > 0;
      for (let k = 0; k < group.length; k += 1) {
        const q = group[k];
        const ca = Math.floor(q.x / CELL), cb = Math.floor(q.y / CELL);
        cut = cut || q.close;
        for (let a = -3; a <= 3; a += 1) {
          for (let b = -3; b <= 3; b += 1) {
            for (const p of cells.get(`${ca + a},${cb + b}`) || []) {
              if (!p.seen && Math.hypot(p.x - q.x, p.y - q.y) < reach(p) + reach(q)) {
                p.seen = true;
                group.push(p);
              }
            }
          }
        }
      }
      let ring = group.map((q) =>
        CIRCLE.map(([a, b]) => ({ X: Math.round(q.x + a * reach(q)), Y: Math.round(q.y + b * reach(q)) })));
      if (group.length > 1) ring = union(ring, []);
      if (cut) {
        ring = diff(ring, wall);
        if (lid.length && ring.length) ring = diff(ring, lid);
      }
      if (group.length > 1 || cut) ring = clean(open(ring, 0.2), 0.03);
      if (ring.length) rings.push(ring);
    }
    if (rings.length || lid.length) supports[i] = { rings, lid };
    if (i % 10 === 0) tell(1 - i / n);
  }
  return supports;
}

// The supports as a stack of thick slices, for the picture on the bill:
// [{ z, height, islands: [[outline, ...holes]] }], each path [x, y, x, y, ...]
// in mm. Slices are skipped so that even big supports stay quick to draw.
const MAX_SLICES = 150, MAX_RINGS = 15000;
function supportSlices(supports, h) {
  const rings = supports.reduce((sum, layer) => sum + (layer ? layer.rings.length : 0), 0);
  const step = Math.max(1, Math.ceil(supports.length / MAX_SLICES), Math.ceil(rings / MAX_RINGS));
  const slices = [];
  for (let i = 0; i < supports.length; i += step) {
    if (!supports[i]) continue;
    const { rings: branches, lid } = supports[i];
    const isles = islands(clean([...branches.flat(), ...lid], 0.1));
    if (!isles.length) continue;
    slices.push({
      z: i * h,
      height: Math.min(step, supports.length - i) * h,
      islands: isles.map((isle) => isle.map((path) => Float32Array.from(path.flatMap((p) => [p.X / U, p.Y / U])))),
    });
  }
  return slices;
}

/* ---------- the whole job, in three steps ---------- */

// Line spacings for one layer height and nozzle. The billing app has a 0.4 mm
// nozzle only; other nozzles draw lines narrower or wider in proportion.
function lineSizes(h, nozzle) {
  const scale = nozzle / 0.4;
  const rounding = h * (1 - Math.PI / 4); // lines have round sides, so they sit closer together
  const width = (kind, i) => (i ? LINE_WIDTH[kind] : FIRST_LAYER_WIDTH) * scale;
  const spacing = (kind, i) => width(kind, i) - rounding;
  return { scale, width, spacing, bead: (kind, i) => h * spacing(kind, i) }; // bead: mm³ per mm of line
}

const topLayersFor = (h) => Math.max(PROCESS.topLayers, Math.ceil(PROCESS.topMinMm / h - 1e-6));
// The hair of overlap lets thin bands join up.
const bare = (a, b) => (a === b ? [] : offset(diff(a, b), 0.01));

/**
 * Step 1: cuts the model into layer outlines.
 * tri: Float32Array of triangle corners in mm, z up (9 numbers each).
 * Returns { h, nozzle, n, layers }, or null for an empty model.
 */
export function cutModel(source, { layerHeight: h = 0.2, nozzle = 0.4 } = {}, tell = () => {}) {
  if (source.length < 9) return null;
  const tri = placeOnBed(source);
  let height = 0;
  for (let i = 2; i < tri.length; i += 3) if (tri[i] > height) height = tri[i];
  if (!(height > 0)) return null;
  const n = Math.max(1, Math.round(height / h));

  const segments = cutLayers(tri, h, n);
  const layers = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const paths = outlines(segments[i]);
    segments[i] = null;
    layers[i] = i && same(paths, layers[i - 1]) ? layers[i - 1] : paths;
    if (i % 10 === 0) tell(i / n);
  }
  return { h, nozzle, n, layers };
}

/** The part of a cut model that shapeLayers needs for layers from..to-1. */
export function modelPart({ h, nozzle, n, layers }, from, to) {
  const part = {};
  const last = Math.min(n, to + topLayersFor(h) + 1);
  for (let i = Math.max(0, from - PROCESS.bottomLayers - 1); i < last; i += 1) part[i] = layers[i];
  return { h, nozzle, n, layers: part };
}

/**
 * Step 2, the slow one: walls and solid skins of layers from..to-1. Layers don't
 * depend on each other here, so several workers can share them.
 * Returns one { shell, inner, solid, tiny } per layer: mm³ of wall, the area
 * inside the walls, its solid part, and islands too small for infill.
 */
export function shapeLayers({ h, nozzle, n, layers }, from, to, tell = () => {}) {
  const { width, spacing, bead } = lineSizes(h, nozzle);
  const tops = topLayersFor(h);
  const bottoms = PROCESS.bottomLayers;
  const first = Math.max(0, from - bottoms);
  const last = Math.min(n, to + tops);

  const shell = {}, inner = {}, upSkin = {}, downSkin = {};
  for (let i = first; i < last; i += 1) {
    upSkin[i] = i === n - 1 ? layers[i] : bare(layers[i], layers[i + 1]);
    downSkin[i] = i === 0 ? layers[i] : bare(layers[i], layers[i - 1]);
    if (i > 1 && i > first && layers[i] === layers[i - 1]) {
      shell[i] = shell[i - 1];
      inner[i] = inner[i - 1];
      continue;
    }
    let rest = layers[i];
    let lines = 0;
    let slivers = 0; // too thin for a whole line
    for (let k = 0; k < PROCESS.walls && rest.length; k += 1) {
      const step = spacing(k ? INNER : OUTER, i);
      const half = (k ? step : width(OUTER, i)) / 2;
      const tight = 0.3 * step;
      const line = clean(offset(offset(rest, -half - tight), tight), 0.01);
      const cover = offset(line, half);
      if (area(rest) - area(cover) > 0.05) slivers += Math.max(0, area(open(diff(rest, cover), 0.06)));
      if (!line.length) {
        if (!k) slivers = 0;
        rest = [];
        break;
      }
      lines += loopLength(line) * bead(k ? INNER : OUTER, i);
      rest = offset(line, -step / 2);
    }
    shell[i] = lines + slivers * h;
    inner[i] = rest;
    if (i % 5 === 0) tell((0.3 * (i - first)) / (last - first));
  }

  const out = [];
  const solidStep = spacing(SOLID, 1);
  for (let i = from; i < to; i += 1) {
    const inside = inner[i];
    let solid = [], tiny = [];
    if (inside.length) {
      // Solid where the outside is less than the skin thickness away: above,
      // below, or sideways through a slope.
      tiny = islands(inside).filter((isle) => area(offset(isle, 0.06)) < 15).flat();
      let skins = [], deep = inside, seen = null;
      const see = (j) => {
        if (deep.length && inner[j] !== inside && inner[j] !== seen) {
          deep = inner[j].length ? inter(deep, inner[j]) : [];
          seen = inner[j];
        }
      };
      for (let k = 0; k < tops && i + k < n; k += 1) {
        if (upSkin[i + k].length) skins = skins.concat(upSkin[i + k]);
        see(i + k);
      }
      for (let k = 0; k < bottoms && i - k >= 0; k += 1) {
        if (downSkin[i - k].length) skins = skins.concat(downSkin[i - k]);
        see(i - k);
      }
      let all = skins.length ? inter(inside, union(skins, [])) : [];
      if (deep !== inside) {
        const slope = diff(inside, deep);
        if (slope.length) all = union(all, slope);
      }
      if (all.length) {
        // Drop bands thinner than a line, close gaps thinner than a line, then overlap a little.
        const a = 0.34 * solidStep, b = 0.63 * solidStep;
        solid = offset(offset(offset(all, -a), a + b), 0.21 * solidStep - b);
        solid = inter(islands(solid).filter((isle) => area(isle) > 0.6).flat(), inside);
      }
    }
    out.push({ shell: shell[i], inner: inside, solid, tiny });
    if (i % 5 === 0) tell(0.3 + (0.7 * (i - from)) / (to - from));
  }
  return out;
}

/**
 * Step 3: infill, supports and the plastic in every layer.
 * shapes: what shapeLayers returned, for all layers in order.
 * Returns { modelMm3: { [infill]: mm³ }, supportMm3, outlineMm3, layers,
 * needsSupport, supportShape }. Every infill on offer is worked out in one go, because only
 * the infill lines differ. Volumes are before the material's flow ratio;
 * outlineMm3 is the part filled solid, for resin.
 */
export function finishEstimate({ h, nozzle, n, layers }, shapes, infills = INFILLS, tell = () => {}) {
  const { scale, spacing, bead } = lineSizes(h, nozzle);

  /* solid and sparse areas */
  // The first solid layer over sparse infill or air is laid as round, thicker strands.
  const strandArea = (solid, low, air) =>
    (solid.length && (low.length || air.length) ? area(open(inter(solid, union(low, air)), 0.3)) : 0);
  const printsSolid = infills.some((infill) => infill >= 99);
  const fills = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const { inner: inside, tiny } = shapes[i];
    let { solid } = shapes[i];
    let sparse = [];
    if (inside.length) {
      sparse = solid.length ? open(diff(inside, solid), 0.02) : inside;
      if (i && solid.length && fills[i - 1].sparse.length) {
        // Strands over sparse infill reach a little further, to rest on it.
        const on = open(inter(solid, fills[i - 1].sparse), 0.3);
        if (area(on) > 4) {
          solid = inter(union(solid, offset(on, 2)), inside);
          sparse = open(diff(inside, solid), 0.02);
        }
      }
      // Tiny pockets print solid.
      const small = islands(sparse).filter((isle) => area(isle) < 8 || (tiny.length && inter(isle, tiny).length));
      if (small.length) {
        solid = union(solid, small.flat());
        sparse = open(diff(sparse, small.flat()), 0.02);
      }
    }
    const air = i ? bare(layers[i], layers[i - 1]) : [];
    fills[i] = {
      solid,
      sparse,
      over: i ? strandArea(solid, fills[i - 1].sparse, air) : 0,
      overFull: i && printsSolid ? strandArea(inside, [], air) : 0, // at 100% infill
    };
    if (i % 5 === 0) tell((0.4 * i) / n);
  }

  /* overhangs, then the supports that hold them */
  const reach = h * Math.tan((PROCESS.overhangAngle * Math.PI) / 180);
  const contact = new Array(n + 1).fill(null);
  let overhang = 0;
  for (let i = 1; i < n; i += 1) {
    if (layers[i] === layers[i - 1] || !layers[i].length) continue;
    const raw = diff(layers[i], offset(layers[i - 1], reach));
    if (!raw.length) continue;
    const keep = [];
    for (const piece of islands(open(raw, 0.02))) {
      const size = area(piece);
      if (size < 0.15) continue;
      // A short bridge that carries on from an unsupported overhang just below is held up with it.
      const joins = contact[i - 1] && inter(piece, offset(contact[i - 1], reach + 0.3)).length;
      if (!joins && selfHolding(piece, layers[i - 1], layers, i, h, PROCESS.bridgeMm)) continue;
      overhang += size;
      keep.push(...piece);
    }
    if (keep.length) contact[i] = keep;
    if (i % 10 === 0) tell(0.4 + (0.1 * i) / n);
  }
  const needsSupport = overhang > PROCESS.needsSupportMm2;
  const supports = needsSupport ? growTrees(layers, contact, h, (part) => tell(0.5 + 0.25 * part)) : [];

  /* the plastic in every layer */
  const modelMm3 = Object.fromEntries(infills.map((infill) => [infill, 0]));
  let supportMm3 = 0, outlineMm3 = 0;
  for (let i = 0; i < n; i += 1) {
    outlineMm3 += area(layers[i]) * h;

    const { shell, inner } = shapes[i];
    const { solid, sparse, over, overFull } = fills[i];
    const strands = (size) => (size > 1 ? size * (BRIDGE_HEIGHT * scale - h) : 0);
    const sparseStep = spacing(SPARSE, i);
    const lap = (0.15 * (spacing(INNER, i) + sparseStep)) / 2; // infill overlaps the walls by 15% of a line
    let skin = strands(over);
    if (solid.length) {
      skin += h * area(sparse.length
        ? inter(offset(solid, 0.06), offset(inner, lap))
        : offset(solid, lap));
    }
    const filled = offset(sparse, lap);
    for (const infill of infills) {
      if (infill >= 99) {
        modelMm3[infill] += shell + h * area(offset(inner, lap)) + strands(overFull);
        continue;
      }
      modelMm3[infill] += shell + skin;
      if (!filled.length || !(infill > 0)) continue;
      const gap = (2 * sparseStep) / (infill / 100);
      for (const angle of [Math.PI / 4, -Math.PI / 4]) {
        // Both directions share the same edge to turn on, so the hops count a quarter.
        modelMm3[infill] += hatchLength(filled, angle, gap, 1.6 * gap, 0.3, 0.25) * bead(SPARSE, i);
      }
    }

    if (supports[i]) {
      const { rings, lid } = supports[i];
      let length = loopLength(rings.flatMap((ring) => offset(ring, -0.21 * scale)));
      if (i === 0) {
        const foot = rings.flatMap((ring) => offset(ring, -0.5 * scale));
        length += hatchLength(foot, 0, spacing(SUPPORT, 0), 3, 0.3);
      }
      supportMm3 += length * bead(SUPPORT, i);
      if (lid.length) supportMm3 += hatchLength(lid, Math.PI / 2, 0.92 * scale, 3, 0.2) * bead(INTERFACE, i);
    }
    if (i % 10 === 0) tell(0.75 + (0.25 * i) / n);
  }

  return { modelMm3, supportMm3, outlineMm3, layers: n, needsSupport, supportShape: supportSlices(supports, h) };
}

/** All three steps at once, on this thread. */
export function estimateLayers(source, { infills, ...options } = {}) {
  const model = cutModel(source, options);
  return model && finishEstimate(model, shapeLayers(model, 0, model.n), infills);
}

// The billing app keeps volumes to 0.0001 cm³.
const toCm3 = (mm3) => Math.round((mm3 / 1000) * 1e4) / 1e4;

/** Weight, support and filament from estimateLayers for one infill and material. */
export function figuresFromLayers(result, { infill, material }, density) {
  if (!result) return null;
  const resin = material === "Resin"; // resin prints solid
  const flow = resin ? 1 : FLOW_RATIO[material] ?? 1;
  const modelCm3 = toCm3(resin ? result.outlineMm3 : result.modelMm3[infill] * flow);
  const supportCm3 = toCm3(result.supportMm3 * flow);
  return {
    weightGrams: (modelCm3 + supportCm3) * density,
    supportGrams: supportCm3 * density,
    filamentMetres: resin ? 0 : (modelCm3 + supportCm3) / (Math.PI * 0.875 * 0.875),
    layers: result.layers,
  };
}
