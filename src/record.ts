// The record of a plan's exit criteria and sign-offs: the entries the page adds to the Discussion of
// the plan's work item, read back from its comments. Azure DevOps sets the account that made each
// comment and when, and project security guards it, so the record decides the criteria and the
// sign-offs. Extension storage decides nothing: a stored document that no entry backs is named as not
// on the record. Pure: no SDK, no DOM, no clock.

import { DEFAULT_SETTINGS, readCriterion, readPlanSettings, ruleWords, type CriteriaCount, type Criterion, type PlanSettings } from "./gonogo"
import { passPercent, type Counts } from "./model"
import { reviewWords, type Waiting } from "./review"
import { realDay, type RoundDates, type RoundWindow } from "./rounds"
import { readSignoffs, type Decision, type EntryChange, type Signoff, type Standing } from "./signoff"
import { countsWords, criteriaWords, DECISION_WORDS, passWords } from "./words"

// One comment in the Discussion of the plan's work item, as first written.
export interface RecordEntry {
  // The comment's id. Azure DevOps gives each comment a larger id than the one before.
  id: number
  // When Azure DevOps made the comment, as an ISO 8601 time.
  at: string
  // The account that made it, as Azure DevOps names it, with its id and sign-in name when it gives them.
  by: string
  byId?: string
  byLogin?: string
  html: string
  // Set when someone edited or deleted the comment after it was made.
  changed?: EntryChange
}

// What a sign-off entry says. The name is the one typed in it, which the page does not trust.
export interface SignoffEntry {
  // Whether the plan met its exit criteria then.
  verdict: Signoff["verdict"]
  // What the person decided and the criteria not met then, or left out of an entry made before the page
  // asked for a decision.
  decision?: Decision
  criteria?: CriteriaCount
  typedName: string
  role: string
  counts: Counts
  passPercent: number
  review?: Waiting
  note: string
}

// What a withdrawal entry says. The name is the one typed in it, which the page does not trust.
export interface WithdrawalEntry {
  typedName: string
  reason: string
}

// A sign-off on the record, named and timed by the comment that holds it, with the later comment that
// replaced or withdrew it, if any.
export type RecordSignoff = Signoff & Standing & { id: number; typedName: string }

export interface PlanRecord {
  // The criteria of the latest change, or the defaults when there is none or it cannot be read. The
  // defaults then only start the editor: the page gives no verdict by them.
  settings: PlanSettings
  // The comment that holds the latest change to the criteria, or null when there is none.
  criteriaId: number | null
  // Whether the latest change to the criteria cannot be read, so the page gives no verdict.
  criteriaUnread: boolean
  // Every change to the criteria the page can read, oldest first.
  history: PlanSettings[]
  // Every sign-off the page can read, oldest first, including those replaced or withdrawn.
  signoffs: RecordSignoff[]
  // The round dates of the plan owner's latest entry for them, or null when there is none, it clears
  // them or it cannot be read.
  roundDates: RoundDates | null
  // The comment that holds the plan owner's latest entry for round dates, or null when there is none.
  roundDatesId: number | null
  // Whether that entry cannot be read, so no run falls in a round by date.
  roundDatesUnread: boolean
  // Each thing on the record the page cannot read, as one sentence.
  problems: string[]
}

const CRITERIA_OPENING = /^(?:Test )?Plan Overview exit criteria changed\.$/
const SIGNOFF_OPENING = /^(?:Test )?Plan Overview sign-off: (Go|No go)\.$/
const WITHDRAWAL_OPENING = "Test Plan Overview sign-off withdrawn."
const ROUND_DATES_OPENING = "Test Plan Overview round dates changed."
const ROUND_DATES_NONE = "The plan's rounds have no dates."
const ROUND_DATES_ZONE = /^Each round runs from its first to its last whole day in (.+)\.$/
const ROUND_DATES_LINE = /^Round (\d+): (\d{4}-\d{2}-\d{2}) to (\d{4}-\d{2}-\d{2})\.$/
const INTRO = "The plan is a Go when every criterion is met:"
const RETEST = /^A Bug in (.+) puts its failed or blocked cases in the retest queue\.$/s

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

