// Tests for the Word document writer: the package's parts, the page, the styles, the cover, text from
// Azure DevOps kept verbatim in its own style, links, and tables with horizontal rules only that size to
// their content, hold together and split when they are taller than a page.
import { describe, expect, it } from "vitest"
import { MEASURE, textWidth, WIDE_MEASURE, wordDocument, type Block, type Cover, type DocCell, type DocTable } from "../src/docx"
import { entry, unzip } from "./unzip"
import { expectWellFormed } from "./xml"

const CREATED = new Date("2026-12-10T15:04:05.678Z")

const COVER: Cover = {
  title: "Test plan report",
  subtitle: "Plan 41",
  fields: [
    ["Plan", { verbatim: "Checkout release" }],
    ["Plan id", 41],
    ["Read", "Thu 12/3/2026 at 8:05 AM CST"],
  ],
}

function files(blocks: Block[], cover: Cover = COVER, title = "Test plan report: Checkout release"): Map<string, Uint8Array> {
  return unzip(wordDocument(cover, blocks, { title, header: "Test plan report for plan 41", created: CREATED }))
}

const body = (blocks: Block[], cover: Cover = COVER) => entry(files(blocks, cover), "word/document.xml")

// The body after the cover: everything from the first paragraph with a page break before it.
const afterCover = (xml: string) => xml.slice(xml.indexOf("<w:pageBreakBefore/>"))

// What follows a first heading, so the block under test is not the one that opens the body on a new page.
const LEAD: Block = { heading: 1, text: "Start" }
const content = (blocks: Block[]) => {
  const xml = body([LEAD, ...blocks])
  return xml.slice(xml.indexOf("</w:p>", xml.indexOf("<w:pageBreakBefore/>")) + 6)
}

const tables = (xml: string) => afterCover(xml).split("<w:tbl>").slice(1).map(t => t.slice(0, t.indexOf("</w:tbl>")))

const rowsOf = (table: string) => table.split("<w:tr>").slice(1).map(r => r.slice(0, r.indexOf("</w:tr>")))

const cellsOf = (row: string) => row.split("<w:tc>").slice(1).map(c => c.slice(0, c.indexOf("</w:tc>")))

const widthsOf = (table: string) => [...table.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map(m => Number(m[1]))

const textOf = (xml: string) => [...xml.matchAll(/<w:t xml:space="preserve">([^<]*)<\/w:t>/g)].map(m => m[1]).join("")

const table = (columns: string[], rows: DocCell[][]): Block => ({ table: { columns, rows } satisfies DocTable })

describe("the package", () => {
  const parts = files([{ heading: 1, text: "Go/no-go" }], COVER, "Plan <A> & B")

  it("holds the parts a document needs", () => {
    expect([...parts.keys()]).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "docProps/core.xml",
      "word/document.xml",
      "word/_rels/document.xml.rels",
      "word/styles.xml",
      "word/settings.xml",
      "word/header1.xml",
      "word/header2.xml",
      "word/footer1.xml",
      "word/footer2.xml",
    ])
  })

  it("writes every part as well-formed XML", () => {
    for (const name of parts.keys()) expectWellFormed(entry(parts, name), name)
  })

  it("declares the content type of every part", () => {
    const types = entry(parts, "[Content_Types].xml")
    const office = "application/vnd.openxmlformats-officedocument.wordprocessingml"
    expect(types).toContain(`<Override PartName="/word/document.xml" ContentType="${office}.document.main+xml"/>`)
    expect(types).toContain(`<Override PartName="/word/styles.xml" ContentType="${office}.styles+xml"/>`)
    expect(types).toContain(`<Override PartName="/word/settings.xml" ContentType="${office}.settings+xml"/>`)
    for (const n of [1, 2]) {
      expect(types).toContain(`<Override PartName="/word/header${n}.xml" ContentType="${office}.header+xml"/>`)
      expect(types).toContain(`<Override PartName="/word/footer${n}.xml" ContentType="${office}.footer+xml"/>`)
    }
  })

  it("names the title and the time it was made, and never who made it", () => {
    const core = entry(parts, "docProps/core.xml")
    expect(core).toContain("<dc:title>Plan &lt;A&gt; &amp; B</dc:title>")
    expect(core).toContain('<dcterms:created xsi:type="dcterms:W3CDTF">2026-12-10T15:04:05Z</dcterms:created>')
    expect(core).not.toMatch(/creator|lastModifiedBy/)
  })

  it("opens in Word's current mode, not compatibility mode", () => {
    expect(entry(parts, "word/settings.xml")).toContain('<w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/>')
  })
})

