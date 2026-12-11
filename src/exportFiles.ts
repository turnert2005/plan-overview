// The two files the page exports, the Word report and the Excel workbook of the plan as the page last
// read it: each file's name, its type and its bytes. The name carries the plan's id and the day the page
// read the plan on the viewer's clock. Pure: no SDK, no DOM, no clock; the caller gives when it was made.
import { wordDocument } from "./docx"
import type { Overview } from "./overview"
import type { PageView } from "./render"
import { reportOf } from "./report"
import { sheetsOf } from "./sheets"
import { dayIn } from "./words"
import { workbook } from "./xlsx"

export type ExportKind = "report" | "workbook"

export interface ExportFile {
  name: string
  type: string
  bytes: Uint8Array<ArrayBuffer>
}

const KINDS: Record<ExportKind, { extension: string; type: string }> = {
  report: { extension: "docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  workbook: { extension: "xlsx", type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
}

// "test-plan-41-report-2026-12-03.docx": the plan's id, what the file is and the day, as yyyy-mm-dd.
export const exportName = (kind: ExportKind, planId: number, day: string) => `test-plan-${planId}-${kind}-${day}.${KINDS[kind].extension}`

// The day the page read the plan on the viewer's clock, or today when the page cannot tell.
function dayRead(v: PageView): string {
  const time = Date.parse(v.readAt ?? "")
  return Number.isFinite(time) ? dayIn(time, v.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone) : v.today
}

// The file of the kind given, made by the version given at the time given, and exported by the viewer.
export function exportFile(kind: ExportKind, o: Overview, v: PageView, version: string, created: Date): ExportFile {
  const id = o.facts.plan.id
  let bytes: Uint8Array<ArrayBuffer>
  if (kind === "report") {
    const r = reportOf(o, v, version, v.viewer)
    bytes = wordDocument(r.cover, r.blocks, { title: r.title, header: r.header, created })
  } else {
    bytes = workbook(sheetsOf(o, v, version), { title: `Test plan workbook for plan ${id}`, created })
  }
  return { name: exportName(kind, id, dayRead(v)), type: KINDS[kind].type, bytes }
}
