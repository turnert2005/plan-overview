// Writes a Word document with no library: a cover with a document control block, then headings, paragraphs,
// text from Azure DevOps kept verbatim in a style of its own, and tables with horizontal rules only.
// A table sizes its columns to their content, holds together on one page, and splits into sub-tables,
// each with its own header row, when it is taller than a page. A part whose table is too wide to read
// upright turns landscape.
// The colors are neutral grays and the link blue, so a team can rebuild the report in its own brand.
// Pure: no SDK, no DOM, no clock.
import { HEAD, PACKAGE_REL, REL, coreXml, escapeXml, xmlText } from "./ooxml"
import { utf8, zip, type ZipEntry } from "./zip"

// Text from Azure DevOps, written exactly as given, each line a paragraph in the Verbatim style.
export interface Verbatim {
  verbatim: string
  url?: string
}

// A piece of a paragraph in the report's own words.
export type Inline = string | { text: string; url?: string; bold?: boolean }

// A table cell: empty, a number, a whole percent, text in the report's own words, a link, or verbatim text.
export type DocCell = null | number | string | { percent: number } | { text: string; url: string } | Verbatim

export interface DocTable {
  columns: string[]
  rows: DocCell[][]
}

export type Block = { heading: 1 | 2 | 3; text: string } | { paragraph: string | Inline[] } | Verbatim | { table: DocTable }

// The cover: a title and subtitle in the report's own words, then the document control block of labels and values.
export interface Cover {
  title: string
  subtitle: string
  fields: [string, DocCell][]
}

export interface DocumentProps {
  title: string
  header: string
  created: Date
}

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
const OFFICE = "application/vnd.openxmlformats-officedocument.wordprocessingml"

// US Letter with 0.6 inch margins, and the header and footer 0.35 inch from the edge, in twips.
const PAGE = { width: 12240, height: 15840, margin: 864, edge: 504 }
export const MEASURE = PAGE.width - 2 * PAGE.margin
// The measure of a page turned landscape, for a part with a table too wide to read upright.
export const WIDE_MEASURE = PAGE.height - 2 * PAGE.margin

// A column's room past its longest line: one character, the left pad, and a gutter that grows with the columns.
const CHAR = 100
const PAD = 80
const gutterFor = (columns: number) => (columns >= 4 ? 220 : 120)
// The pad above and below each cell's text.
const CELL_PAD = 70
// One line of table text in Arial at 9 point, and of verbatim table text in Consolas at 9 point.
const LINE = { text: 207, verbatim: 211 }
// The most a sub-table's rows may take: the page's height inside its margins, less room for a heading or note above.
const budgetOf = (wide: boolean) => (wide ? PAGE.width : PAGE.height) - 2 * PAGE.margin - 2112
// A table of this many columns or more bands its rows once it has more than BAND_ROWS rows or a cell wraps.
const BAND_COLUMNS = 4
const BAND_ROWS = 8
const BAND = '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/>'

const border = (side: "top" | "bottom", size: number, color: string) =>
  `<w:${side} w:val="single" w:sz="${size}" w:space="0" w:color="${color}"/>`
const RULE = {
  header: border("bottom", 12, "404040"),
  hairline: border("bottom", 2, "D9D9D9"),
  last: border("bottom", 4, "7F7F7F"),
}

// The relationships before the links: styles, settings, then the headers and footers.
const FIXED_RELS = 6

class Links {
  private readonly ids = new Map<string, string>()
  readonly all: [string, string][] = []