const RULES: { pattern: RegExp; make: (m: RegExpExecArray) => unknown }[] = [
  { pattern: /^Every Bug of severity 1(?: to (\d+))?(, or with no severity,)? is Closed\.$/, make: m => ({ kind: "openBugs", maxSeverity: Number(m[1] ?? 1), noSeverityHolds: m[2] ? true : undefined }) },
  { pattern: /^At least (\d+(?:\.\d+)?)% of the points pass\.$/, make: m => ({ kind: "passRate", atLeast: Number(m[1]) }) },
  { pattern: /^(?:No point fails|At most (\d+) points? fails?)\.$/, make: m => ({ kind: "failed", atMost: Number(m[1] ?? 0) }) },
  { pattern: /^(?:No point is blocked|At most (\d+) points? (?:is|are) blocked)\.$/, make: m => ({ kind: "blocked", atMost: Number(m[1] ?? 0) }) },
  { pattern: /^(?:Every point has run|At most (\d+) points? (?:is|are) not run)\.$/, make: m => ({ kind: "notRun", atMost: Number(m[1] ?? 0) }) },
  { pattern: /^(?:No outcome waits for review|At most (\d+) outcomes? waits? for review)\.$/, make: m => ({ kind: "waiting", atMost: Number(m[1] ?? 0) }) },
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

const DECISION = /^Decision: (?:Go|No go), with (?:(\d+) of (\d+) exit criteri(?:a|on) not met|(?:all|the) (\d+) exit criteri(?:a|on) met)\.$/

// The criteria not met that a decision line gives, only when the page words it the same way and it
// repeats the decision the entry opens with.
function criteriaOf(text: string, decision: Decision): CriteriaCount | null {
  const m = DECISION.exec(text)
  if (!m) return null
  const c: CriteriaCount = m[3] === undefined ? { unmet: Number(m[1]), of: Number(m[2]) } : { unmet: 0, of: Number(m[3]) }
  return c.unmet <= c.of && text === `Decision: ${DECISION_WORDS[decision]}, with ${criteriaWords(c)}.` ? c : null
}

// What a sign-off entry says, or null when it is not one or the page cannot read it. The opening of an
// entry with a decision line is what the person decided, and that of one without is the page's own
// verdict on the criteria, which is no decision.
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
  const opened: Decision = opening[1] === "Go" ? "go" : "noGo"
  const criteria = rest.length ? criteriaOf(rest[0], opened) : null
  if (criteria) rest.shift()
  const review = rest.length ? reviewOf(rest[0]) : null
  if (review) rest.shift()
  const note = rest.length && rest[0].startsWith("Note: ") ? rest.shift()!.slice("Note: ".length) : ""
  if (rest.length) return null
  return {
    verdict: criteria ? (criteria.unmet === 0 ? "go" : "noGo") : opened, ...(criteria ? { decision: opened, criteria } : {}), typedName: signer[1], role: signer[2], counts, passPercent: percent,
    ...(review ? { review } : {}), note,
  }
}

// When 1.3.0 went public, the first version to record the outcomes waiting for review at sign-off.
// From it on, an entry leaves out its review line only when no outcome waits, so a sign-off made since
// with no review line recorded that none waited, and one made before recorded nothing.
const REVIEW_LINE_SINCE = Date.parse("2026-12-06T06:25:00Z")

// The outcomes a sign-off entry made at this time records as waiting, or undefined when it records none.
const reviewAt = (s: SignoffEntry, at: string): Waiting | undefined =>
  s.review ?? (Date.parse(at) >= REVIEW_LINE_SINCE ? { waiting: 0, of: s.counts.passed + s.counts.failed + s.counts.blocked, passed: 0, failed: 0, blocked: 0 } : undefined)

// ---- An entry that withdraws a sign-off ----

// What a withdrawal entry says, or null when it is not one or the page cannot read it.
export function readWithdrawalEntry(blocks: readonly string[]): WithdrawalEntry | null {
  const who = /^(.+?) withdrew their sign-off\.$/s.exec(blocks[1] ?? "")
  const reason = blocks[2]?.startsWith("Reason: ") ? blocks[2].slice("Reason: ".length) : null
  if (blocks[0] !== WITHDRAWAL_OPENING || !who || reason === null || blocks.length > 3) return null
  return { typedName: who[1], reason }
}

