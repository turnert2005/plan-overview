// Tests for the zip writer that both downloads share: the checksum, the archive's layout, and the names it refuses.
import { describe, expect, it } from "vitest"
import { crc32, utf8, zip } from "../src/zip"
import { entry, unzip } from "./unzip"

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(utf8("123456789"))).toBe(0xcbf43926)
  })

  it("is zero for no bytes", () => {
    expect(crc32(new Uint8Array(0))).toBe(0)
  })

  it("matches a known pangram", () => {
    expect(crc32(utf8("The quick brown fox jumps over the lazy dog"))).toBe(0x414fa339)
  })
})

describe("zip", () => {
  it("reads back every entry in order with its bytes", () => {
    const archive = zip([
      { name: "[Content_Types].xml", data: utf8("<Types/>") },
      { name: "xl/workbook.xml", data: utf8("<workbook/>") },
    ])
    const files = unzip(archive)
    expect([...files.keys()]).toEqual(["[Content_Types].xml", "xl/workbook.xml"])
    expect(entry(files, "xl/workbook.xml")).toBe("<workbook/>")
  })

  it("writes names and text outside ASCII as UTF-8", () => {
    const files = unzip(zip([{ name: "docs/Prüfung.xml", data: utf8("Größe ✓ 𝄞") }]))
    expect(entry(files, "docs/Prüfung.xml")).toBe("Größe ✓ 𝄞")
  })

  it("writes the same bytes for the same entries", () => {
    const entries = [{ name: "a.xml", data: utf8("<a/>") }]
    expect(zip(entries)).toEqual(zip(entries))
  })

  it("stamps each entry with the first day DOS can hold, so no clock reaches the file", () => {
    const archive = zip([{ name: "a.xml", data: utf8("<a/>") }])
    const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength)
    expect(view.getUint16(10, true)).toBe(0)
    expect(view.getUint16(12, true)).toBe(0x21)
  })

  it("writes an empty archive as a lone end record", () => {
    const archive = zip([])
    expect(archive.length).toBe(22)
    expect(unzip(archive).size).toBe(0)
  })

  it("keeps an empty entry", () => {
    expect(unzip(zip([{ name: "empty.txt", data: new Uint8Array(0) }])).get("empty.txt")?.length).toBe(0)
  })

  it("refuses a name used twice", () => {
    expect(() => zip([{ name: "a.xml", data: utf8("1") }, { name: "a.xml", data: utf8("2") }])).toThrow(/twice/)
  })

  it("refuses an empty name, a leading slash and a backslash", () => {
    for (const name of ["", "/a.xml", "xl\\a.xml"]) {
      expect(() => zip([{ name, data: utf8("1") }])).toThrow(/name/)
    }
  })
})
