// The two files the page exports (src/exportFiles.ts): their names, their types and their bytes, the
// Word report and the Excel workbook of the plan as the page last read it. Every plan, person and work
// item here is invented.

import { describe, expect, it } from "vitest"

import { wordDocument } from "../src/docx"
import { exportFile, exportName, type ExportKind } from "../src/exportFiles"
import { DEFAULT_SETTINGS } from "../src/gonogo"
import { overview } from "../src/overview"
import type { PageView } from "../src/render"
import { reportOf } from "../src/report"
import { SAMPLE_SINCE, SAMPLE_TODAY, samplePlan } from "../src/sample"
import { sheetsOf } from "../src/sheets"
import { workbook } from "../src/xlsx"
import { entry, unzip } from "./unzip"

const VIEW: PageView = {
  layout: "page",
  tab: "summary",
  plans: [],
  notes: [],
  workItemUrl: id => `https://example.test/org/Store/_workitems/edit/${id}`,
  projectUrl: "https://example.test/org/Store/",
  project: "Store",
  organization: "Example Org",
  viewer: "Reviewer B",
  today: SAMPLE_TODAY,
  locale: "en-US",
  timeZone: "America/Chicago",
  readAt: "2026-12-04T03:30:00.000Z",
}

const VERSION = "2.2.0"
const CREATED = new Date("2026-12-04T03:31:00.000Z")
const o = overview(samplePlan(), DEFAULT_SETTINGS, SAMPLE_SINCE, null)
const file = (kind: ExportKind, view: Partial<PageView> = {}) => exportFile(kind, o, { ...VIEW, ...view }, VERSION, CREATED)

describe("the name of an exported file", () => {
  it("names the plan by its id, what the file is and the day, in lower case with hyphens", () => {
    expect(exportName("report", 41, "2026-12-03")).toBe("test-plan-41-report-2026-12-03.docx")
    expect(exportName("workbook", 41, "2026-12-03")).toBe("test-plan-41-workbook-2026-12-03.xlsx")
  })

  it("carries the day the page read the plan on the viewer's clock", () => {
    // 3:30 AM UTC on 12/4 is 9:30 PM on 12/3 in Chicago.
    expect(file("report").name).toBe("test-plan-41-report-2026-12-03.docx")
    expect(file("workbook").name).toBe("test-plan-41-workbook-2026-12-03.xlsx")
    expect(file("report", { timeZone: "UTC" }).name).toBe("test-plan-41-report-2026-12-04.docx")
  })

  it("carries today when the page cannot tell when it read the plan", () => {
    expect(file("report", { readAt: undefined }).name).toBe(`test-plan-41-report-${SAMPLE_TODAY}.docx`)
    expect(file("workbook", { readAt: "not a time" }).name).toBe(`test-plan-41-workbook-${SAMPLE_TODAY}.xlsx`)
  })
})

describe("an exported file", () => {
  it("is the Word report of the plan, exported by the viewer with this version", () => {
    const r = reportOf(o, VIEW, VERSION, "Reviewer B")
    const got = file("report")
    expect(got.type).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
    expect(got.bytes).toEqual(wordDocument(r.cover, r.blocks, { title: r.title, header: r.header, created: CREATED }))
    const xml = entry(unzip(got.bytes), "word/document.xml")
    expect(xml).toContain("Reviewer B")
    expect(xml).toContain(VERSION)
  })

  it("is the Excel workbook of the plan, made by this version", () => {
    const got = file("workbook")
    expect(got.type).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    expect(got.bytes).toEqual(workbook(sheetsOf(o, VIEW, VERSION), { title: "Test plan workbook for plan 41", created: CREATED }))
    expect(entry(unzip(got.bytes), "xl/workbook.xml")).toContain('name="Summary"')
  })

  it("names no one as the exporter when the page cannot tell who the viewer is", () => {
    const xml = entry(unzip(file("report", { viewer: "" }).bytes), "word/document.xml")
    expect(xml).not.toContain("Reviewer B")
    expect(xml).toContain("Not known")
  })
})
