// The record of a plan's exit criteria and sign-offs: the entries the page adds to the Discussion of
// the plan's work item, read back. Azure DevOps sets who made each entry and when, and project security
// guards it, so the record decides the criteria and the sign-offs. Extension storage decides nothing:
// a stored document that no entry backs is named as not on the record. Pure: no SDK, no DOM, no clock.

import { DEFAULT_SETTINGS, goNoGo, readCriterion, readPlanSettings, type Criterion, type PlanSettings } from "./gonogo"
import { passPercent, type Counts } from "./model"
import { reviewWords, type Waiting } from "./review"
import { readSignoffs, type Signoff } from "./signoff"
import { countsWords, passWords } from "./words"

// One revision of the plan's work item that added a comment to its Discussion.
export interface RecordEntry {
  rev: number
  // When Azure DevOps made the revision, as an ISO 8601 time.
  at: string
  // Who made it, as Azure DevOps names them.
  by: string
  html: string
}

// What a sign-off entry says. The name is the one typed in it, which the page does not trust.
export interface SignoffEntry {
  verdict: Signoff["verdict"]
  typedName: string
  role: string
  counts: Counts
  passPercent: number
  review?: Waiting
  note: string
}

// A sign-off on the record, named and timed by the revision that holds it.
export type RecordSignoff = Signoff & { rev: number; typedName: string }

export interface PlanRecord {
  // The criteria of the latest change, or the defaults when there is none or it cannot be read.
  settings: PlanSettings
  // The revision of the latest change to the criteria, or null when there is none.
  criteriaRev: number | null
  // Every change to the criteria the page can read, oldest first.
  history: PlanSettings[]
  // Every sign-off the page can read, oldest first.
  signoffs: RecordSignoff[]
  // Each thing on the record the page cannot read, as one sentence.
  problems: string[]
}

const CRITERIA_OPENING = /^(?:Test )?Plan Overview exit criteria changed\.$/
const SIGNOFF_OPENING = /^(?:Test )?Plan Overview sign-off: (Go|No go)\.$/
const INTRO = "The plan is a Go when every criterion is met:"
const RETEST = /^A Bug in (.+) puts its failed or blocked cases in the retest queue\.$/s
const NO_POINTS: Counts = { passed: 0, failed: 0, blocked: 0, notRun: 0, notApplicable: 0, total: 0 }

// ---- The text of an entry ----

const BLOCK = /<\/?(?:p|div|li|ul|ol|h[1-6]|blockquote|pre|table|thead|tbody|tr|td|th)\b[^>]*>/gi
const BREAK = /<br\b[^>]*>/gi
const TAG = /<[^>]*>/g
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }

// Each character reference read once, so "&amp;lt;" stays the text "&lt;".
function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, ref: string) => {
    if (ref[0] !== "#") return NAMED[ref.toLowerCase()] ?? whole
    const code = ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10)
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
  })
}

// Text as the page compares it: runs of spaces as one, each line trimmed, and plain line breaks.
function plain(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/[ \t\u00a0]+/g, " ").split("\n").map(line => line.trim()).join("\n").trim()
}

// The text of each paragraph, division and list item of an entry, with a line break where the entry has
// one, whatever markup Azure DevOps keeps when it cleans the comment.
export function entryBlocks(html: string): string[] {
  return html.replace(/\s+/g, " ").replace(BREAK, "\n").split(BLOCK).map(block => plain(decode(block.replace(TAG, "")))).filter(Boolean)
}

// ---- An entry for a change to the exit criteria ----

// The words of one criterion, as the go/no-go and the entry give them.
const ruleWords = (criterion: Criterion) => goNoGo({ version: 1, criteria: [criterion], readyForRetest: "" }, NO_POINTS, []).criteria[0].rule

