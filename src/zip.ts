// Writes a zip archive, the container a Word report and an Excel workbook share, with every entry stored as is.
// Stored entries need no compression library, and the files these downloads hold are small.
// Every entry carries the first day DOS can hold, so the same entries always give the same bytes.
// Pure: no SDK, no DOM, no clock.

export interface ZipEntry {
  name: string
  data: Uint8Array
}

const TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

// The CRC-32 a zip entry carries, so a reader can tell the bytes arrived whole.
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const encoder = new TextEncoder()

export function utf8(text: string): Uint8Array {
  return encoder.encode(text)
}

// 1980-01-01 00:00 in the DOS date and time fields.
const DOS_TIME = 0
const DOS_DATE = (1 << 5) | 1
// Version 2.0, the least that a stored entry with a folder in its name needs.
const VERSION = 20
// Bit 11: the name is UTF-8.
const FLAGS = 0x0800
const LOCAL = 30
const CENTRAL = 46
const END = 22

export function zip(entries: readonly ZipEntry[]): Uint8Array<ArrayBuffer> {
  const seen = new Set<string>()
  const names = entries.map((e) => {
    if (e.name === "" || e.name.startsWith("/") || e.name.includes("\\")) {
      throw new Error(`A zip entry name must be a relative path with forward slashes: "${e.name}".`)
    }
    if (seen.has(e.name)) throw new Error(`A zip entry name is used twice: "${e.name}".`)
    seen.add(e.name)
    return utf8(e.name)
  })
  if (entries.length > 0xffff) throw new Error("A zip without ZIP64 holds at most 65535 entries.")
  const crcs = entries.map((e) => crc32(e.data))
  const localSize = entries.reduce((sum, e, i) => sum + LOCAL + names[i].length + e.data.length, 0)
  const centralSize = names.reduce((sum, name) => sum + CENTRAL + name.length, 0)
  const total = localSize + centralSize + END
  if (total > 0xffffffff) throw new Error("A zip without ZIP64 holds at most 4 GiB.")
  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)
  const offsets: number[] = []
  let at = 0
  entries.forEach((e, i) => {
    offsets.push(at)
    view.setUint32(at, 0x04034b50, true)
    view.setUint16(at + 4, VERSION, true)
    view.setUint16(at + 6, FLAGS, true)
    view.setUint16(at + 8, 0, true)
    view.setUint16(at + 10, DOS_TIME, true)
    view.setUint16(at + 12, DOS_DATE, true)
    view.setUint32(at + 14, crcs[i], true)
    view.setUint32(at + 18, e.data.length, true)
    view.setUint32(at + 22, e.data.length, true)
    view.setUint16(at + 26, names[i].length, true)
    view.setUint16(at + 28, 0, true)
    out.set(names[i], at + LOCAL)
    out.set(e.data, at + LOCAL + names[i].length)
    at += LOCAL + names[i].length + e.data.length
  })
  const central = at
  entries.forEach((e, i) => {
    view.setUint32(at, 0x02014b50, true)
    view.setUint16(at + 4, VERSION, true)
    view.setUint16(at + 6, VERSION, true)
    view.setUint16(at + 8, FLAGS, true)
    view.setUint16(at + 10, 0, true)
    view.setUint16(at + 12, DOS_TIME, true)
    view.setUint16(at + 14, DOS_DATE, true)
    view.setUint32(at + 16, crcs[i], true)
    view.setUint32(at + 20, e.data.length, true)
    view.setUint32(at + 24, e.data.length, true)
    view.setUint16(at + 28, names[i].length, true)
    view.setUint32(at + 42, offsets[i], true)
    out.set(names[i], at + CENTRAL)
    at += CENTRAL + names[i].length
  })
  view.setUint32(at, 0x06054b50, true)
  view.setUint16(at + 8, entries.length, true)
  view.setUint16(at + 10, entries.length, true)
  view.setUint32(at + 12, at - central, true)
  view.setUint32(at + 16, central, true)
  return out
}