describe("the page", () => {
  const parts = files([{ heading: 1, text: "Go/no-go" }])
  const doc = entry(parts, "word/document.xml")

  it("is US Letter with 0.6 inch margins and its header and footer 0.35 inch from the edge", () => {
    expect(doc).toContain('<w:pgSz w:w="12240" w:h="15840"/>')
    expect(doc).toContain('<w:pgMar w:top="864" w:right="864" w:bottom="864" w:left="864" w:header="504" w:footer="504" w:gutter="0"/>')
  })

  it("gives the cover a first page of its own with no running header and no page number", () => {
    expect(doc).toContain("<w:titlePg/>")
    const rels = entry(parts, "word/_rels/document.xml.rels")
    const target = (type: string, kind: string) => {
      const id = new RegExp(`<w:${type}Reference w:type="${kind}" r:id="(rId\\d+)"/>`).exec(doc)?.[1]
      return new RegExp(`Id="${id}" Type="[^"]+/${type}" Target="([^"]+)"`).exec(rels)?.[1]
    }
    expect(target("header", "default")).toBe("header1.xml")
    expect(target("header", "first")).toBe("header2.xml")
    expect(target("footer", "default")).toBe("footer1.xml")
    expect(target("footer", "first")).toBe("footer2.xml")
    for (const first of ["word/header2.xml", "word/footer2.xml"]) {
      expect(entry(parts, first)).not.toContain("<w:t")
      expect(entry(parts, first)).not.toContain("PAGE")
    }
  })

  it("puts the report's title in the running header at the right", () => {
    const header = entry(parts, "word/header1.xml")
    expect(header).toContain('<w:pStyle w:val="Header"/><w:jc w:val="right"/>')
    expect(textOf(header)).toBe("Test plan report for plan 41")
  })

  it("puts the page number in the footer at the right, under a rule", () => {
    const footer = entry(parts, "word/footer1.xml")
    expect(footer).toContain('<w:pStyle w:val="Footer"/><w:pBdr><w:top w:val="single" w:sz="12" w:space="4" w:color="404040"/></w:pBdr><w:jc w:val="right"/>')
    expect(footer).toContain('<w:fldSimple w:instr=" PAGE ">')
  })

  it("starts the body on the page after the cover", () => {
    expect(doc.match(/<w:pageBreakBefore\/>/g)).toHaveLength(1)
    expect(afterCover(doc)).toContain("Go/no-go")
    expect(doc.indexOf("Document control")).toBeLessThan(doc.indexOf("<w:pageBreakBefore/>"))
  })

  it("starts the body on a new page when it opens with a table", () => {
    const doc = body([table(["Id"], [[1]])])
    expect(doc.match(/<w:pageBreakBefore\/>/g)).toHaveLength(1)
    expect(tables(doc)).toHaveLength(1)
  })
})

describe("the styles", () => {
  const styles = entry(files([]), "word/styles.xml")
  const style = (id: string) => {
    const at = styles.indexOf(`w:styleId="${id}"`)
    expect(at, id).toBeGreaterThan(-1)
    return styles.slice(at, styles.indexOf("</w:style>", at))
  }

  it("sets body text in Arial at 10 point", () => {
    expect(styles).toContain('<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:sz w:val="20"/><w:szCs w:val="20"/>')
  })

  it("sets table text at 9 point", () => {
    expect(style("TableText")).toContain('<w:sz w:val="18"/>')
  })

  it("defines the Verbatim style as the authoring standard does", () => {
    const v = style("Verbatim")
    expect(v).toContain('<w:name w:val="Verbatim"/>')
    expect(v).toContain('<w:basedOn w:val="Normal"/>')
    expect(v).toContain('<w:next w:val="Verbatim"/>')
    expect(v).toContain('<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>')
    expect(v).toContain('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="Consolas" w:cs="Consolas"/><w:sz w:val="16"/><w:szCs w:val="16"/>')
  })

  it("sets text from Azure DevOps in a table at 9 point Consolas, as large as the table text beside it", () => {
    const v = style("TableVerbatim")
    expect(v).toContain('<w:name w:val="Table Verbatim"/>')
    expect(v).toContain('<w:basedOn w:val="Normal"/>')
    expect(v).toContain('<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>')
    expect(v).toContain('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="Consolas" w:cs="Consolas"/><w:sz w:val="18"/><w:szCs w:val="18"/>')
  })

  it("names the headings as Word's own, at outline levels 1 to 3, kept with the text after them", () => {
    for (const level of [1, 2, 3]) {
      const h = style(`Heading${level}`)
      expect(h).toContain(`<w:name w:val="heading ${level}"/>`)
      expect(h).toContain(`<w:outlineLvl w:val="${level - 1}"/>`)
      expect(h).toContain("<w:keepNext/><w:keepLines/>")
    }
  })

  it("uses no color but neutral grays and the link blue", () => {
    const colors = new Set([...styles.matchAll(/w:color w:val="([0-9A-F]{6})"/g)].map(m => m[1]))
    for (const c of colors) expect(["595959", "0563C1"]).toContain(c)
  })
})