// ---- An entry for round dates ----

// Whether the browser knows this time zone.
function knownZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone })
    return true
  } catch {
    return false
  }
}

// The round dates an entry records, or null when it is not such an entry or the page cannot read it.
// The rounds run 1, 2, 3 in order, each from a real first day to a real last day no earlier, and each
// starts after the round before it ends. An entry that clears the dates reads as no rounds.
export function readRoundDatesEntry(blocks: readonly string[]): RoundDates | null {
  if (blocks[0] !== ROUND_DATES_OPENING) return null
  if (blocks.length === 2 && blocks[1] === ROUND_DATES_NONE) return { timeZone: "", windows: [] }
  const zone = ROUND_DATES_ZONE.exec(blocks[1] ?? "")
  const lines = blocks.slice(2)
  if (!zone || !knownZone(zone[1]) || !lines.length) return null
  const windows: RoundWindow[] = []
  for (const line of lines) {
    const m = ROUND_DATES_LINE.exec(line)
    if (!m || Number(m[1]) !== windows.length + 1 || !realDay(m[2]) || !realDay(m[3]) || m[2] > m[3]) return null
    const before = windows[windows.length - 1]
    if (before && m[2] <= before.last) return null
    windows.push({ round: Number(m[1]), first: m[2], last: m[3] })
  }
  return { timeZone: zone[1], windows }
}

// ---- The record ----

// The sign-off of this account that stands: made before, and neither replaced nor withdrawn since.
const standingOf = (signoffs: RecordSignoff[], byId: string | undefined) =>
  byId ? signoffs.filter(s => s.byId === byId && !s.replaced && !s.withdrawn) : []

// What a later change to an entry's comment did, in a sentence that ends the problem it makes.
export const changeWords = (c: EntryChange) =>
  `was ${c.deleted ? "deleted from the Discussion" : "edited"} later by ${c.by || "someone"}, so the page reads it as first written.`

