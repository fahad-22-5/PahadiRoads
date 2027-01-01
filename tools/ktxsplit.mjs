// A KTX2 file is a header, a list saying where each level lies, two notes, and the levels, each packed by itself.
// So a file with fewer levels only needs a new header and a new list.

/** Copies a KTX2 file with only some of its levels, sharpest first. */
function only(bytes, from, to) {
  const old = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const levels = []
  for (let i = from; i < to; i++) {
    const at = 80 + i * 24
    const start = Number(old.readBigUInt64LE(at))
    levels.push({ data: old.subarray(start, start + Number(old.readBigUInt64LE(at + 8))), full: old.readBigUInt64LE(at + 16) })
  }
  const head = Buffer.from(old.subarray(0, 80))
  for (const at of [20, 24]) head.writeUInt32LE(Math.max(1, old.readUInt32LE(at) >> from), at)
  head.writeUInt32LE(levels.length, 40)
  let end = 80 + levels.length * 24
  const notes = [48, 56].map((at) => {
    const note = old.subarray(old.readUInt32LE(at), old.readUInt32LE(at) + old.readUInt32LE(at + 4))
    head.writeUInt32LE(end, at)
    end += note.length
    return note
  })
  const list = Buffer.alloc(levels.length * 24)
  const body = []
  // The smallest lies first.
  for (let i = levels.length - 1; i >= 0; i--) {
    const { data, full } = levels[i]
    list.writeBigUInt64LE(BigInt(end), i * 24)
    list.writeBigUInt64LE(BigInt(data.length), i * 24 + 8)
    list.writeBigUInt64LE(full, i * 24 + 16)
    body.push(data)
    end += data.length
  }
  return Buffer.concat([head, list, ...notes, ...body])
}

/** Takes the sharpest level out of a UASTC picture, leaving two whole files. */
export function split(bytes) {
  const count = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).readUInt32LE(40)
  return { top: only(bytes, 0, 1), rest: only(bytes, 1, count) }
}
