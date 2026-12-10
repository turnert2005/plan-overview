// Reads a stored zip archive back for the tests the way an unzip tool does: from the end record, through the central directory, to each entry, checking every field it passes.
import { expect } from "vitest"
import { crc32 } from "../src/zip"

export function unzip(bytes: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const end = bytes.length - 22
  expect(view.getUint32(end, true)).toBe(0x06054b50)
  const count = view.getUint16(end + 10, true)
  expect(view.getUint16(end + 8, true)).toBe(count)
  const size = view.getUint32(end + 12, true)
  let at = view.getUint32(end + 16, true)
  expect(at + size).toBe(end)
  const files = new Map<string, Uint8Array>()
  const decoder = new TextDecoder("utf-8", { fatal: true })
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50)
    expect(view.getUint16(at + 8, true) & 0x0800).toBe(0x0800)
    expect(view.getUint16(at + 10, true)).toBe(0)
    const crc = view.getUint32(at + 16, true)
    const stored = view.getUint32(at + 20, true)
    expect(view.getUint32(at + 24, true)).toBe(stored)
    const nameLength = view.getUint16(at + 28, true)
    const extra = view.getUint16(at + 30, true)
    const comment = view.getUint16(at + 32, true)
    const offset = view.getUint32(at + 42, true)
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength))
    expect(view.getUint32(offset, true)).toBe(0x04034b50)
    expect(view.getUint32(offset + 14, true)).toBe(crc)
    const localName = view.getUint16(offset + 26, true)
    const localExtra = view.getUint16(offset + 28, true)
    expect(decoder.decode(bytes.subarray(offset + 30, offset + 30 + localName))).toBe(name)
    const start = offset + 30 + localName + localExtra
    const data = bytes.subarray(start, start + stored)
    expect(crc32(data)).toBe(crc)
    files.set(name, data)
    at += 46 + nameLength + extra + comment
  }
  expect(at).toBe(end)
  return files
}

// The text of one entry, or a failed test when the archive lacks it.
export function entry(files: Map<string, Uint8Array>, name: string): string {
  const data = files.get(name)
  expect(data, name).toBeDefined()
  return new TextDecoder().decode(data)
}