// The criteria and sign-offs on the record, read from the entries oldest first. The latest change to
// the criteria decides them. When it cannot be read, no earlier change and not the defaults may stand
// in for it, since it may be the one that made them stricter, so the page gives no verdict until
// someone saves the criteria again; the settings are then the defaults, the project's own when the page
// gives them, to start the editor. An entry counts only as made by the account Azure DevOps names for
// its comment: a sign-off or withdrawal with no account id counts for nothing, and a change to the
// criteria with none cannot be read. A sign-off replaces the earlier one of the same account that
// stands, and a withdrawal withdraws it, by that account id, never by the name typed in the entry. An
// entry edited or deleted since counts as first written, and the page says so. Round dates count only
// when the plan's owner, by the account id the page gives, recorded them; the latest such entry decides
// them, and when it cannot be read no earlier one stands in.
export function readRecord(entries: readonly RecordEntry[], defaults: PlanSettings = DEFAULT_SETTINGS, ownerId?: string): PlanRecord {
  const history: PlanSettings[] = []
  const signoffs: RecordSignoff[] = []
  const problems: string[] = []
  let latest: { id: number; settings: PlanSettings | null } | null = null
  let rounds: { id: number; dates: RoundDates | null } | null = null
  for (const e of [...entries].sort((a, b) => a.id - b.id)) {
    const blocks = entryBlocks(e.html)
    const who = e.by || "someone"
    if (CRITERIA_OPENING.test(blocks[0] ?? "")) {
      const settings = e.byId ? readCriteriaEntry(blocks) : null
      if (!e.byId) problems.push(`Azure DevOps names no account for the change to the exit criteria that ${who} made on the plan's work item, so the page cannot read it.`)
      if (settings) history.push(settings)
      if (settings && e.changed) problems.push(`The change to the exit criteria that ${who} made ${changeWords(e.changed)}`)
      latest = { id: e.id, settings }
    } else if (SIGNOFF_OPENING.test(blocks[0] ?? "")) {
      const s = readSignoffEntry(blocks)
      if (!s) {
        problems.push(`The sign-off that ${who} made on the plan's work item cannot be read, so it is left out.`)
        continue
      }
      if (!e.byId) {
        problems.push(`Azure DevOps names no account for the sign-off that ${who} made on the plan's work item, so it is left out.`)
        continue
      }
      if (e.changed) problems.push(`The sign-off that ${who} made ${changeWords(e.changed)}`)
      for (const earlier of standingOf(signoffs, e.byId)) earlier.replaced = { id: e.id, at: e.at }
      const review = reviewAt(s, e.at)
      signoffs.push({
        name: e.by, role: s.role, at: e.at, verdict: s.verdict, ...(s.decision && s.criteria ? { decision: s.decision, criteria: s.criteria } : {}),
        counts: s.counts, passPercent: s.passPercent,
        ...(review ? { review } : {}), note: s.note, id: e.id, typedName: s.typedName,
        byId: e.byId, ...(e.byLogin ? { byLogin: e.byLogin } : {}), ...(e.changed ? { changed: e.changed } : {}),
      })
    } else if (blocks[0] === WITHDRAWAL_OPENING) {
      const w = readWithdrawalEntry(blocks)
      if (!w) {
        problems.push(`The withdrawal that ${who} made on the plan's work item cannot be read, so it is left out.`)
        continue
      }
      if (!e.byId) {
        problems.push(`Azure DevOps names no account for the withdrawal that ${who} made on the plan's work item, so it is left out.`)
        continue
      }
      if (e.changed) problems.push(`The withdrawal that ${who} made ${changeWords(e.changed)}`)
      const standing = standingOf(signoffs, e.byId)
      if (!standing.length) problems.push(`The withdrawal that ${who} made on the plan's work item changes nothing, since they have no sign-off that stands.`)
      else for (const s of standing) s.withdrawn = { id: e.id, at: e.at, reason: w.reason }
    } else if (blocks[0] === ROUND_DATES_OPENING) {
      if (!e.byId) {
        problems.push(`Azure DevOps names no account for the round dates that ${who} recorded on the plan's work item, so they are left out.`)
        continue
      }
      if (!ownerId) {
        problems.push(`The page does not know the plan's owner, so the round dates that ${who} recorded on the plan's work item are left out.`)
        continue
      }
      if (e.byId !== ownerId) {
        problems.push(`The round dates that ${who} recorded on the plan's work item are left out, since only the plan's owner records them.`)
        continue
      }
      const dates = readRoundDatesEntry(blocks)
      if (dates && e.changed) problems.push(`The round dates entry that ${who} made ${changeWords(e.changed)}`)
      rounds = { id: e.id, dates }
    }
  }
  const roundDatesUnread = !!rounds && !rounds.dates
  if (roundDatesUnread) problems.push(ROUND_DATES_UNREAD)
  return {
    settings: latest?.settings ?? defaults, criteriaId: latest?.id ?? null, criteriaUnread: !!latest && !latest.settings, history, signoffs,
    roundDates: rounds?.dates?.windows.length ? rounds.dates : null, roundDatesId: rounds?.id ?? null, roundDatesUnread, problems,
  }
}

export const ROUND_DATES_UNREAD = "The latest round dates the plan's owner recorded cannot be read, so no run falls in a round by date until the owner saves them again."

export const CRITERIA_UNREAD = "The latest change to the exit criteria on the plan's work item cannot be read, so the page shows no verdict until someone saves the criteria again."
export const RECORD_UNREAD = "The record of the plan's work item could not be read, so no verdict and no sign-off show until it can be read."

// Why the page gives no verdict on this record, or null when it gives one. The entries are null when
// the record could not be read.
export const verdictWithheld = (entries: readonly RecordEntry[] | null, record: PlanRecord): string | null =>
  !entries ? RECORD_UNREAD : record.criteriaUnread ? CRITERIA_UNREAD : null