const RULES: { pattern: RegExp; make: (m: RegExpExecArray) => unknown }[] = [
  { pattern: /^Every Bug of severity 1(?: to (\d+))?(, or with no severity,)? is Closed\.$/, make: m => ({ kind: "openBugs", maxSeverity: Number(m[1] ?? 1), noSeverityHolds: m[2] ? true : undefined }) },
  { pattern: /^At least (\d+(?:\.\d+)?)% of the points pass\.$/, make: m => ({ kind: "passRate", atLeast: Number(m[1]) }) },
  { pattern: /^(?:No point fails|At most (\d+) points? fails?)\.$/, make: m => ({ kind: "failed", atMost: Number(m[1] ?? 0) }) },
  { pattern: /^(?:No point is blocked|At most (\d+) points? (?:is|are) blocked)\.$/, make: m => ({ kind: "blocked", atMost: Number(m[1] ?? 0) }) },
  { pattern: /^(?:Every point has run|At most (\d+) points? (?:is|are) not run)\.$/, make: m => ({ kind: "notRun", atMost: Number(m[1] ?? 0) }) },
]

// The criterion one rule states, only when the page words it the same way.
function ruleOf(text: string): Criterion | null {
  for (const { pattern, make } of RULES) {
    const m = pattern.exec(text)
    if (!m) continue
    const criterion = readCriterion(make(m))
    return typeof criterion !== "string" && ruleWords(criterion) === text ? criterion : null
  }
  return null
}

// The criteria an entry states, or null when it is not such an entry or the page cannot read it.
export function readCriteriaEntry(blocks: readonly string[]): PlanSettings | null {
  if (!CRITERIA_OPENING.test(blocks[0] ?? "") || blocks[1] !== INTRO) return null
  const retest = RETEST.exec(blocks[blocks.length - 1] ?? "")
  const rules = blocks.slice(2, -1)
  if (!retest || !rules.length) return null
  const criteria = rules.map(ruleOf)
  return criteria.every(c => c !== null) ? { version: 1, criteria: criteria as Criterion[], readyForRetest: retest[1] } : null
}

// ---- An entry for a sign-off ----

const REVIEW = /^(\d+) of (\d+) outcomes? (?:is|are) (?:waiting for review|provisional until someone reviews (?:it|them)): (.+)\.$/

// The outcomes a review line says wait, only when the page words it the same way, then or now.
function reviewOf(text: string): Waiting | null {
  const m = REVIEW.exec(text)
  if (!m) return null
  const w: Waiting = { waiting: Number(m[1]), of: Number(m[2]), passed: 0, failed: 0, blocked: 0 }
  for (const part of m[3].split(/, | and /)) {
    const n = /^(\d+) (passed|failed|blocked)$/.exec(part)
    if (!n) return null
    w[n[2] as "passed" | "failed" | "blocked"] = Number(n[1])
  }
  const now = reviewWords(w)
  const then = now.replace(/provisional until someone reviews (?:it|them)/, "waiting for review")
  return w.waiting > 0 && w.waiting <= w.of && w.waiting === w.passed + w.failed + w.blocked && (text === now || text === then) ? w : null
}

// What a sign-off entry says, or null when it is not one or the page cannot read it.
export function readSignoffEntry(blocks: readonly string[]): SignoffEntry | null {
  const opening = SIGNOFF_OPENING.exec(blocks[0] ?? "")
  const signer = /^(.+?) signed off as (.+)\.$/s.exec(blocks[1] ?? "")
  const points = /Points: (\d+) passed, (\d+) failed, (\d+) blocked, (\d+) not run(?:, (\d+) not applicable)?\.$/.exec(blocks[2] ?? "")
  if (!opening || !signer || !points) return null

  const [passed, failed, blocked, notRun, notApplicable] = points.slice(1, 6).map(n => Number(n ?? 0))
  const counts: Counts = { passed, failed, blocked, notRun, notApplicable, total: passed + failed + blocked + notRun + notApplicable }
  const percent = passPercent(counts)
  // Before 1.5.0, a share of less than one percent read as 0%.
  const line = `${passWords(counts, percent)} Points: ${countsWords(counts)}.`
  if (blocks[2] !== line && blocks[2] !== line.replace("(<1%)", "(0%)")) return null

  const rest = blocks.slice(3)
  const review = rest.length ? reviewOf(rest[0]) : null
  if (review) rest.shift()
  const note = rest.length && rest[0].startsWith("Note: ") ? rest.shift()!.slice("Note: ".length) : ""
  if (rest.length) return null
  return {
    verdict: opening[1] === "Go" ? "go" : "noGo", typedName: signer[1], role: signer[2], counts, passPercent: percent,
    ...(review ? { review } : {}), note,
  }
}

