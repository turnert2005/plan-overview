// Writes an Excel workbook of sheets of rows, with no library and never a formula.
// Every string is an inline string, so text that starts with "=" stays text and the file holds no shared strings table.
// Text from Azure DevOps is kept exactly as given: each run of carriage returns becomes one line break,
// characters XML cannot carry are dropped, and an underscore Excel would read as an escape is guarded.
// Pure: no SDK, no DOM, no clock.
import { HEAD, PACKAGE_REL, REL, coreXml, escapeXml as escape, xmlText } from "./ooxml"
import { utf8, zip, type ZipEntry } from "./zip"

// A cell: empty, text, a number, a whole percent, a day ("2026-12-10"), a wall time ("2026-12-10T15:30"), or text
// or a number that links.
export type Cell =
  | null
  | string
  | number
  | { percent: number }
  | { day: string }
  | { time: string }
  | { text: string; url: string }
  | { number: number; url: string }

export interface Column {
  heading: string
  // Width in characters; left out, the column fits its longest line.
  width?: number
  // "left" sets a number, percent, day or time at the left, as text sits; left out, Excel aligns it.
  align?: "left"
}

export interface Sheet {
  name: string
  columns: Column[]
  rows: Cell[][]
  // A filter on the heading row; on unless set false.
  filter?: boolean
  // Gridlines on screen; on unless set false.
  gridlines?: boolean
}

export interface WorkbookProps {
  title: string
  created: Date
}

const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"

// The cell styles in styles.xml, by their index.
const STYLE = { plain: 0, header: 1, day: 2, time: 3, percent: 4, link: 5, wrap: 6 }

// The style of a number, day, time or percent set at the left, by the style it takes otherwise.
const LEFT: Record<number, number> = { [STYLE.plain]: 7, [STYLE.day]: 8, [STYLE.time]: 9, [STYLE.percent]: 10 }

// The width the filter button takes beside a heading, in characters.
const FILTER_BUTTON = 2

const CELL_LIMIT = 32767
const MIN_WIDTH = 8
const MAX_WIDTH = 60

export function workbook(sheets: readonly Sheet[], props: WorkbookProps): Uint8Array<ArrayBuffer> {
  if (sheets.length === 0) throw new Error("A workbook needs at least one sheet.")
  checkNames(sheets)
  const entries: ZipEntry[] = []
  const add = (name: string, xml: string) => entries.push({ name, data: utf8(HEAD + xml) })
  add("[Content_Types].xml", contentTypes(sheets.length))
  add(
    "_rels/.rels",
    `<Relationships xmlns="${PACKAGE_REL}">` +
      `<Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/>` +
      `<Relationship Id="rId2" Type="${PACKAGE_REL}/metadata/core-properties" Target="docProps/core.xml"/>` +
      `</Relationships>`,
  )
  add("docProps/core.xml", coreXml(props.title, props.created))
  add("xl/workbook.xml", book(sheets))
  add(
    "xl/_rels/workbook.xml.rels",
    `<Relationships xmlns="${PACKAGE_REL}">` +
      sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") +
      `<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/>` +
      `</Relationships>`,
  )
  add("xl/styles.xml", STYLES)
  sheets.forEach((sheet, i) => {
    const { xml, links } = worksheet(sheet, i === 0)
    add(`xl/worksheets/sheet${i + 1}.xml`, xml)
    if (links.length > 0) {
      add(
        `xl/worksheets/_rels/sheet${i + 1}.xml.rels`,
        `<Relationships xmlns="${PACKAGE_REL}">` +
          links.map((url, n) => `<Relationship Id="rId${n + 1}" Type="${REL}/hyperlink" Target="${escape(url)}" TargetMode="External"/>`).join("") +
          `</Relationships>`,
      )
    }
  })
  return zip(entries)
}

function checkNames(sheets: readonly Sheet[]): void {
  const seen = new Set<string>()
  for (const { name } of sheets) {
    if (name.length < 1 || name.length > 31 || /[[\]:*?/\\]/.test(name) || name.startsWith("'") || name.endsWith("'") || name.toLowerCase() === "history") {
      throw new Error(`Excel refuses the sheet name "${name}".`)
    }
    const key = name.toLowerCase()
    if (seen.has(key)) throw new Error(`The sheet name "${name}" is used twice.`)
    seen.add(key)
  }
}

function contentTypes(count: number): string {
  const override = (part: string, type: string) => `<Override PartName="${part}" ContentType="${type}"/>`
  const office = "application/vnd.openxmlformats-officedocument.spreadsheetml"
  return (
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    override("/xl/workbook.xml", `${office}.sheet.main+xml`) +
    Array.from({ length: count }, (_, i) => override(`/xl/worksheets/sheet${i + 1}.xml`, `${office}.worksheet+xml`)).join("") +
    override("/xl/styles.xml", `${office}.styles+xml`) +
    override("/docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml") +
    `</Types>`
  )
}