describe("the cover", () => {
  const doc = body([{ heading: 1, text: "Go/no-go" }])
  const cover = doc.slice(0, doc.indexOf("<w:pageBreakBefore/>"))

  it("holds the title, the subtitle and a rule, then the document control block", () => {
    expect(cover).toContain('<w:pStyle w:val="Title"/>')
    expect(cover).toContain('<w:pStyle w:val="Subtitle"/>')
    expect(cover).toMatch(/<w:pBdr><w:bottom w:val="single" w:sz="24" w:space="1" w:color="404040"\/><\/w:pBdr>/)
    expect(textOf(cover)).toBe("Test plan reportPlan 41Document controlPlanCheckout releasePlan id41ReadThu 12/3/2026 at 8:05 AM CST")
  })

  it("lays the control block out with bold labels at 2400 and values at 4600 twips", () => {
    const [block] = cover.split("<w:tbl>").slice(1)
    expect(widthsOf(block)).toEqual([2400, 4600])
    for (const row of rowsOf(block)) {
      const [label, value] = cellsOf(row)
      expect(label).toContain("<w:b/>")
      expect(value).not.toContain("<w:b/>")
    }
  })

  it("puts a value from Azure DevOps in the Table Verbatim style", () => {
    const [block] = cover.split("<w:tbl>").slice(1)
    expect(cellsOf(rowsOf(block)[0])[1]).toContain('<w:pStyle w:val="TableVerbatim"/>')
    expect(cellsOf(rowsOf(block)[2])[1]).toContain('<w:pStyle w:val="TableText"/>')
  })
})

describe("headings and paragraphs", () => {
  it("keeps each heading with the text after it by direct formatting", () => {
    const doc = content([{ heading: 2, text: "Bugs that hold the go-live" }])
    expect(doc).toContain('<w:pStyle w:val="Heading2"/><w:keepNext/><w:keepLines/>')
  })

  it("keeps the text that leads into a table on the table's page, and no other text", () => {
    const lead = (xml: string) => xml.slice(0, xml.indexOf("<w:tbl>")).split("<w:p>").slice(1)
    const suite = lead(content([{ heading: 3, text: "Suite 12" }, { verbatim: "Checkout\nand payments" }, table(["Id"], [[1]])]))
    expect(suite).toHaveLength(3)
    for (const p of suite) expect(p).toContain("<w:keepNext/>")
    const said = lead(content([{ paragraph: "Two bugs hold the go-live." }, table(["Id"], [[2]])]))
    expect(said).toHaveLength(1)
    expect(said[0]).toContain("<w:keepNext/>")
    expect(content([{ paragraph: "One." }, { verbatim: "two\nthree" }, { paragraph: "Four." }])).not.toContain("<w:keepNext/>")
  })

  it("leaves space above the text after a table, so it never sits on the table's closing rule", () => {
    const below = (blocks: Block[]) => {
      const xml = content(blocks)
      return xml.slice(xml.lastIndexOf("</w:tbl>") + "</w:tbl>".length).split("<w:p>").slice(1)
    }
    const SPACE = '<w:spacing w:before="240"/>'
    const said = below([table(["Id"], [[1]]), { paragraph: "Each exit criterion." }, { paragraph: "And more." }])
    expect(said[0]).toMatch(/^<w:pPr><w:spacing w:before="240"\/><\/w:pPr>/)
    expect(said[1]).not.toContain(SPACE)
    const quoted = below([table(["Id"], [[1]]), { verbatim: "Resolved\nActive" }])
    expect(quoted[0]).toMatch(/^<w:pPr><w:pStyle w:val="Verbatim"\/><w:spacing w:before="240"\/><\/w:pPr>/)
    expect(quoted[1]).not.toContain(SPACE)
    expect(below([table(["Id"], [[1]]), { heading: 2, text: "Blocked cases" }])[0]).not.toContain(SPACE)
    expect(content([{ paragraph: "One." }, { verbatim: "two" }, { paragraph: "Three." }])).not.toContain(SPACE)
  })

  it("writes a paragraph's parts with bold and links", () => {
    const doc = content([{ paragraph: ["Verdict: ", { text: "No go", bold: true }, ". See ", { text: "the plan", url: "https://example.test/plan" }, "."] }])
    expect(textOf(doc)).toBe("Verdict: No go. See the plan.")
    expect(doc).toContain('<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">No go</w:t></w:r>')
    expect(doc).toMatch(/<w:hyperlink r:id="rId\d+" w:history="1"><w:r><w:rPr><w:rStyle w:val="Hyperlink"\/><\/w:rPr><w:t xml:space="preserve">the plan<\/w:t><\/w:r><\/w:hyperlink>/)
  })
})