// The time as an ISO 8601 string, or null. Azure DevOps dates a time it does not know 9999.
function timeOf(value: unknown): string | null {
  const time = value instanceof Date ? value : typeof value === "string" ? new Date(value) : null
  return time && !Number.isNaN(time.getTime()) && time.getUTCFullYear() < 9999 ? time.toISOString() : null
}

type Who = { by: string; byId?: string; byLogin?: string }

// A person from an identity, or from "Name <address>": their name, and the id and sign-in name of their
// account when the value gives them; or null with no name.
function whoOf(value: unknown): Who | null {
  if (typeof value === "string") {
    const name = value.replace(/\s*<[^>]*>\s*$/, "").trim()
    const login = /<([^<>]+)>\s*$/.exec(value)?.[1].trim()
    return name ? { by: name, ...(login ? { byLogin: login } : {}) } : null
  }
  if (!value || typeof value !== "object") return null
  const { displayName, id, uniqueName } = value as { displayName?: unknown; id?: unknown; uniqueName?: unknown }
  if (typeof displayName !== "string" || !displayName.trim()) return null
  return {
    by: displayName.trim(),
    ...(typeof id === "string" && id.trim() ? { byId: id.trim() } : {}),
    ...(typeof uniqueName === "string" && uniqueName.trim() ? { byLogin: uniqueName.trim() } : {}),
  }
}

type Comment = {
  id?: unknown; version?: unknown; isDeleted?: unknown; text?: unknown
  createdBy?: unknown; createdDate?: unknown; modifiedBy?: unknown; modifiedDate?: unknown
}

const asComment = (value: unknown): Comment | null => value && typeof value === "object" ? value as Comment : null

// Whether a comment was edited or deleted after it was made, so the page must read its versions to
// know what it first said.
export const needsVersions = (value: unknown): boolean => {
  const c = asComment(value)
  return !!c && typeof c.id === "number" && ((typeof c.version === "number" && c.version > 1) || c.isDeleted === true)
}

// The text the author of a comment or of one of its versions wrote, whatever its format. The page
// writes every entry as HTML. A comment in Markdown is read by its source, never by the markup Azure
// DevOps renders from it, which the list leaves empty, and an edit may change a comment's format.
const markupOf = (c: Comment): string | null => typeof c.text === "string" ? c.text : null

// The markup a changed comment was first written with, from its versions as Azure DevOps lists them.
// Throws when they do not hold it, since the comment may have been an entry.
function firstWritten(id: number, versions: unknown): string {
  const list = Array.isArray(versions) ? versions : asComment(versions) && Array.isArray((versions as { value?: unknown }).value) ? (versions as { value: unknown[] }).value : []
  const first = list.map(asComment).find(v => v?.version === 1)
  const html = first && first.isDeleted !== true ? markupOf(first) : null
  if (html === null) throw new Error(`Comment ${id} on the plan's work item was changed, and the page cannot read it as first written.`)
  return html
}

// The entries in the comments of a plan's work item, oldest first: each comment as first written, with
// the account that made it and when, as Azure DevOps recorded them. The versions hold, by comment id,
// those of each comment edited or deleted since it was made. Never the account a comment claims to be
// made for, which whoever made it may set. A comment first written empty is no entry. Throws when it
// cannot read a comment, so the page reads the record as one it could not read.
export function entriesOf(comments: readonly unknown[], versions: ReadonlyMap<number, unknown>): RecordEntry[] {
  const entries: RecordEntry[] = []
  for (const value of comments) {
    const c = asComment(value)
    if (!c) continue
    if (typeof c.id !== "number") throw new Error("A comment on the plan's work item cannot be read.")
    const changed = needsVersions(c)
    const html = changed ? firstWritten(c.id, versions.get(c.id)) : markupOf(c)
    if (html === null || !html.trim()) continue
    entries.push({
      id: c.id,
      at: timeOf(c.createdDate) ?? "",
      ...(whoOf(c.createdBy) ?? { by: "" }),
      html,
      ...(changed ? { changed: { deleted: c.isDeleted === true, by: whoOf(c.modifiedBy)?.by ?? "", at: timeOf(c.modifiedDate) ?? "" } } : {}),
    })
  }
  return entries.sort((a, b) => a.id - b.id)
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