  // The relationship of a link the document may carry: only an https address.
  id(url: string | undefined): string | null {
    if (url === undefined) return null
    const target = xmlText(url)
    if (!/^https:\/\//i.test(target)) return null
    let id = this.ids.get(target)
    if (id === undefined) {
      id = `rId${FIXED_RELS + 1 + this.all.length}`
      this.ids.set(target, id)
      this.all.push([id, target])
    }
    return id
  }
}

export function wordDocument(cover: Cover, blocks: readonly Block[], props: DocumentProps): Uint8Array<ArrayBuffer> {
  const links = new Links()
  const document =
    `<w:document xmlns:w="${W}" xmlns:r="${REL}"><w:body>` +
    coverXml(cover, links) +
    bodyXml(blocks, links) +
    `</w:body></w:document>`
  const entries: ZipEntry[] = []
  const add = (name: string, xml: string) => entries.push({ name, data: utf8(HEAD + xml) })
  const override = (part: string, type: string) => `<Override PartName="${part}" ContentType="${type}"/>`
  add(
    "[Content_Types].xml",
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      override("/word/document.xml", `${OFFICE}.document.main+xml`) +
      override("/word/styles.xml", `${OFFICE}.styles+xml`) +
      override("/word/settings.xml", `${OFFICE}.settings+xml`) +
      [1, 2].map((n) => override(`/word/header${n}.xml`, `${OFFICE}.header+xml`)).join("") +
      [1, 2].map((n) => override(`/word/footer${n}.xml`, `${OFFICE}.footer+xml`)).join("") +
      override("/docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml") +
      `</Types>`,
  )
  add(
    "_rels/.rels",
    `<Relationships xmlns="${PACKAGE_REL}">` +
      `<Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/>` +
      `<Relationship Id="rId2" Type="${PACKAGE_REL}/metadata/core-properties" Target="docProps/core.xml"/>` +
      `</Relationships>`,
  )
  add("docProps/core.xml", coreXml(props.title, props.created))
  add("word/document.xml", document)
  const rel = (id: string, type: string, target: string) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`
  add(
    "word/_rels/document.xml.rels",
    `<Relationships xmlns="${PACKAGE_REL}">` +
      rel("rId1", "styles", "styles.xml") +
      rel("rId2", "settings", "settings.xml") +
      rel("rId3", "header", "header1.xml") +
      rel("rId4", "header", "header2.xml") +
      rel("rId5", "footer", "footer1.xml") +
      rel("rId6", "footer", "footer2.xml") +
      links.all.map(([id, url]) => `<Relationship Id="${id}" Type="${REL}/hyperlink" Target="${escapeXml(url)}" TargetMode="External"/>`).join("") +
      `</Relationships>`,
  )
  add("word/styles.xml", STYLES)
  add(
    "word/settings.xml",
    `<w:settings xmlns:w="${W}"><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/>` +
      `<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat>` +
      `</w:settings>`,
  )
  // The running header and footer; the cover's first page has empty ones.
  add("word/header1.xml", `<w:hdr xmlns:w="${W}" xmlns:r="${REL}"><w:p>${pPr({ style: "Header", right: true })}${run(xmlText(props.header))}</w:p></w:hdr>`)
  add("word/header2.xml", `<w:hdr xmlns:w="${W}" xmlns:r="${REL}"><w:p>${pPr({ style: "Header" })}</w:p></w:hdr>`)
  add(
    "word/footer1.xml",
    `<w:ftr xmlns:w="${W}" xmlns:r="${REL}"><w:p>` +
      pPr({ style: "Footer", border: '<w:top w:val="single" w:sz="12" w:space="4" w:color="404040"/>', right: true }) +
      `<w:fldSimple w:instr=" PAGE "><w:r><w:rPr><w:noProof/></w:rPr><w:t>2</w:t></w:r></w:fldSimple>` +
      `</w:p></w:ftr>`,
  )
  add("word/footer2.xml", `<w:ftr xmlns:w="${W}" xmlns:r="${REL}"><w:p>${pPr({ style: "Footer" })}</w:p></w:ftr>`)
  return zip(entries)
}

interface ParagraphProps {
  style?: string
  keepNext?: boolean
  keepLines?: boolean
  pageBreak?: boolean
  border?: string
  spacing?: string
  right?: boolean
}

// A paragraph's properties, in the order Word requires.
function pPr(p: ParagraphProps): string {
  const inner =
    (p.style ? `<w:pStyle w:val="${p.style}"/>` : "") +
    (p.keepNext ? "<w:keepNext/>" : "") +
    (p.keepLines ? "<w:keepLines/>" : "") +
    (p.pageBreak ? "<w:pageBreakBefore/>" : "") +
    (p.border ? `<w:pBdr>${p.border}</w:pBdr>` : "") +
    (p.spacing ?? "") +
    (p.right ? '<w:jc w:val="right"/>' : "")
  return inner ? `<w:pPr>${inner}</w:pPr>` : ""
}

// A run of text, already cleaned: each tab a tab and each line break a break, and never a field.
function run(text: string, rPr = ""): string {
  if (text === "") return ""
  const inner = text
    .split("\n")
    .map((line) =>
      line
        .split("\t")
        .map((piece) => (piece === "" ? "" : `<w:t xml:space="preserve">${escapeXml(piece)}</w:t>`))
        .join("<w:tab/>"),
    )
    .join("<w:br/>")
  return `<w:r>${rPr}${inner}</w:r>`
}

// A run that links when the address is one the document may carry.
function linked(text: string, url: string | undefined, bold: boolean, links: Links): string {
  const id = links.id(url)
  if (id === null) return run(text, bold ? "<w:rPr><w:b/></w:rPr>" : "")
  const r = run(text, `<w:rPr><w:rStyle w:val="Hyperlink"/>${bold ? "<w:b/>" : ""}</w:rPr>`)
  return r ? `<w:hyperlink r:id="${id}" w:history="1">${r}</w:hyperlink>` : ""
}

// The title, the subtitle over a rule, and the document control block.
function coverXml(cover: Cover, links: Links): string {
  const rows = cover.fields.map(([label, value], i) => {
    const first = i === 0
    const last = i === cover.fields.length - 1
    const borders = `<w:tcBorders>${first ? border("top", 8, "404040") : ""}${last ? border("bottom", 8, "404040") : RULE.hairline}</w:tcBorders>`
    const cell = (width: number, content: Prepared) =>
      `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${borders}</w:tcPr>${cellParagraphs(content, !last, false, links)}</w:tc>`
    return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(2400, { ...prepare(label), bold: true })}${cell(4600, prepare(value))}</w:tr>`
  })
  return (
    `<w:p>${pPr({ style: "Title" })}${run(xmlText(cover.title))}</w:p>` +
    `<w:p>${pPr({ style: "Subtitle", border: '<w:bottom w:val="single" w:sz="24" w:space="1" w:color="404040"/>' })}${run(xmlText(cover.subtitle))}</w:p>` +
    `<w:p>${pPr({ keepNext: true, spacing: '<w:spacing w:before="420" w:after="120"/>' })}` +
    `<w:r><w:rPr><w:b/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr><w:t xml:space="preserve">Document control</w:t></w:r></w:p>` +
    `<w:tbl><w:tblPr><w:tblW w:w="7000" w:type="dxa"/><w:tblLayout w:type="fixed"/>` +
    `<w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar>` +
    `</w:tblPr><w:tblGrid><w:gridCol w:w="2400"/><w:gridCol w:w="4600"/></w:tblGrid>${rows.join("")}</w:tbl>`
  )
}