describe("text from Azure DevOps", () => {
  it("sits in its own paragraph in the Verbatim style, exactly as given", () => {
    const doc = content([{ verbatim: "  Pay <by> card & \"save\" it  " }])
    expect(doc).toContain('<w:p><w:pPr><w:pStyle w:val="Verbatim"/></w:pPr><w:r><w:t xml:space="preserve">  Pay &lt;by&gt; card &amp; &quot;save&quot; it  </w:t></w:r></w:p>')
  })

  it("makes each line a Verbatim paragraph of its own, with each run of carriage returns one line break", () => {
    const doc = content([{ verbatim: "first\r\r\nsecond\n\nfourth" }])
    const lines = [...doc.matchAll(/<w:p><w:pPr><w:pStyle w:val="Verbatim"\/><\/w:pPr>(.*?)<\/w:p>/g)].map(m => textOf(m[1]))
    expect(lines).toEqual(["first", "second", "", "fourth"])
  })

  it("keeps a tab as a tab and drops only what XML cannot carry", () => {
    const doc = content([{ verbatim: "a\tb\u0001c\ud800d" }])
    expect(doc).toContain('<w:r><w:t xml:space="preserve">a</w:t><w:tab/><w:t xml:space="preserve">bcd</w:t></w:r>')
  })

  it("keeps text that looks like a field or a formula as text", () => {
    const doc = content([{ verbatim: '=HYPERLINK("https://example.test") { PAGE }' }])
    expect(doc).not.toMatch(/fldSimple|instrText/)
    expect(textOf(doc)).toBe("=HYPERLINK(&quot;https://example.test&quot;) { PAGE }")
  })

  it("links to its work item, with the link in the package's relationships", () => {
    const parts = files([LEAD, { verbatim: "Pay by card", url: "https://example.test/org/Store/_workitems/edit/103?a=1&b=2" }])
    const doc = afterCover(entry(parts, "word/document.xml"))
    const id = /<w:hyperlink r:id="(rId\d+)" w:history="1">/.exec(doc)?.[1]
    expect(doc).toContain('<w:pStyle w:val="Verbatim"/></w:pPr><w:hyperlink')
    expect(entry(parts, "word/_rels/document.xml.rels")).toContain(
      `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.test/org/Store/_workitems/edit/103?a=1&amp;b=2" TargetMode="External"/>`,
    )
  })

  it("never links to an address that is not https", () => {
    const parts = files([{ verbatim: "Pay by card", url: "javascript:alert(1)" }, { paragraph: [{ text: "x", url: "http://example.test" }] }])
    expect(entry(parts, "word/document.xml")).not.toContain("<w:hyperlink")
    expect(entry(parts, "word/_rels/document.xml.rels")).not.toContain("hyperlink")
  })
})

