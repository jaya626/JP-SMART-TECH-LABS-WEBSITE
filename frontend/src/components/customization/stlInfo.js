// Reads an STL (binary or ASCII) without three.js: size, volume and
// triangle count for the details, and the triangles for the layer estimate.
// STL units are taken as millimetres.

const MAX_BYTES = 20 * 1024 * 1024;

const isBinary = (view, length) => {
  if (length < 84) return false;
  const triangles = view.getUint32(80, true);
  return triangles > 0 && 84 + triangles * 50 === length;
};

function measure(triangles) {
  let volume = 0;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let count = 0;

  for (const [a, b, c] of triangles()) {
    count += 1;
    volume +=
      a[0] * (b[1] * c[2] - b[2] * c[1]) +
      a[1] * (b[2] * c[0] - b[0] * c[2]) +
      a[2] * (b[0] * c[1] - b[1] * c[0]);
    for (const point of [a, b, c]) {
      for (let axis = 0; axis < 3; axis += 1) {
        if (point[axis] < min[axis]) min[axis] = point[axis];
        if (point[axis] > max[axis]) max[axis] = point[axis];
      }
    }
  }

  if (!count) return null;
  return {
    x: max[0] - min[0],
    y: max[1] - min[1],
    z: max[2] - min[2],
    volume: Math.abs(volume / 6) / 1000, // cm³
    triangles: count,
  };
}

function* binaryTriangles(view) {
  const count = view.getUint32(80, true);
  for (let i = 0; i < count; i += 1) {
    const base = 84 + i * 50 + 12;
    const vertex = (n) => [
      view.getFloat32(base + n * 12, true),
      view.getFloat32(base + n * 12 + 4, true),
      view.getFloat32(base + n * 12 + 8, true),
    ];
    yield [vertex(0), vertex(1), vertex(2)];
  }
}

function* asciiTriangles(text) {
  const pattern = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
  let points = [];
  for (const match of text.matchAll(pattern)) {
    points.push([Number(match[1]), Number(match[2]), Number(match[3])]);
    if (points.length === 3) {
      yield points;
      points = [];
    }
  }
}

/**
 * Checks and measures an STL.
 * Returns { valid: true, format, info } or { valid: false, message }.
 */
export function readStl(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 15) {
    return { valid: false, message: "The file is empty or not an STL." };
  }
  if (buffer.byteLength > MAX_BYTES) {
    return { valid: false, message: "Each file must be 20 MB or smaller." };
  }

  const view = new DataView(buffer);

  if (isBinary(view, buffer.byteLength)) {
    const info = measure(() => binaryTriangles(view));
    return info ? { valid: true, format: "Binary STL", info } : { valid: false, message: "This STL has no triangles." };
  }

  const head = new TextDecoder().decode(buffer.slice(0, 2000)).trim();
  if (/^solid\b/i.test(head)) {
    const info = measure(() => asciiTriangles(new TextDecoder().decode(buffer)));
    if (info) return { valid: true, format: "ASCII STL", info };
  }

  return { valid: false, message: "This isn't a valid STL file (binary or ASCII)." };
}

/**
 * Triangle corners of a valid STL as one Float32Array (9 numbers each, mm,
 * z up), for the layer estimate.
 */
export function stlTriangles(buffer) {
  const view = new DataView(buffer);
  if (isBinary(view, buffer.byteLength)) {
    const count = view.getUint32(80, true);
    const out = new Float32Array(count * 9);
    for (let i = 0; i < count; i += 1) {
      const base = 84 + i * 50 + 12;
      for (let k = 0; k < 9; k += 1) out[i * 9 + k] = view.getFloat32(base + k * 4, true);
    }
    return out;
  }
  const values = [];
  for (const [a, b, c] of asciiTriangles(new TextDecoder().decode(buffer))) values.push(...a, ...b, ...c);
  return new Float32Array(values);
}