// The workbook, with a filter range for each sheet with a filter, and each sheet's heading row
// printed at the top of every page.
function book(sheets: readonly Sheet[]): string {
  const filters = sheets
    .map((sheet, i) => ({ sheet, i }))
    .filter(({ sheet }) => sheet.filter !== false)
    .map(({ sheet, i }) => {
      const range = `$A$1:$${column(sheet.columns.length - 1)}$${sheet.rows.length + 1}`
      return `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${escape(`'${sheet.name}'!${range}`)}</definedName>`
    })
  const titles = sheets.map((sheet, i) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${escape(`'${sheet.name}'!$1:$1`)}</definedName>`)
  return (
    `<workbook xmlns="${MAIN}" xmlns:r="${REL}">` +
    `<bookViews><workbookView activeTab="0"/></bookViews>` +
    `<sheets>${sheets.map((s, i) => `<sheet name="${escape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>` +
    `<definedNames>${filters.join("")}${titles.join("")}</definedNames>` +
    `</workbook>`
  )
}

function worksheet(sheet: Sheet, selected: boolean): { xml: string; links: string[] } {
  const links: string[] = []
  const anchors: string[] = []
  const width = sheet.columns.length
  const rows: string[] = [
    `<row r="1">${sheet.columns.map((c, i) => inline(`${column(i)}1`, clean(c.heading), STYLE.header)).join("")}</row>`,
  ]
  sheet.rows.forEach((cells, r) => {
    if (cells.length > width) throw new Error(`Sheet ${sheet.name} row ${r + 1} has more cells than headings.`)
    const at = r + 2
    const out = cells.map((cell, i) => {
      const ref = `${column(i)}${at}`
      const link = linkOf(cell)
      if (link) {
        links.push(link.url)
        anchors.push(`<hyperlink ref="${ref}" r:id="rId${links.length}"/>`)
      }
      return write(ref, cell, sheet.columns[i].align === "left")
    })
    rows.push(`<row r="${at}">${out.join("")}</row>`)
  })
  const last = `${column(width - 1)}${sheet.rows.length + 1}`
  const widths = sheet.columns.map((c, i) => {
    let longest = lengthOf(c.heading) + (sheet.filter !== false ? FILTER_BUTTON : 0)
    for (const row of sheet.rows) longest = Math.max(longest, lengthOf(row[i] ?? null))
    const w = c.width ?? Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, longest + 2))
    return `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`
  })
  const xml =
    `<worksheet xmlns="${MAIN}" xmlns:r="${REL}">` +
    `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` +
    `<sheetViews><sheetView${sheet.gridlines === false ? ' showGridLines="0"' : ""}${selected ? ' tabSelected="1"' : ""} workbookViewId="0">` +
    `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>` +
    `<selection pane="bottomLeft" activeCell="A2" sqref="A2"/>` +
    `</sheetView></sheetViews>` +
    `<cols>${widths.join("")}</cols>` +
    `<sheetData>${rows.join("")}</sheetData>` +
    (sheet.filter !== false ? `<autoFilter ref="A1:${last}"/>` : "") +
    (anchors.length > 0 ? `<hyperlinks>${anchors.join("")}</hyperlinks>` : "") +
    `<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>` +
    `<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>` +
    `</worksheet>`
  return { xml, links }
}

// A link the workbook may carry: only an https address.
function linkOf(cell: Cell): { url: string } | null {
  return cell !== null && typeof cell === "object" && "url" in cell && /^https:\/\//i.test(cell.url) ? cell : null
}

function write(ref: string, cell: Cell, left: boolean): string {
  if (cell === null) return ""
  if (typeof cell === "string") {
    const text = clean(cell)
    return inline(ref, text, text.includes("\n") ? STYLE.wrap : 0)
  }
  const value = (style: number, v: number) => {
    const s = left ? (LEFT[style] ?? style) : style
    return `<c r="${ref}"${s ? ` s="${s}"` : ""}><v>${v}</v></c>`
  }
  if (typeof cell === "number") return Number.isFinite(cell) ? value(STYLE.plain, cell) : ""
  if ("percent" in cell) return Number.isFinite(cell.percent) ? value(STYLE.percent, cell.percent / 100) : ""
  if ("day" in cell) return value(STYLE.day, serial(cell.day, null))
  if ("number" in cell) return Number.isFinite(cell.number) ? value(linkOf(cell) ? STYLE.link : STYLE.plain, cell.number) : ""
  if ("time" in cell) {
    const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(cell.time)
    if (!match) throw new Error(`Not a wall time in full: "${cell.time}".`)
    return value(STYLE.time, serial(match[1], [Number(match[2]), Number(match[3])]))
  }
  const text = clean(cell.text)
  return inline(ref, text, linkOf(cell) ? STYLE.link : text.includes("\n") ? STYLE.wrap : 0)
}