describe("a table", () => {
  const doc = body([table(["Case id", "Case", "Passed"], [[103, { verbatim: "Pay by card" }, 2], [109, { verbatim: "Refund" }, 0], [110, null, { percent: 46 }]])])
  const [t] = tables(doc)
  const rows = rowsOf(t)

  it("repeats its header row on each page and keeps every row whole", () => {
    expect(rows[0]).toContain("<w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>")
    for (const row of rows.slice(1)) expect(row).toContain("<w:trPr><w:cantSplit/></w:trPr>")
  })

  it("holds together: every paragraph but those of the last row keeps with the next", () => {
    for (const row of rows.slice(0, -1)) {
      for (const p of row.split("<w:p>").slice(1)) expect(p).toContain("<w:keepNext/>")
    }
    expect(rows[rows.length - 1]).not.toContain("<w:keepNext/>")
  })

  it("has horizontal rules only: a rule under the header, hairlines between rows and a rule under the last", () => {
    expect(t).not.toMatch(/<w:(left|right|start|end|insideV) w:val="single"/)
    expect(cellsOf(rows[0])[0]).toContain('<w:bottom w:val="single" w:sz="12" w:space="0" w:color="404040"/>')
    expect(cellsOf(rows[1])[0]).toContain('<w:bottom w:val="single" w:sz="2" w:space="0" w:color="D9D9D9"/>')
    expect(cellsOf(rows[3])[0]).toContain('<w:bottom w:val="single" w:sz="4" w:space="0" w:color="7F7F7F"/>')
    expect(t).not.toContain("<w:shd")
  })

  it("sets its header in bold and its text in the table style, with text from Azure DevOps in the Table Verbatim style", () => {
    expect(cellsOf(rows[0])[1]).toContain("<w:b/>")
    expect(cellsOf(rows[1])[0]).toContain('<w:pStyle w:val="TableText"/>')
    expect(cellsOf(rows[1])[1]).toContain('<w:pStyle w:val="TableVerbatim"/>')
  })

  it("aligns a column of numbers to the right, its heading too, and text to the left", () => {
    for (const row of rows) {
      const [id, title, passed] = cellsOf(row)
      expect(id).toContain('<w:jc w:val="right"/>')
      expect(title).not.toContain("<w:jc")
      expect(passed).toContain('<w:jc w:val="right"/>')
    }
    expect(textOf(cellsOf(rows[3])[2])).toBe("46%")
  })

  it("keeps an empty cell as an empty paragraph", () => {
    expect(cellsOf(rows[3])[1]).toMatch(/<w:p><w:pPr><w:pStyle w:val="TableText"\/><w:keepNext\/>|<w:p><w:pPr><w:pStyle w:val="TableText"\/><\/w:pPr><\/w:p>/)
  })

  it("is as narrow as its content, never stretched to the measure", () => {
    const widths = widthsOf(t)
    expect(widths.reduce((a, b) => a + b, 0)).toBeLessThan(3600)
    expect(t).toContain(`<w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/>`)
    expect(t).toContain('<w:tblLayout w:type="fixed"/>')
    const cellWidths = cellsOf(rows[1]).map(c => Number(/<w:tcW w:w="(\d+)"/.exec(c)?.[1]))
    expect(cellWidths).toEqual(widths)
  })

  it("sizes each column to its longest line in the face it renders in, with room for a character and the gutter", () => {
    // "Case id" in Arial Bold at 9 point is the longest line of the first column, then one character, the left pad and a 120 twip gutter.
    expect(widthsOf(t)[0]).toBe(Math.ceil(textWidth("Case id", "bold", 18)) + 100 + 80 + 120)
    expect(widthsOf(t)[1]).toBe(Math.ceil(textWidth("Pay by card", "consolas", 18)) + 100 + 80 + 120)
  })

  it("uses a wider gutter for four or more columns", () => {
    const [t4] = tables(body([table(["A", "B", "C", "D"], [["x", "x", "x", "x"]])]))
    expect(widthsOf(t4)[0]).toBe(Math.ceil(textWidth("A", "bold", 18)) + 100 + 80 + 220)
  })
})

describe("measuring text", () => {
  it("uses Arial's widths, which match Helvetica's", () => {
    expect(textWidth("Passed", "regular", 18)).toBeCloseTo(600.3, 5)
    expect(textWidth("Passed", "bold", 18)).toBeCloseTo((667 + 556 + 556 + 556 + 556 + 611) * 0.18, 5)
    expect(textWidth("iiii", "regular", 20)).toBeCloseTo(4 * 222 * 0.2, 5)
  })

  it("gives Consolas the same width for every character", () => {
    expect(textWidth("iiii", "consolas", 16)).toBe(textWidth("WWWW", "consolas", 16))
    expect(textWidth("é字", "consolas", 16)).toBe(textWidth("ab", "consolas", 16))
  })

  it("allows generously for a character it has no width for", () => {
    expect(textWidth("é", "regular", 18)).toBeGreaterThanOrEqual(textWidth("e", "regular", 18))
    expect(textWidth("字", "regular", 18)).toBe(1000 * 0.18)
  })

  it("measures a no-break space as a space", () => {
    for (const face of ["regular", "bold", "consolas"] as const) {
      expect(textWidth("Thu 12/3 CST", face, 18)).toBe(textWidth("Thu 12/3 CST", face, 18))
    }
  })
})

// What a column of four or more takes beyond its text: a character, the left pad and the gutter.
const ROOM = 100 + 80 + 220
const one = (heading: string) => Math.ceil(textWidth(heading, "bold", 18)) + ROOM
const code = (text: string) => Math.ceil(textWidth(text, "consolas", 18)) + ROOM
const words = (n: number) => Array(n).fill("word").join(" ")

describe("a table wider than the page", () => {
  const long = "Pay by card with a saved card when the shopper has two cards and the first one has expired last month"
  const [t] = tables(body([table(["Case id", "Case", "Passed", "Failed"], [[103, { verbatim: long }, 2, 1], [104, { verbatim: "Short" }, 0, 0]])]))

  it("fills the measure exactly, wrapping the text before any heading goes onto two lines, and never wraps a number", () => {
    const widths = widthsOf(t)
    expect(widths.reduce((a, b) => a + b, 0)).toBe(MEASURE)
    expect(widths.slice(0, 1).concat(widths.slice(2))).toEqual([one("Case id"), one("Passed"), one("Failed")])
    expect(widths[1]).toBeLessThan(code(long))
    expect(widths[1]).toBe(MEASURE - one("Case id") - one("Passed") - one("Failed"))
  })
})