// The properties of a paragraph too small to push a page of its own.
const TINY = '<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr>'
// A paragraph that ends the body after a table.
const END = `<w:p><w:pPr>${TINY}</w:pPr></w:p>`
// The space above text that follows a table, twice what parts one paragraph from the next.
const BELOW_TABLE = '<w:spacing w:before="240"/>'

// A section's page, upright or landscape. The first section holds the cover, whose page has an empty header
// and footer; each later one carries the running header and page number on every page.
function sectPr(wide: boolean, first: boolean): string {
  const [width, height] = wide ? [PAGE.height, PAGE.width] : [PAGE.width, PAGE.height]
  return (
    `<w:sectPr>` +
    `<w:headerReference w:type="default" r:id="rId3"/>${first ? `<w:headerReference w:type="first" r:id="rId4"/>` : ""}` +
    `<w:footerReference w:type="default" r:id="rId5"/>${first ? `<w:footerReference w:type="first" r:id="rId6"/>` : ""}` +
    `<w:pgSz w:w="${width}" w:h="${height}"${wide ? ' w:orient="landscape"' : ""}/>` +
    `<w:pgMar w:top="${PAGE.margin}" w:right="${PAGE.margin}" w:bottom="${PAGE.margin}" w:left="${PAGE.margin}" w:header="${PAGE.edge}" w:footer="${PAGE.edge}" w:gutter="0"/>` +
    (first ? `<w:titlePg/>` : "") +
    `</w:sectPr>`
  )
}