function inline(ref: string, text: string, style: number): string {
  return `<c r="${ref}"${style ? ` s="${style}"` : ""} t="inlineStr"><is><t xml:space="preserve">${escape(guard(text))}</t></is></c>`
}

const EPOCH = Date.UTC(1899, 11, 30)

// Whether a day, as yyyy-mm-dd, is a real day.
function isDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const at = new Date(`${day}T00:00:00Z`)
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === day
}

// Whether Excel holds a day as a date: a real day from 1900-03-01, since Excel counts a 29 February
// in 1900 that never was, to 9999-12-31.
export function isExcelDay(day: string): boolean {
  return isDay(day) && day >= "1900-03-01"
}

// Excel's serial for a day, and a time of day when given: days since 1899-12-30, with the time as a fraction.
function serial(day: string, time: [number, number] | null): number {
  if (!isDay(day)) throw new Error(`Not a day in full: "${day}".`)
  if (!isExcelDay(day)) throw new Error(`Excel cannot hold the day "${day}".`)
  const days = (Date.parse(`${day}T00:00:00Z`) - EPOCH) / 86400000
  if (time === null) return days
  const [h, min] = time
  if (h > 23 || min > 59) throw new Error(`Not a time of day: "${day}T${h}:${min}".`)
  return days + (h * 60 + min) / 1440
}

// The width a cell's longest line needs, in characters.
function lengthOf(cell: Cell): number {
  if (cell === null) return 0
  if (typeof cell === "number") return String(cell).length
  if (typeof cell === "string") return longestLine(cell)
  if ("percent" in cell) return 4
  if ("day" in cell) return 10
  if ("time" in cell) return 16
  if ("number" in cell) return String(cell.number).length
  return longestLine(cell.text)
}

function longestLine(text: string): number {
  return Math.max(...clean(text).split("\n").map((line) => line.length))
}

// Text as Excel will hold it: as XML can carry it, and at most a cell's limit.
function clean(text: string): string {
  let out = xmlText(text)
  if (out.length > CELL_LIMIT) {
    out = out.slice(0, CELL_LIMIT)
    if (/[\ud800-\udbff]$/.test(out)) out = out.slice(0, -1)
  }
  return out
}

// Excel reads "_x0041_" in a cell as the character it names; "_x005F_" keeps the underscore.
function guard(text: string): string {
  return text.replace(/_(x[0-9A-Fa-f]{4}_)/g, "_x005F_$1")
}

// A column's letters from its index: 0 is A, 26 is AA.
function column(index: number): string {
  let name = ""
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name
  return name
}

const FONT = '<sz val="10"/><name val="Arial"/><family val="2"/>'
const TOP = '<alignment vertical="top"/>'
const LEFT_TOP = '<alignment horizontal="left" vertical="top"/>'
const xf = (numFmt: number, font: number, inner = TOP, fill = 0, border = 0) =>
  `<xf numFmtId="${numFmt}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0"` +
  `${numFmt ? ' applyNumberFormat="1"' : ""}${font ? ' applyFont="1"' : ""}${fill ? ' applyFill="1"' : ""}${border ? ' applyBorder="1"' : ""} applyAlignment="1">${inner}</xf>`

// The heading row: bold on a light gray fill over a rule in dark gray, as the report sets its headings.
const HEADER_FILL = 2
const HEADER_RULE = 1

const STYLES =
  `<styleSheet xmlns="${MAIN}">` +
  `<numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd hh:mm"/></numFmts>` +
  `<fonts count="3"><font>${FONT}</font><font><b/>${FONT}</font><font><u/><color rgb="FF0563C1"/>${FONT}</font></fonts>` +
  `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>` +
  `<fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill></fills>` +
  `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>` +
  `<border><left/><right/><top/><bottom style="medium"><color rgb="FF404040"/></bottom><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="11">` +
  xf(0, 0) +
  xf(0, 1, TOP, HEADER_FILL, HEADER_RULE) +
  xf(164, 0) +
  xf(165, 0) +
  xf(9, 0) +
  xf(0, 2) +
  xf(0, 0, '<alignment vertical="top" wrapText="1"/>') +
  xf(0, 0, LEFT_TOP) +
  xf(164, 0, LEFT_TOP) +
  xf(165, 0, LEFT_TOP) +
  xf(9, 0, LEFT_TOP) +
  `</cellXfs>` +
  `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
  `</styleSheet>`