describe("a table whose long text gives way", () => {
  const title = "Card payment declined for a valid card when the shopper pays with a saved card from the account page"
  const owner = "Sandbox Owner"
  const date = "Thu 12/3 CST"
  const [t] = tables(body([table(["Id", "Bug", "Assigned to", "Target date"], [[201, { verbatim: title }, { verbatim: owner }, date]])]))

  it("shrinks the widest text column first, so a short cell keeps its line while a longer one can wrap", () => {
    const widths = widthsOf(t)
    expect(widths.reduce((a, b) => a + b, 0)).toBe(MEASURE)
    expect(widths[2]).toBe(code(owner))
    expect(widths[3]).toBe(Math.ceil(textWidth(date, "regular", 18)) + ROOM)
    expect(widths[1]).toBeLessThan(code(title))
  })
})

describe("a table too wide with each line of text on two lines", () => {
  const id = Math.ceil(textWidth("201", "regular", 18)) + ROOM
  // Each heading on two lines, cut where the longer part is shortest.
  const two = { na: one("applicable"), cases: one("Cases failed") }
  // Twenty-four words on two lines take twelve words a line.
  const title = words(24)
  const halfTitle = code(words(12))
  const [t] = tables(body([table(["Id", "Bug", "Not applicable", "Cases failed or blocked"], [[201, { verbatim: title }, 0, 2]])]))

  it("is too wide with every heading on one line, and has room to spare with each on two", () => {
    expect(id + halfTitle + one("Not applicable") + one("Cases failed or blocked")).toBeGreaterThan(MEASURE)
    const spare = MEASURE - (id + halfTitle + two.na + two.cases)
    expect(spare).toBeGreaterThanOrEqual(one("Not applicable") - two.na)
    expect(spare).toBeLessThan(one("Not applicable") - two.na + one("Cases failed or blocked") - two.cases)
  })

  it("keeps the text on two lines and puts back on one line the headings the room allows, the cheapest first", () => {
    const widths = widthsOf(t)
    expect(widths.reduce((a, b) => a + b, 0)).toBe(MEASURE)
    expect(widths[0]).toBe(id)
    expect(widths[1]).toBeGreaterThanOrEqual(halfTitle)
    expect(widths[2]).toBe(one("Not applicable"))
    expect(widths[3]).toBe(two.cases)
  })
})

describe("a table too wide even with every heading on two lines", () => {
  const id = Math.ceil(textWidth("201", "regular", 18)) + ROOM
  const two = { na: one("applicable"), cases: one("Cases failed") }
  // Sixty words on two lines would take wider than the landscape measure.
  const title = words(60)
  const xml = body([LEAD, table(["Id", "Bug", "Not applicable", "Cases failed or blocked"], [[201, { verbatim: title }, 0, 2]])])
  // The document's last table, since with a Heading 1 first the body opens with no page break to find it by.
  const t = xml.slice(xml.lastIndexOf("<w:tbl>"))

  it("turns landscape, keeps each heading on two lines and lets the text wrap further, down to its longest word", () => {
    expect(xml).toContain('w:orient="landscape"')
    expect(id + code(words(30)) + two.na + two.cases).toBeGreaterThan(WIDE_MEASURE)
    const widths = widthsOf(t)
    expect(widths.reduce((a, b) => a + b, 0)).toBe(WIDE_MEASURE)
    expect([widths[0], widths[2], widths[3]]).toEqual([id, two.na, two.cases])
    expect(widths[1]).toBe(WIDE_MEASURE - id - two.na - two.cases)
  })
})