// The blocks from each Heading 1 to the next, and any before the first.
function partsOf(blocks: readonly Block[]): Block[][] {
  const parts: Block[][] = []
  for (const block of blocks) {
    if (parts.length === 0 || ("heading" in block && block.heading === 1)) parts.push([])
    parts[parts.length - 1].push(block)
  }
  return parts
}

// The blocks after the cover, the first on a page of its own, and the last section's properties. A part turns
// the page landscape when a table in it is too wide to read upright, and a section break, which starts a
// new page, turns it back for the next part that is not.
function bodyXml(blocks: readonly Block[], links: Links): string {
  const out: string[] = []
  let breakNext = true
  // The cover ends with its control block, a table.
  let afterTable = true
  let wide = false
  let first = true
  const pageBreak = () => {
    const b = breakNext
    breakNext = false
    return b
  }
  for (const part of partsOf(blocks)) {
    const turn = part.some((block) => "table" in block && crowded(block.table))
    if (turn !== wide) {
      out.push(`<w:p><w:pPr>${TINY}${sectPr(wide, first)}</w:pPr></w:p>`)
      wide = turn
      first = false
      breakNext = false
      afterTable = false
    }
    part.forEach((block, k) => {
      // Text that leads into a table stays on the table's page.
      const next = part[k + 1]
      const intoTable = next !== undefined && "table" in next
      if ("table" in block) {
        if (pageBreak()) out.push(`<w:p>${pPr({ pageBreak: true, spacing: '<w:spacing w:after="0"/>' })}</w:p>`)
        else if (afterTable) out.push("<w:p/>")
        out.push(tableXml(block.table, links, wide))
        afterTable = true
        return
      }
      // Text right after a table stands clear of its closing rule; a heading has space of its own.
      const clear = afterTable ? BELOW_TABLE : undefined
      afterTable = false
      if ("heading" in block) {
        out.push(`<w:p>${pPr({ style: `Heading${block.heading}`, keepNext: true, keepLines: true, pageBreak: pageBreak() })}${run(xmlText(block.text))}</w:p>`)
      } else if ("paragraph" in block) {
        const parts = typeof block.paragraph === "string" ? [block.paragraph] : block.paragraph
        const runs = parts.map((part) => (typeof part === "string" ? run(xmlText(part)) : linked(xmlText(part.text), part.url, part.bold === true, links)))
        out.push(`<w:p>${pPr({ keepNext: intoTable, pageBreak: pageBreak(), spacing: clear })}${runs.join("")}</w:p>`)
      } else {
        xmlText(block.verbatim)
          .split("\n")
          .forEach((line, i) =>
            out.push(`<w:p>${pPr({ style: "Verbatim", keepNext: intoTable, pageBreak: i === 0 && pageBreak(), spacing: i === 0 ? clear : undefined })}${linked(line, block.url, false, links)}</w:p>`),
          )
      }
    })
  }
  if (afterTable) out.push(END)
  out.push(sectPr(wide, first))
  return out.join("")
}

// A cell made ready to measure and write: its lines, and whether it is verbatim, bold or a link.
interface Prepared {
  lines: string[]
  verbatim: boolean
  bold: boolean
  url?: string
}

function prepare(cell: DocCell): Prepared {
  const plain = (text: string): Prepared => ({ lines: xmlText(text).split("\n"), verbatim: false, bold: false })
  if (cell === null) return plain("")
  if (typeof cell === "number") return plain(Number.isFinite(cell) ? String(cell) : "")
  if (typeof cell === "string") return plain(cell)
  if ("percent" in cell) return plain(Number.isFinite(cell.percent) ? `${cell.percent}%` : "")
  if ("verbatim" in cell) return { ...plain(cell.verbatim), verbatim: true, url: cell.url }
  return { ...plain(cell.text), url: cell.url }
}

