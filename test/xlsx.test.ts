// Tests for the workbook writer: the package's parts, the heading row's look, how each sheet prints, cells of each kind, text kept exactly as given, and the sheet names Excel refuses.
import { describe, expect, it } from "vitest"
import { isExcelDay, workbook, type Sheet } from "../src/xlsx"
import { entry, unzip } from "./unzip"

const CREATED = new Date("2026-12-10T15:04:05.678Z")

function parts(sheets: Sheet[], title = "Plan 22"): Map<string, Uint8Array> {
  return unzip(workbook(sheets, { title, created: CREATED }))
}

function sheetXml(sheet: Sheet): string {
  return entry(parts([sheet]), "xl/worksheets/sheet1.xml")
}

const one = (cell: Sheet["rows"][number][number], heading = "Value"): Sheet => ({ name: "Cases", columns: [{ heading }], rows: [[cell]] })

// The elements of one kind in a part of styles.xml, in order, so an index in a cell format finds its element.
function children(styles: string, parent: string, child: string): string[] {
  const body = new RegExp(`<${parent}[^>]*>([\\s\\S]*?)</${parent}>`).exec(styles)?.[1] ?? ""
  return [...body.matchAll(new RegExp(`<${child}(?:\\s[^>]*)?(?:/>|>[\\s\\S]*?</${child}>)`, "g"))].map((m) => m[0])
}

const attr = (element: string, name: string): string | undefined => new RegExp(`\\b${name}="([^"]*)"`).exec(element)?.[1]

// The format a cell is shown in: its number format, font, fill, border and alignment, read through styles.xml.
function formatOf(files: Map<string, Uint8Array>, ref: string) {
  const cell = new RegExp(`<c r="${ref}"(?: s="(\\d+)")?[ >]`).exec(entry(files, "xl/worksheets/sheet1.xml"))
  if (!cell) throw new Error(`No cell ${ref}.`)
  const styles = entry(files, "xl/styles.xml")
  const xf = children(styles, "cellXfs", "xf")[Number(cell[1] ?? 0)]
  const pick = (parent: string, child: string, id: string) => children(styles, parent, child)[Number(attr(xf, id))]
  return {
    numFmt: Number(attr(xf, "numFmtId")),
    font: pick("fonts", "font", "fontId"),
    fill: pick("fills", "fill", "fillId"),
    border: pick("borders", "border", "borderId"),
    horizontal: attr(xf, "horizontal"),
  }
}

describe("the package", () => {
  const sheets: Sheet[] = [
    { name: "Summary", columns: [{ heading: "Field" }, { heading: "Value" }], rows: [["Plan", "Sprint 22"]], filter: false },
    { name: "Retest queue", columns: [{ heading: "Case" }], rows: [[7]] },
  ]
  const files = parts(sheets, "Plan <A> & B")

  it("holds the parts a workbook needs and no shared strings", () => {
    expect([...files.keys()]).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "docProps/core.xml",
      "xl/workbook.xml",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
    ])
  })

  it("declares the content type of every part", () => {
    const types = entry(files, "[Content_Types].xml")
    expect(types).toContain('<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>')
    expect(types).toContain('<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>')
    expect(types).toContain('<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>')
    expect(types).toContain('<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>')
  })

  it("points the package at the workbook and its properties", () => {
    const rels = entry(files, "_rels/.rels")
    expect(rels).toContain('Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"')
    expect(rels).toContain('Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"')
  })

  it("lists the sheets in order and points each at its part", () => {
    const book = entry(files, "xl/workbook.xml")
    expect(book).toContain('<sheet name="Summary" sheetId="1" r:id="rId1"/><sheet name="Retest queue" sheetId="2" r:id="rId2"/>')
    const rels = entry(files, "xl/_rels/workbook.xml.rels")
    expect(rels).toContain('Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"')
    expect(rels).toContain('Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"')
  })

  it("titles the file and stamps when it was made, to the second", () => {
    const core = entry(files, "docProps/core.xml")
    expect(core).toContain("<dc:title>Plan &lt;A&gt; &amp; B</dc:title>")
    expect(core).toContain('<dcterms:created xsi:type="dcterms:W3CDTF">2026-12-10T15:04:05Z</dcterms:created>')
  })

  it("names no person in the file's properties", () => {
    expect(entry(files, "docProps/core.xml")).not.toMatch(/creator|lastModifiedBy/)
  })

  it("never writes a formula in any part", () => {
    for (const name of files.keys()) expect(entry(files, name)).not.toMatch(/<f[ >]/)
  })

  it("opens on the first sheet only", () => {
    expect(entry(files, "xl/worksheets/sheet1.xml")).toContain('tabSelected="1"')
    expect(entry(files, "xl/worksheets/sheet2.xml")).not.toContain("tabSelected")
  })

  it("defines a filter range only for a sheet with a filter", () => {
    const book = entry(files, "xl/workbook.xml")
    expect(book).toContain(`<definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">'Retest queue'!$A$1:$A$2</definedName>`)
    expect(book).not.toContain('_xlnm._FilterDatabase" localSheetId="0"')
    expect(entry(files, "xl/worksheets/sheet1.xml")).not.toContain("<autoFilter")
    expect(entry(files, "xl/worksheets/sheet2.xml")).toContain('<autoFilter ref="A1:A2"/>')
  })
})