describe("banding", () => {
  const row = (i: number): DocCell[] => [i, { verbatim: `Case ${i}` }, 1, 0]

  it("bands a table of four or more columns past eight rows, padding every cell alike, with no hairlines", () => {
    const [t] = tables(body([table(["Case id", "Case", "Passed", "Failed"], Array.from({ length: 9 }, (_, i) => row(i)))]))
    const rows = rowsOf(t)
    expect(t).toContain('<w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="220" w:type="dxa"/></w:tblCellMar>')
    rows.slice(1).forEach((r, i) => {
      if (i % 2 === 1) expect(r).toContain('<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/>')
      else expect(r).not.toContain("<w:shd")
    })
    expect(t).not.toContain('w:sz="2"')
    expect(cellsOf(rows[rows.length - 1])[0]).toContain('<w:bottom w:val="single" w:sz="4" w:space="0" w:color="7F7F7F"/>')
  })

  it("bands a table of four or more columns as soon as a cell wraps", () => {
    const [t] = tables(body([table(["Case id", "Case", "Passed", "Failed"], [[1, "first line\nsecond line", 1, 0], [2, "one line", 1, 0]])]))
    expect(rowsOf(t)[2]).toContain("<w:shd")
  })

  it("never bands a table of three columns, which keeps its hairlines and no left pad", () => {
    const [t] = tables(body([table(["Case id", "Case", "Passed"], Array.from({ length: 12 }, (_, i) => row(i).slice(0, 3)))]))
    expect(t).not.toContain("<w:shd")
    expect(t).toContain('w:sz="2"')
    expect(t).toContain('<w:left w:w="0" w:type="dxa"/>')
  })
})

describe("a table taller than a page", () => {
  const rows = Array.from({ length: 200 }, (_, i): DocCell[] => [i + 1, { verbatim: `Case ${i + 1}` }, 1])
  const doc = body([table(["Case id", "Case", "Passed"], rows)])
  const parts = tables(doc)

  it("splits into sub-tables, each with its own header row, holding every row in order", () => {
    expect(parts.length).toBeGreaterThan(5)
    const ids: number[] = []
    for (const part of parts) {
      const [header, ...rest] = rowsOf(part)
      expect(textOf(header)).toBe("Case idCasePassed")
      expect(header).toContain("<w:tblHeader/>")
      for (const r of rest) ids.push(Number(textOf(cellsOf(r)[0])))
    }
    expect(ids).toEqual(rows.map(r => r[0]))
  })

  it("keeps each sub-table short enough to fit a page", () => {
    for (const part of parts) expect(rowsOf(part).length).toBeLessThanOrEqual(36)
    expect(rowsOf(parts[0]).length).toBeGreaterThan(25)
  })

  it("spreads the rows evenly, so the last sub-table is never a stub", () => {
    const sizes = parts.map(part => rowsOf(part).length - 1)
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1)
  })

  it("says before each later sub-table that the table goes on, and keeps that line with it", () => {
    const between = afterCover(doc).split("</w:tbl>").slice(1, -1).map(p => p.slice(0, p.indexOf("<w:tbl>")))
    expect(between).toHaveLength(parts.length - 1)
    for (const gap of between) {
      expect(textOf(gap)).toBe("The table above goes on here.")
      expect(gap).toContain("<w:keepNext/>")
    }
  })

  it("puts fewer rows in a sub-table when its rows wrap", () => {
    const tall = Array.from({ length: 60 }, (_, i): DocCell[] => [i + 1, { verbatim: "one\ntwo\nthree\nfour" }, 1])
    const tallParts = tables(body([table(["Case id", "Case", "Passed"], tall)]))
    expect(Math.max(...tallParts.map(p => rowsOf(p).length))).toBeLessThan(rowsOf(parts[0]).length / 2)
  })
})