const isNumber = (cell: DocCell | undefined) => typeof cell === "number" || (cell !== null && typeof cell === "object" && "percent" in cell)

// The paragraphs of a cell, one a line, with text from Azure DevOps as large as the table text beside it.
function cellParagraphs(cell: Prepared, keepNext: boolean, right: boolean, links: Links): string {
  const style = cell.verbatim ? "TableVerbatim" : "TableText"
  return cell.lines.map((line) => `<w:p>${pPr({ style, keepNext, right })}${linked(line, cell.url, cell.bold, links)}</w:p>`).join("")
}

// The face and size a cell renders in.
function faceOf(cell: Prepared): [Face, number] {
  return cell.verbatim ? ["consolas", 18] : [cell.bold ? "bold" : "regular", 18]
}

// The width of the widest piece of a cell's lines, each line cut into pieces as given.
const widest = (cell: Prepared, pieces: (line: string, face: Face, size: number) => string[]) => {
  const [face, size] = faceOf(cell)
  return Math.max(0, ...cell.lines.flatMap((line) => pieces(line, face, size)).map((piece) => textWidth(piece, face, size)))
}

// What a column needs, each with room past it for a character, the pads and the gutter: its heading on one
// line and on two, its longest line below the heading whole and cut onto two lines, and its longest word.
interface Needs {
  head: number
  headTwo: number
  body: number
  bodyTwo: number
  word: number
}

// A table made ready to write on a page of a given measure: its cells, its column widths and its pads.
interface Layout {
  header: Prepared[]
  body: Prepared[][]
  numeric: boolean[]
  widths: number[]
  gutter: number
  left: number
  banded: boolean
}

function layout(t: DocTable, measure: number): Layout {
  const count = t.columns.length
  if (count === 0) throw new Error("A table needs at least one column.")
  if (t.rows.some((row) => row.length > count)) throw new Error("A table row has more cells than headings.")
  const header = t.columns.map((heading): Prepared => ({ ...prepare(heading), bold: true }))
  const body = t.rows.map((row) => t.columns.map((_, i) => prepare(row[i] ?? null)))
  const numeric = t.columns.map((_, i) => {
    const cells = t.rows.map((row) => row[i] ?? null).filter((cell) => cell !== null)
    return cells.length > 0 && cells.every(isNumber)
  })
  const gutter = gutterFor(count)
  const room = CHAR + PAD + gutter
  const need = (cells: Prepared[], pieces: (line: string, face: Face, size: number) => string[]) =>
    Math.ceil(Math.max(0, ...cells.map((cell) => widest(cell, pieces)))) + room
  const whole = (line: string) => [line]
  const words = (line: string) => line.split(/[ \t]+/)
  const needs = t.columns.map((_, i): Needs => {
    const cells = body.map((row) => row[i])
    return {
      head: need([header[i]], whole),
      headTwo: need([header[i]], halves),
      body: need(cells, whole),
      bodyTwo: need(cells, halves),
      word: need([header[i], ...cells], words),
    }
  })
  const widths = fit(needs, numeric, measure)
  const wraps = widths.some((w, i) => w < Math.max(needs[i].head, needs[i].body)) || body.some((row) => row.some((cell) => cell.lines.length > 1))
  const banded = count >= BAND_COLUMNS && (t.rows.length > BAND_ROWS || wraps)
  return { header, body, numeric, widths, gutter, left: banded ? PAD : 0, banded }
}

// How many lines each line of a cell wraps onto in its column.
function wrapsOf(l: Layout, cell: Prepared, column: number): number[] {
  const [face, size] = faceOf(cell)
  const area = l.widths[column] - l.left - l.gutter
  return cell.lines.map((line) => Math.max(1, Math.ceil(textWidth(line, face, size) / area)))
}

// A table is too wide to read upright when a line of a cell below its header would wrap onto three lines or more.
function crowded(t: DocTable): boolean {
  const l = layout(t, MEASURE)
  return l.body.some((row) => row.some((cell, i) => wrapsOf(l, cell, i).some((lines) => lines >= 3)))
}

