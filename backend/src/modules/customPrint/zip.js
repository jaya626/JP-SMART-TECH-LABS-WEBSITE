const zlib = require("zlib");

// ==========================================
// MINIMAL ZIP READER
// A .3mf file is a zip archive. Bambu Studio puts its slicing results
// (Metadata/slice_info.config and the G-code) inside it, so the slicer
// service needs to read one entry by name. Handles stored and deflated
// entries, which is all a 3MF uses.
// ==========================================

const END_OF_CENTRAL_DIR = 0x06054b50;
const CENTRAL_FILE_HEADER = 0x02014b50;
const LOCAL_FILE_HEADER = 0x04034b50;

const findEndOfCentralDirectory = (buffer) => {
    // The record is at least 22 bytes and may be followed by a comment.
    const stop = Math.max(0, buffer.length - 22 - 0xffff);
    for (let offset = buffer.length - 22; offset >= stop; offset -= 1) {
        if (buffer.readUInt32LE(offset) === END_OF_CENTRAL_DIR) return offset;
    }
    return -1;
};

// Returns [{ name, method, compressedSize, localOffset }].
const listEntries = (buffer) => {
    const end = findEndOfCentralDirectory(buffer);
    if (end < 0) throw new Error("Not a zip file");

    const count = buffer.readUInt16LE(end + 10);
    let offset = buffer.readUInt32LE(end + 16);
    const entries = [];

    for (let index = 0; index < count; index += 1) {
        if (buffer.readUInt32LE(offset) !== CENTRAL_FILE_HEADER) throw new Error("Broken zip directory");

        const method = buffer.readUInt16LE(offset + 10);
        const compressedSize = buffer.readUInt32LE(offset + 20);
        const nameLength = buffer.readUInt16LE(offset + 28);
        const extraLength = buffer.readUInt16LE(offset + 30);
        const commentLength = buffer.readUInt16LE(offset + 32);
        const localOffset = buffer.readUInt32LE(offset + 42);
        const name = buffer.toString("utf8", offset + 46, offset + 46 + nameLength);

        entries.push({ name, method, compressedSize, localOffset });
        offset += 46 + nameLength + extraLength + commentLength;
    }

    return entries;
};

const readEntry = (buffer, entry) => {
    const header = entry.localOffset;
    if (buffer.readUInt32LE(header) !== LOCAL_FILE_HEADER) throw new Error("Broken zip entry");

    const nameLength = buffer.readUInt16LE(header + 26);
    const extraLength = buffer.readUInt16LE(header + 28);
    const start = header + 30 + nameLength + extraLength;
    const data = buffer.subarray(start, start + entry.compressedSize);

    if (entry.method === 0) return data;
    if (entry.method === 8) return zlib.inflateRawSync(data);
    throw new Error(`Unsupported zip compression method ${entry.method}`);
};

// Text of the first entry whose name passes the test, or null.
const readText = (buffer, test) => {
    const entry = listEntries(buffer).find((item) => test(item.name));
    return entry ? readEntry(buffer, entry).toString("utf8") : null;
};

module.exports = { listEntries, readEntry, readText };