// ---- The record ----

// The criteria and sign-offs on the record. The latest change to the criteria decides them, and when
// it cannot be read the defaults apply, since an earlier change may be the one it undid.
export function readRecord(entries: readonly RecordEntry[]): PlanRecord {
  const history: PlanSettings[] = []
  const signoffs: RecordSignoff[] = []
  const problems: string[] = []
  let latest: { rev: number; settings: PlanSettings | null } | null = null
  for (const e of [...entries].sort((a, b) => a.rev - b.rev)) {
    const blocks = entryBlocks(e.html)
    if (CRITERIA_OPENING.test(blocks[0] ?? "")) {
      const settings = readCriteriaEntry(blocks)
      if (settings) history.push(settings)
      latest = { rev: e.rev, settings }
    } else if (SIGNOFF_OPENING.test(blocks[0] ?? "")) {
      const s = readSignoffEntry(blocks)
      if (!s) problems.push(`The sign-off in revision ${e.rev} of the plan's work item cannot be read, so it is left out.`)
      else signoffs.push({
        name: e.by, role: s.role, at: e.at, verdict: s.verdict, counts: s.counts, passPercent: s.passPercent,
        ...(s.review ? { review: s.review } : {}), note: s.note, rev: e.rev, typedName: s.typedName,
      })
    }
  }
  if (latest && !latest.settings) problems.unshift("The latest change to the exit criteria on the plan's work item cannot be read, so the default criteria apply.")
  return { settings: latest?.settings ?? DEFAULT_SETTINGS, criteriaRev: latest?.rev ?? null, history, signoffs, problems }
}

type FieldUpdates = Record<string, { newValue?: unknown } | undefined>

// The time as an ISO 8601 string, or null. Azure DevOps dates a revision not yet replaced 9999.
function timeOf(value: unknown): string | null {
  const time = value instanceof Date ? value : typeof value === "string" ? new Date(value) : null
  return time && !Number.isNaN(time.getTime()) && time.getUTCFullYear() < 9999 ? time.toISOString() : null
}

// A person's name from an identity, or from "Name <address>".
function nameOf(value: unknown): string | null {
  if (typeof value === "string") return value.replace(/\s*<[^>]*>\s*$/, "").trim() || null
  const name = value && typeof value === "object" ? (value as { displayName?: unknown }).displayName : null
  return typeof name === "string" && name.trim() ? name.trim() : null
}

// The entries among the updates of a plan's work item: each revision that added a comment, with the
// time Azure DevOps made it and who made it, oldest first.
export function entriesOf(updates: readonly unknown[]): RecordEntry[] {
  const entries: RecordEntry[] = []
  for (const u of updates) {
    if (!u || typeof u !== "object") continue
    const update = u as { rev?: unknown; revisedBy?: unknown; revisedDate?: unknown; fields?: FieldUpdates }
    const html = update.fields?.["System.History"]?.newValue
    if (typeof update.rev !== "number" || typeof html !== "string" || !html.trim()) continue
    entries.push({
      rev: update.rev,
      at: timeOf(update.fields?.["System.ChangedDate"]?.newValue) ?? timeOf(update.revisedDate) ?? "",
      by: nameOf(update.revisedBy) ?? nameOf(update.fields?.["System.ChangedBy"]?.newValue) ?? "",
      html,
    })
  }
  return entries.sort((a, b) => a.rev - b.rev)
}