function tableXml(t: DocTable, links: Links, wide: boolean): string {
  const l = layout(t, wide ? WIDE_MEASURE : MEASURE)
  const { header, body, numeric, widths, gutter, left, banded } = l

  // A row's height: its tallest cell's wrapped lines, and the pads above and below.
  const height = (row: Prepared[]) =>
    CELL_PAD * 2 +
    Math.max(...row.map((cell, i) => wrapsOf(l, cell, i).reduce((a, b) => a + b, 0) * (cell.verbatim ? LINE.verbatim : LINE.text)))

  const parts: Prepared[][][] = []
  let at = 0
  for (const size of split(body.map(height), height(header), budgetOf(wide))) {
    parts.push(body.slice(at, at + size))
    at += size
  }

  const total = widths.reduce((a, b) => a + b, 0)
  const tblPr =
    `<w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblLayout w:type="fixed"/>` +
    `<w:tblCellMar><w:top w:w="${CELL_PAD}" w:type="dxa"/><w:left w:w="${left}" w:type="dxa"/>` +
    `<w:bottom w:w="${CELL_PAD}" w:type="dxa"/><w:right w:w="${gutter}" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>`

  const rowXml = (cells: Prepared[], isHeader: boolean, last: boolean, shade: boolean) => {
    const rule = isHeader ? RULE.header : last ? RULE.last : banded ? "" : RULE.hairline
    const tcPr = (i: number) =>
      `<w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/>${rule ? `<w:tcBorders>${rule}</w:tcBorders>` : ""}${shade ? BAND : ""}</w:tcPr>`
    return (
      `<w:tr><w:trPr><w:cantSplit/>${isHeader ? "<w:tblHeader/>" : ""}</w:trPr>` +
      cells.map((cell, i) => `<w:tc>${tcPr(i)}${cellParagraphs(cell, !last, numeric[i], links)}</w:tc>`).join("") +
      `</w:tr>`
    )
  }

  const NOTE = `<w:p>${pPr({ style: "Note", keepNext: true })}${run("The table above goes on here.")}</w:p>`
  return parts
    .map(
      (rows) =>
        `<w:tbl>${tblPr}${rowXml(header, true, rows.length === 0, false)}` +
        rows.map((row, i) => rowXml(row, false, i === rows.length - 1, banded && i % 2 === 1)).join("") +
        `</w:tbl>`,
    )
    .join(NOTE)
}

// How many rows each sub-table holds. As few sub-tables as fit the budget, with the rows spread evenly
// across them so the last is not a stub; when an even spread would overrun the budget, each fills in turn.
function split(heights: number[], header: number, budget: number): number[] {
  const greedy: number[] = [0]
  let used = header
  for (const h of heights) {
    if (greedy[greedy.length - 1] > 0 && used + h > budget) {
      greedy.push(0)
      used = header
    }
    greedy[greedy.length - 1]++
    used += h
  }
  const n = greedy.length
  if (n === 1) return greedy
  const total = heights.reduce((a, b) => a + b, 0)
  const sizes: number[] = []
  let start = 0
  let sum = 0
  for (let k = 1; k < n; k++) {
    const ideal = (total * k) / n
    let end = start
    // Take the next row while it brings the running height nearer the even share, leaving a row for each later part.
    while (end < heights.length - (n - k) && (end === start || Math.abs(sum + heights[end] - ideal) <= Math.abs(sum - ideal))) {
      sum += heights[end]
      end++
    }
    sizes.push(end - start)
    start = end
  }
  sizes.push(heights.length - start)
  let at = 0
  const fits = sizes.every((size) => {
    const h = header + heights.slice(at, at + size).reduce((a, b) => a + b, 0)
    at += size
    return h <= budget
  })
  return fits ? sizes : greedy
}