describe("a part too wide to read upright", () => {
  const UPRIGHT = '<w:pgSz w:w="12240" w:h="15840"/>'
  const SIDEWAYS = '<w:pgSz w:w="15840" w:h="12240" w:orient="landscape"/>'
  const TINY = '<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr>'
  const title = "Card payment declined for a valid card"
  // Upright, ten columns leave the title a column so narrow that it wraps onto five lines.
  const BUGS = table(
    ["Id", "Bug", "Severity", "State", "Assigned to", "Target date", "Go-live", "Cases failed or blocked", "Case ids", "Parent id"],
    [[201, { verbatim: title }, 2, { verbatim: "Resolved" }, { verbatim: "Developer A" }, "Tue 12/8 UTC", "Holds", 2, "103, 109", 303]],
  )
  const sectionsOf = (xml: string) => [...xml.matchAll(/<w:sectPr>(.*?)<\/w:sectPr>/g)].map(m => m[1])
  const turns = (xml: string) => sectionsOf(xml).map(s => (s.includes(SIDEWAYS) ? "landscape" : s.includes(UPRIGHT) ? "upright" : "neither"))
  const at = (xml: string, text: string) => xml.indexOf(`<w:t xml:space="preserve">${text}</w:t>`)
  const doc = body([
    { heading: 1, text: "Go/no-go" },
    { paragraph: "Upright." },
    { heading: 1, text: "Bugs" },
    { paragraph: "Wide." },
    BUGS,
    { heading: 2, text: "Under test" },
    { paragraph: "Still wide." },
    { heading: 1, text: "Sign-off" },
    { paragraph: "Upright again." },
  ])
  const sections = sectionsOf(doc)

  it("turns the page landscape from the Heading 1 over the table to the next Heading 1, and back", () => {
    expect(turns(doc)).toEqual(["upright", "landscape", "upright"])
    const ends = [...doc.matchAll(/<w:sectPr>/g)].map(m => m.index ?? -1)
    expect(ends[0]).toBeGreaterThan(at(doc, "Upright."))
    expect(ends[0]).toBeLessThan(at(doc, "Bugs"))
    expect(ends[1]).toBeGreaterThan(at(doc, "Still wide."))
    expect(ends[1]).toBeLessThan(at(doc, "Sign-off"))
  })

  it("ends each section but the last in a paragraph too small to push a page of its own", () => {
    const carriers = doc.split("<w:p>").slice(1).map(p => p.slice(0, p.indexOf("</w:p>"))).filter(p => p.includes("<w:sectPr>"))
    expect(carriers).toHaveLength(2)
    for (const c of carriers) {
      expect(c.startsWith(`<w:pPr>${TINY}<w:sectPr>`)).toBe(true)
      expect(c.endsWith("</w:sectPr></w:pPr>")).toBe(true)
    }
    expect(doc.endsWith("</w:sectPr></w:body></w:document>")).toBe(true)
  })

  it("keeps the running header, the page number and the margins on every page after the cover", () => {
    expect(sections[0]).toContain("<w:titlePg/>")
    for (const s of sections.slice(1)) {
      expect(s).toContain('<w:headerReference w:type="default" r:id="rId3"/>')
      expect(s).toContain('<w:footerReference w:type="default" r:id="rId5"/>')
      expect(s).not.toContain('w:type="first"')
      expect(s).not.toContain("titlePg")
      expect(s).toContain('<w:pgMar w:top="864" w:right="864" w:bottom="864" w:left="864" w:header="504" w:footer="504" w:gutter="0"/>')
    }
  })

  it("starts each turn on a new page through the section break alone", () => {
    expect(doc.match(/<w:pageBreakBefore\/>/g)).toHaveLength(1)
  })

  it("sizes the table to the landscape measure, the title on two lines at most and each short cell on one", () => {
    const widths = widthsOf(tables(doc)[0])
    const total = widths.reduce((a, b) => a + b, 0)
    expect(total).toBeGreaterThan(MEASURE)
    expect(total).toBeLessThanOrEqual(WIDE_MEASURE)
    expect(widths[1]).toBeGreaterThanOrEqual(code("Card payment declined"))
    expect(widths[1]).toBeLessThan(code(title))
    expect(widths[4]).toBeGreaterThanOrEqual(code("Developer A"))
    expect(widths[5]).toBeGreaterThanOrEqual(Math.ceil(textWidth("Tue 12/8 UTC", "regular", 18)) + ROOM)
  })

  it("puts a landscape first part straight after the cover", () => {
    const first = body([{ heading: 1, text: "Bugs" }, BUGS])
    expect(turns(first)).toEqual(["upright", "landscape"])
    expect(sectionsOf(first)[0]).toContain("<w:titlePg/>")
    expect(first.indexOf("<w:sectPr>")).toBeLessThan(at(first, "Bugs"))
    expect(first).not.toContain("<w:pageBreakBefore/>")
  })

  it("keeps the page upright when each line of a table wraps onto two lines at most", () => {
    const long = "Pay by card with a saved card when the shopper has two cards and the first one has expired last month"
    const upright = body([LEAD, table(["Case id", "Case", "Passed", "Failed"], [[103, { verbatim: long }, 2, 1]])])
    expect(turns(upright)).toEqual(["upright"])
    expect(upright).not.toContain("landscape")
  })

  it("splits a long table on a landscape page into shorter sub-tables", () => {
    const rows = Array.from({ length: 200 }, (_, i): DocCell[] => [i + 1, { verbatim: `Case ${i + 1}` }, 1])
    const xml = body([LEAD, { heading: 1, text: "Bugs" }, BUGS, table(["Case id", "Case", "Passed"], rows)])
    const parts = tables(xml).filter(t => textOf(rowsOf(t)[0]) === "Case idCasePassed")
    for (const part of parts) expect(rowsOf(part).length).toBeLessThanOrEqual(25)
    expect(rowsOf(parts[0]).length).toBeGreaterThan(18)
  })
})

describe("what the writer refuses", () => {
  it("refuses a row with more cells than headings", () => {
    expect(() => body([table(["Id"], [[1, 2]])])).toThrow("A table row has more cells than headings.")
  })

  it("refuses a table with no columns", () => {
    expect(() => body([table([], [])])).toThrow("A table needs at least one column.")
  })
})