describe("a sheet", () => {
  const sheet: Sheet = {
    name: "Cases",
    columns: [{ heading: "Case" }, { heading: "Title" }, { heading: "Outcome" }],
    rows: [[101, "Sign in", "Passed"], [102, "Sign out", null]],
  }
  const xml = sheetXml(sheet)

  it("writes the headings as a bold first row", () => {
    expect(xml).toContain('<row r="1"><c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">Case</t></is></c><c r="B1" s="1" t="inlineStr">')
  })

  it("sets the headings in bold on a light gray fill over a rule, as the report does", () => {
    const header = formatOf(parts([sheet]), "B1")
    expect(header.font).toContain("<b/>")
    expect(header.fill).toBe('<fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill>')
    expect(header.border).toBe('<border><left/><right/><top/><bottom style="medium"><color rgb="FF404040"/></bottom><diagonal/></border>')
  })

  it("leaves the body unfilled and unruled", () => {
    const body = formatOf(parts([sheet]), "B2")
    expect(body.fill).toBe('<fill><patternFill patternType="none"/></fill>')
    expect(body.border).toBe("<border><left/><right/><top/><bottom/><diagonal/></border>")
  })

  it("freezes the heading row", () => {
    expect(xml).toContain('<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>')
  })

  it("filters across the headings and every row", () => {
    expect(xml).toContain('<autoFilter ref="A1:C3"/>')
  })

  it("leaves an empty cell out", () => {
    expect(xml).toContain('<row r="3"><c r="A3"><v>102</v></c><c r="B3" t="inlineStr"><is><t xml:space="preserve">Sign out</t></is></c></row>')
  })

  it("keeps the parts of a worksheet in the order Excel reads them", () => {
    const order = ["<sheetPr>", "<sheetViews>", "<cols>", "<sheetData>", "<autoFilter", "<pageMargins", "<pageSetup"].map((tag) => xml.indexOf(tag))
    expect(order.every((at) => at >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it("prints landscape, one page wide and as many pages tall as it needs", () => {
    expect(xml).toContain('<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>')
    expect(xml).toContain('<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>')
  })

  it("prints its heading row at the top of every page", () => {
    const files = parts([{ ...sheet, name: "Retest queue" }, { ...sheet, name: "Summary", filter: false }])
    const book = entry(files, "xl/workbook.xml")
    expect(book).toContain(`<definedName name="_xlnm.Print_Titles" localSheetId="0">'Retest queue'!$1:$1</definedName>`)
    expect(book).toContain(`<definedName name="_xlnm.Print_Titles" localSheetId="1">'Summary'!$1:$1</definedName>`)
  })

  it("shows its gridlines unless it turns them off", () => {
    expect(xml).not.toContain("showGridLines")
    expect(sheetXml({ ...sheet, gridlines: false })).toContain('<sheetView showGridLines="0" tabSelected="1" workbookViewId="0">')
  })

  it("names columns past Z the way Excel does", () => {
    const wide: Sheet = { name: "Wide", columns: Array.from({ length: 28 }, (_, i) => ({ heading: `C${i}` })), rows: [] }
    expect(sheetXml(wide)).toContain('<autoFilter ref="A1:AB1"/>')
  })

  it("sizes each column to its longest line, within bounds", () => {
    const sized: Sheet = {
      name: "Sized",
      columns: [{ heading: "Id" }, { heading: "Title" }, { heading: "Note", width: 30 }],
      rows: [[1, "x".repeat(200), "a"], [2, "short\n" + "y".repeat(20), "b"]],
    }
    const out = sheetXml(sized)
    expect(out).toContain('<col min="1" max="1" width="8" customWidth="1"/>')
    expect(out).toContain('<col min="2" max="2" width="60" customWidth="1"/>')
    expect(out).toContain('<col min="3" max="3" width="30" customWidth="1"/>')
  })

  it("leaves room for the filter button beside a heading", () => {
    const short: Sheet = { name: "Short", columns: [{ heading: "Configuration" }], rows: [["Chrome"]] }
    expect(sheetXml(short)).toContain('<col min="1" max="1" width="17" customWidth="1"/>')
    expect(sheetXml({ ...short, filter: false })).toContain('<col min="1" max="1" width="15" customWidth="1"/>')
  })

  it("refuses a row longer than its headings", () => {
    expect(() => workbook([{ name: "Cases", columns: [{ heading: "Case" }], rows: [[1, 2]] }], { title: "t", created: CREATED })).toThrow(/row 1/)
  })

  it("refuses a workbook of no sheets", () => {
    expect(() => workbook([], { title: "t", created: CREATED })).toThrow(/sheet/)
  })
})

describe("cells", () => {
  it("writes a number as a value", () => {
    expect(sheetXml(one(42.5))).toContain('<c r="A2"><v>42.5</v></c>')
  })

  it("sets a number, a percent, a day and a time at the left in a column aligned left, as text sits", () => {
    const left: Sheet = {
      name: "Summary",
      columns: [{ heading: "Value", align: "left" }],
      rows: [[42], [{ percent: 87 }], [{ day: "2026-12-10" }], [{ time: "2026-12-10T15:30" }], ["Go"], [{ text: "Plan 22", url: "https://example.test/p" }]],
      filter: false,
    }
    const files = parts([left])
    expect([2, 3, 4, 5].map((r) => formatOf(files, `A${r}`).horizontal)).toEqual(["left", "left", "left", "left"])
    expect([2, 3, 4, 5].map((r) => formatOf(files, `A${r}`).numFmt)).toEqual([0, 9, 164, 165])
    expect(formatOf(files, "A6").horizontal).toBeUndefined()
    expect(formatOf(files, "A7").font).toContain('<color rgb="FF0563C1"/>')
  })

  it("leaves a number in a column not aligned to Excel's own alignment, at the right", () => {
    expect(formatOf(parts([one(42)]), "A2").horizontal).toBeUndefined()
  })

  it("leaves out a number that is not finite", () => {
    for (const n of [NaN, Infinity, -Infinity]) expect(sheetXml(one(n))).toContain('<row r="2"></row>')
  })

  it("writes a whole percent as a fraction in the percent style", () => {
    expect(sheetXml(one({ percent: 87 }))).toContain('<c r="A2" s="4"><v>0.87</v></c>')
  })

  it("writes a day as an Excel serial in the date style", () => {
    expect(sheetXml(one({ day: "2026-12-10" }))).toContain('<c r="A2" s="2"><v>46366</v></c>')
    expect(sheetXml(one({ day: "1900-03-01" }))).toContain("<v>61</v>")
  })

  it("writes a wall time as an Excel serial in the time style", () => {
    const xml = sheetXml(one({ time: "2026-12-10T15:30" }))
    expect(xml).toContain('<c r="A2" s="3"><v>')
    expect(Number(/<c r="A2" s="3"><v>([^<]+)<\/v>/.exec(xml)?.[1])).toBeCloseTo(46366 + 930 / 1440, 9)
  })

  it("knows the days Excel holds as dates: a real day from 1900-03-01, where its count is right, to 9999-12-31", () => {
    for (const day of ["1900-03-01", "2026-12-10", "2028-02-29", "9999-12-31"]) expect(isExcelDay(day)).toBe(true)
    for (const day of ["1900-02-28", "1899-12-31", "0001-01-01", "2026-02-30", "2027-02-29", "2026-13-01", "10000-01-01", "2026-12-1", ""]) expect(isExcelDay(day)).toBe(false)
  })

  it("refuses a day or time Excel cannot hold as a date", () => {
    expect(() => sheetXml(one({ day: "1900-02-28" }))).toThrow("Excel cannot hold the day")
    expect(() => sheetXml(one({ time: "0001-01-01T00:00" }))).toThrow("Excel cannot hold the day")
  })

  it("refuses a day or time that is not written in full", () => {
    for (const cell of [{ day: "2026-12" }, { day: "2026-02-30" }, { time: "2026-12-10" }, { time: "2026-12-10T25:00" }]) {
      expect(() => sheetXml(one(cell))).toThrow(/day|time/)
    }
  })

  it("links an https address through the sheet's relationships", () => {
    const files = parts([one({ text: "Bug 5", url: "https://dev.azure.com/org/project/_workitems/edit/5?a=1&b=2" })])
    const xml = entry(files, "xl/worksheets/sheet1.xml")
    expect(xml).toContain('<c r="A2" s="5" t="inlineStr"><is><t xml:space="preserve">Bug 5</t></is></c>')
    expect(xml).toContain('<hyperlinks><hyperlink ref="A2" r:id="rId1"/></hyperlinks>')
    expect(entry(files, "xl/worksheets/_rels/sheet1.xml.rels")).toContain(
      'Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://dev.azure.com/org/project/_workitems/edit/5?a=1&amp;b=2" TargetMode="External"',
    )
    expect(entry(files, "[Content_Types].xml")).not.toContain("sheet1.xml.rels")
  })

  it("writes any other address as plain text with no link", () => {
    const files = parts([one({ text: "Bug 5", url: "javascript:alert(1)" })])
    expect(entry(files, "xl/worksheets/sheet1.xml")).not.toContain("<hyperlink")
    expect(entry(files, "xl/worksheets/sheet1.xml")).toContain('<c r="A2" t="inlineStr"><is><t xml:space="preserve">Bug 5</t></is></c>')
    expect(files.has("xl/worksheets/_rels/sheet1.xml.rels")).toBe(false)
  })

  it("links a number as a number, so an id stays one", () => {
    const files = parts([one({ number: 303, url: "https://dev.azure.com/org/project/_workitems/edit/303" })])
    const xml = entry(files, "xl/worksheets/sheet1.xml")
    expect(xml).toContain('<c r="A2" s="5"><v>303</v></c>')
    expect(xml).toContain('<hyperlinks><hyperlink ref="A2" r:id="rId1"/></hyperlinks>')
    expect(entry(files, "xl/worksheets/_rels/sheet1.xml.rels")).toContain('Target="https://dev.azure.com/org/project/_workitems/edit/303"')
  })

  it("writes a number with any other address as a plain number with no link", () => {
    const files = parts([one({ number: 303, url: "javascript:alert(1)" })])
    expect(entry(files, "xl/worksheets/sheet1.xml")).toContain('<c r="A2"><v>303</v></c>')
    expect(entry(files, "xl/worksheets/sheet1.xml")).not.toContain("<hyperlink")
  })
})

describe("text kept exactly as given", () => {
  const text = (value: string): string => /<c r="A2"[^>]*><is><t xml:space="preserve">([\s\S]*?)<\/t><\/is><\/c>/.exec(sheetXml(one(value)))?.[1] ?? "missing"

  it("stays text when it looks like a formula", () => {
    const xml = sheetXml(one('=HYPERLINK("https://example.com","x")'))
    expect(xml).toContain('t="inlineStr"><is><t xml:space="preserve">=HYPERLINK(&quot;https://example.com&quot;,&quot;x&quot;)</t>')
    expect(xml).not.toMatch(/<f[ >]/)
  })

  it("escapes the characters XML reserves", () => {
    expect(text("a < b & c > d 'e'")).toBe("a &lt; b &amp; c &gt; d 'e'")
  })

  it("keeps spaces at either end", () => {
    expect(text("  two spaces  ")).toBe("  two spaces  ")
  })

  it("makes each run of carriage returns one line break and wraps the cell", () => {
    expect(text("a\r\nb\rc\r\r\nd\ne")).toBe("a\nb\nc\nd\ne")
    expect(sheetXml(one("a\r\nb"))).toContain('<c r="A2" s="6" t="inlineStr">')
  })

  it("drops the characters XML cannot carry and keeps the rest", () => {
    expect(text("a\u0000b\u0007c\u000bd￾e￿\ud800f\tg 𝄞")).toBe("abcdef\tg 𝄞")
  })

  it("guards an underscore that Excel would read as an escaped character", () => {
    expect(text("Case _x0041_ and _x00e9_")).toBe("Case _x005F_x0041_ and _x005F_x00e9_")
    expect(text("snake_case_x12")).toBe("snake_case_x12")
  })

  it("cuts a cell at Excel's limit without splitting a character", () => {
    expect(text("x".repeat(40000)).length).toBe(32767)
    expect(text("x".repeat(32766) + "𝄞")).toBe("x".repeat(32766))
  })
})

describe("sheet names", () => {
  const named = (...names: string[]) => () => workbook(names.map((name) => ({ name, columns: [{ heading: "A" }], rows: [] })), { title: "t", created: CREATED })

  it("accepts the names this page uses", () => {
    expect(named("Summary", "Retest queue", "Linked work items", "Since yesterday", "Sign-offs")).not.toThrow()
  })

  it("refuses an empty name, a long name, a reserved name and a forbidden character", () => {
    for (const name of ["", "x".repeat(32), "History", "'Quoted", "a[b", "a]b", "a:b", "a*b", "a?b", "a/b", "a\\b"]) {
      expect(named(name), name).toThrow(/sheet name/)
    }
  })

  it("refuses two names that differ only in case", () => {
    expect(named("Bugs", "bugs")).toThrow(/sheet name/)
  })
})