// A line cut at the space that leaves the longer of its two parts shortest, or whole when no cut is shorter.
function halves(line: string, face: Face, size: number): string[] {
  let best = [line]
  let bestWidth = textWidth(line, face, size)
  for (let at = line.indexOf(" "); at > 0; at = line.indexOf(" ", at + 1)) {
    const parts = [line.slice(0, at).trimEnd(), line.slice(at).trimStart()]
    const width = Math.max(...parts.map((part) => textWidth(part, face, size)))
    if (width < bestWidth) {
      best = parts
      bestWidth = width
    }
  }
  return best
}

// Column widths that total the measure at most: each column its natural width when they fit. When not, the
// text columns give way, the widest first, down to what keeps each heading on one line and each line of text
// on two, so a long title wraps before a short cell or a heading does. When that is too wide, the headings go
// onto two lines, those the room allows go back onto one, the cheapest first, and the text takes back what is
// left, the narrowest first. When even that is too wide, the text columns give way again, the widest first,
// down to their longest words, and when that is too wide, every column shrinks alike. Until then a number
// never wraps.
function fit(needs: readonly Needs[], numeric: readonly boolean[], measure: number): number[] {
  const sum = (ws: readonly number[]) => ws.reduce((a, b) => a + b, 0)
  const natural = needs.map((n) => Math.max(n.head, n.body))
  if (sum(natural) <= measure) return natural
  const columns = needs.map((_, i) => i)
  const text = columns.filter((i) => !numeric[i])
  // The narrowest each column may be with its headings on one line, then on two, then with its text down to its longest word.
  const whole = needs.map((n, i) => (numeric[i] ? natural[i] : Math.max(n.head, n.word, n.bodyTwo)))
  const split = needs.map((n, i) => (numeric[i] ? Math.max(n.headTwo, n.body) : Math.max(n.headTwo, n.word, n.bodyTwo)))
  const least = needs.map((n, i) => (numeric[i] ? split[i] : Math.max(n.headTwo, n.word)))
  // The room the text columns share once each number column has its width.
  const room = (widths: readonly number[]) => measure - columns.reduce((total, i) => total + (numeric[i] ? widths[i] : 0), 0)
  let widths: number[]
  if (sum(whole) <= measure) {
    widths = level(whole, natural, text, room(whole))
  } else if (sum(split) <= measure) {
    widths = [...split]
    let spare = measure - sum(split)
    const cost = (i: number) => whole[i] - split[i]
    for (const i of columns.filter((i) => cost(i) > 0).sort((a, b) => cost(a) - cost(b) || a - b)) {
      if (cost(i) > spare) break
      widths[i] = whole[i]
      spare -= cost(i)
    }
    widths = level(widths, natural, text, room(widths))
  } else if (sum(least) <= measure) {
    widths = level(least, split, text, room(least))
  } else {
    widths = least.map((w) => Math.floor((w * measure) / sum(least)))
  }
  // Give what is left over to the widest column that can wrap.
  const pool = text.length > 0 ? text : columns
  const widestAt = pool.reduce((best, i) => (widths[i] > widths[best] ? i : best), pool[0])
  widths[widestAt] += measure - sum(widths)
  return widths
}

// The columns given, each between its floor and its ceiling, cut to one width they share where they are
// wider, so the widest give way first and the narrowest keep their width longest. The others keep their floor.
function level(floor: readonly number[], ceiling: readonly number[], at: readonly number[], room: number): number[] {
  const widthAt = (i: number, cap: number) => Math.max(floor[i], Math.min(cap, ceiling[i]))
  const total = (cap: number) => at.reduce((sum, i) => sum + widthAt(i, cap), 0)
  let low = 0
  let high = Math.max(0, ...at.map((i) => ceiling[i]))
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (total(mid) <= room) low = mid
    else high = mid - 1
  }
  const widths = [...floor]
  for (const i of at) widths[i] = widthAt(i, low)
  return widths
}

type Face = "regular" | "bold" | "consolas"

// Arial's advance widths from space to tilde, in thousandths of an em; Helvetica's are the same.
const ARIAL = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, ...Array<number>(10).fill(556), 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
  278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722,
  500, 500, 500, 334, 260, 334, 584,
]
const ARIAL_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, ...Array<number>(10).fill(556), 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333,
  278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778,
  556, 556, 500, 389, 280, 389, 584,
]