// The entry a save just wrote, from the work item Azure DevOps returned: its revision, time and author,
// with the comment as the work item keeps it, or as sent when it returned none; or null.
export function writtenEntry(item: unknown, sent: string): RecordEntry | null {
  if (!item || typeof item !== "object") return null
  const { rev, fields } = item as { rev?: unknown; fields?: Record<string, unknown> }
  if (typeof rev !== "number") return null
  const kept = fields?.["System.History"]
  return {
    rev,
    at: timeOf(fields?.["System.ChangedDate"]) ?? "",
    by: nameOf(fields?.["System.ChangedBy"]) ?? "",
    html: typeof kept === "string" && kept.trim() ? kept : sent,
  }
}

// ---- What extension storage holds ----

const HOUR_MS = 60 * 60 * 1000

const criterionKey = (c: Criterion) =>
  JSON.stringify([c.kind, c.kind === "openBugs" ? c.maxSeverity : c.kind === "passRate" ? c.atLeast : c.atMost, c.kind === "openBugs" && c.noSeverityHolds === true])

function sameSettings(a: PlanSettings, b: PlanSettings): boolean {
  return a.readyForRetest === b.readyForRetest && a.criteria.length === b.criteria.length && a.criteria.every((c, i) => criterionKey(c) === criterionKey(b.criteria[i]))
}

function settingsBacked(record: PlanRecord, raw: unknown): boolean {
  if (raw === null || raw === undefined) return true
  const read = readPlanSettings(raw)
  return !read.problems.length && record.history.some(s => sameSettings(s, read.settings))
}

// Whether a sign-off on the record says what a stored one says, made within the hour of it.
function backs(on: RecordSignoff, stored: Signoff): boolean {
  const keys = ["passed", "failed", "blocked", "notRun", "notApplicable", "total"] as const
  return on.verdict === stored.verdict && plain(on.typedName) === plain(stored.name) && plain(on.role) === plain(stored.role) &&
    plain(on.note) === plain(stored.note) && keys.every(k => on.counts[k] === stored.counts[k]) && on.passPercent === stored.passPercent &&
    (on.review?.waiting ?? 0) === (stored.review?.waiting ?? 0) && Math.abs(Date.parse(on.at) - Date.parse(stored.at)) <= HOUR_MS
}

function signoffNotices(record: PlanRecord, raw: unknown): string[] {
  if (raw === null || raw === undefined) return []
  const r = raw as Record<string, unknown>
  if (typeof raw !== "object" || !Array.isArray(r.signoffs) || (typeof r.version === "number" && r.version > 1)) {
    return ["The sign-offs in extension storage are not on the record of the plan's work item, so they are ignored."]
  }
  const unbacked = r.signoffs.filter(item => {
    const [stored] = readSignoffs({ version: 1, signoffs: [item] }).signoffs
    return !stored || !record.signoffs.some(s => backs(s, stored))
  }).length
  if (!unbacked) return []
  return [unbacked === 1
    ? "1 sign-off in extension storage is not on the record of the plan's work item, so it is ignored."
    : `${unbacked} sign-offs in extension storage are not on the record of the plan's work item, so they are ignored.`]
}

// What the page says of the documents extension storage holds for the plan: one that no entry on the
// record backs is named, and none of them decides anything.
export function storedNotices(record: PlanRecord, storedSettings: unknown, storedSignoffs: unknown): { settings: string[]; signoffs: string[] } {
  return {
    settings: settingsBacked(record, storedSettings) ? [] : ["The exit criteria in extension storage are not on the record of the plan's work item, so they are ignored."],
    signoffs: signoffNotices(record, storedSignoffs),
  }
}