// The width of a line of text in twips, at a size in half points. A no-break space is as wide as a space. A
// character with no width here counts as a wide Latin letter when it is one, and as a full em when not, so a
// column errs wide, never narrow.
export function textWidth(text: string, face: Face, halfPoints: number): number {
  let units = 0
  for (const ch of text) {
    const code = ch === "\u00a0" ? 32 : (ch.codePointAt(0) ?? 0)
    if (face === "consolas") units += 550
    else if (code >= 32 && code <= 126) units += (face === "bold" ? ARIAL_BOLD : ARIAL)[code - 32]
    else units += code >= 0xa0 && code <= 0x24f ? 722 : 1000
  }
  return (units * halfPoints) / 100
}

const style = (type: "paragraph" | "character", id: string, name: string, inner: string) =>
  `<w:style w:type="${type}" w:styleId="${id}"><w:name w:val="${name}"/>${inner}</w:style>`
const font = (face: string) => `<w:rFonts w:ascii="${face}" w:hAnsi="${face}" w:eastAsia="${face}" w:cs="${face}"/>`
const size = (halfPoints: number) => `<w:sz w:val="${halfPoints}"/><w:szCs w:val="${halfPoints}"/>`
const heading = (level: number, halfPoints: number, before: number, after: number) =>
  style(
    "paragraph",
    `Heading${level}`,
    `heading ${level}`,
    `<w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/>` +
      `<w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="${before}" w:after="${after}"/><w:outlineLvl w:val="${level - 1}"/></w:pPr>` +
      `<w:rPr><w:b/>${size(halfPoints)}</w:rPr>`,
  )
const NO_SPACE = '<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>'

const STYLES =
  `<w:styles xmlns:w="${W}">` +
  `<w:docDefaults><w:rPrDefault><w:rPr>${font("Arial")}${size(20)}<w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault>` +
  `<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
  `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
  `<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>` +
  `<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/>` +
  `<w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>` +
  heading(1, 32, 360, 120) +
  heading(2, 26, 280, 100) +
  heading(3, 22, 220, 80) +
  style("paragraph", "Title", "Title", `<w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="1400" w:after="120"/></w:pPr><w:rPr><w:b/>${size(44)}</w:rPr>`) +
  style("paragraph", "Subtitle", "Subtitle", `<w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="120"/></w:pPr><w:rPr><w:color w:val="595959"/>${size(26)}</w:rPr>`) +
  style("paragraph", "Verbatim", "Verbatim", `<w:basedOn w:val="Normal"/><w:next w:val="Verbatim"/><w:qFormat/><w:pPr>${NO_SPACE}</w:pPr><w:rPr>${font("Consolas")}${size(16)}</w:rPr>`) +
  style("paragraph", "TableText", "Table Text", `<w:basedOn w:val="Normal"/><w:qFormat/><w:pPr>${NO_SPACE}</w:pPr><w:rPr>${size(18)}</w:rPr>`) +
  style("paragraph", "TableVerbatim", "Table Verbatim", `<w:basedOn w:val="Normal"/><w:qFormat/><w:pPr>${NO_SPACE}</w:pPr><w:rPr>${font("Consolas")}${size(18)}</w:rPr>`) +
  style("paragraph", "Note", "Note", `<w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:spacing w:before="120" w:after="60"/></w:pPr><w:rPr><w:color w:val="595959"/>${size(16)}</w:rPr>`) +
  style("paragraph", "Header", "header", `<w:basedOn w:val="Normal"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:pPr>${NO_SPACE}</w:pPr><w:rPr><w:color w:val="595959"/>${size(16)}</w:rPr>`) +
  style("paragraph", "Footer", "footer", `<w:basedOn w:val="Normal"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:pPr>${NO_SPACE}</w:pPr><w:rPr><w:color w:val="595959"/>${size(16)}</w:rPr>`) +
  style("character", "Hyperlink", "Hyperlink", `<w:basedOn w:val="DefaultParagraphFont"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr>`) +
  `</w:styles>`
