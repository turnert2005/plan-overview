// A sign-off of a plan: who signed off, when, whether they decided Go or No go, how many exit criteria
// the plan did not meet then, on what counts and with how many outcomes waiting for review. The plan's work item keeps each one (src/record.ts). Versions before 2.0
// also kept them in the extension's data storage, which the page now only reads. Pure: no SDK, no DOM,
// no clock.

import type { CriteriaCount, GoNoGo } from "./gonogo"
import { passPercent, type Counts } from "./model"
import type { Waiting } from "./review"

// What a person decided: that the release goes ahead, or that it does not.
export type Decision = "go" | "noGo"

export interface Signoff {
  name: string
  role: string
  // When it was made, as an ISO 8601 time.
  at: string
  // Whether the plan met its exit criteria then.
  verdict: GoNoGo["verdict"]
  // What the person decided, and how many exit criteria the plan did not meet then. A sign-off made
  // before the page asked for a decision has neither, and the page never guesses one from its verdict.
  decision?: Decision
  criteria?: CriteriaCount
  counts: Counts
  passPercent: number
  // The outcomes waiting for review when it was made. A sign-off saved before 1.3.0 has none.
  review?: Waiting
  note: string
}

export const MAX_ROLE = 100
export const MAX_NOTE = 1000

// A sign-off that records a decision, as every new one does.
export type DecidedSignoff = Signoff & { decision: Decision; criteria: CriteriaCount }

// A sign-off from the form, or the problems that stop it. The count of the criteria is null while the
// page shows no verdict on them.
export function makeSignoff(
  input: { name: string; role: string; note: string; decision?: Decision },
  at: string,
  criteria: CriteriaCount | null,
  counts: Counts,
  review: Waiting,
): { signoff: DecidedSignoff | null; problems: string[] } {
  if (criteria === null) return { signoff: null, problems: ["The page shows no verdict, so it cannot record a sign-off."] }
  const name = input.name.trim()
  const role = input.role.trim()
  const note = input.note.trim()
  const problems: string[] = []
  if (!name) problems.push("The page could not tell who you are, so it cannot record a sign-off.")
  if (!input.decision) problems.push("Choose Go or No go.")
  if (!role) problems.push("Give your role.")
  if (role.length > MAX_ROLE) problems.push(`Keep the role to ${MAX_ROLE} characters.`)
  if (note.length > MAX_NOTE) problems.push(`Keep the note to ${MAX_NOTE} characters.`)
  if (problems.length || !input.decision) return { signoff: null, problems }
  const verdict = criteria.unmet === 0 ? "go" : "noGo"
  return { signoff: { name, role, at, verdict, decision: input.decision, criteria: { ...criteria }, counts: { ...counts }, passPercent: passPercent(counts), review: { ...review }, note }, problems }
}

// Who withdraws their sign-off, and why.
export interface Withdrawal {
  name: string
  reason: string
}

// A withdrawal from the form, or the problems that stop it.
export function makeWithdrawal(input: { name: string; reason: string }): { withdrawal: Withdrawal | null; problems: string[] } {
  const name = input.name.trim()
  const reason = input.reason.trim()
  const problems: string[] = []
  if (!name) problems.push("The page could not tell who you are, so it cannot withdraw a sign-off.")
  if (!reason) problems.push("Say why you withdraw it.")
  if (reason.length > MAX_NOTE) problems.push(`Keep the reason to ${MAX_NOTE} characters.`)
  if (problems.length) return { withdrawal: null, problems }
  return { withdrawal: { name, reason }, problems }
}

// A comment on the plan's work item that someone edited or deleted after it was made: whether it was
// deleted, and who last changed it and when, as Azure DevOps recorded them.
export interface EntryChange {
  deleted: boolean
  by: string
  at: string
}

// Where a sign-off read from the plan's work item stands: the comment that holds it, the account that
// made it, the later comment that replaced or withdrew it, if any, and whether someone changed its
// comment since. Sign-offs kept by versions before 2.0 have none of these.
export interface Standing {
  id?: number
  // The id and the sign-in name of the account that made it, as Azure DevOps recorded them.
  byId?: string
  byLogin?: string
  replaced?: { id: number; at: string }
  withdrawn?: { id: number; at: string; reason: string }
  changed?: EntryChange
}

// Whether the viewer made this sign-off: the same account id, or the same sign-in name. It only decides
// what the page offers; the record decides by the account ids Azure DevOps writes on each comment.
export function madeBy(s: Standing, viewerId?: string, viewerLogin?: string): boolean {
  if (s.byId && viewerId && s.byId === viewerId) return true
  return !!s.byLogin && !!viewerLogin && s.byLogin.toLowerCase() === viewerLogin.toLowerCase()
}

// Whether a sign-off stands: neither replaced nor withdrawn since.
export const stands = (s: Standing): boolean => !s.replaced && !s.withdrawn

// What the people who signed off decided, by the sign-offs that stand: each who decided Go and each who
// decided No go, the latest first, and those whose sign-off records no decision.
export interface PlanDecision {
  // No go while anyone's No go stands, whoever decided Go and when, so it takes the person who decided
  // No go to change or withdraw it; else Go when anyone decided it; else null.
  decision: Decision | null
  go: (Signoff & Standing)[]
  noGo: (Signoff & Standing)[]
  undecided: (Signoff & Standing)[]
}

export function planDecision(signoffs: readonly (Signoff & Standing)[]): PlanDecision {
  const standing = signoffs.filter(stands).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  const go = standing.filter(s => s.decision === "go")
  const noGo = standing.filter(s => s.decision === "noGo")
  return { decision: noGo.length ? "noGo" : go.length ? "go" : null, go, noGo, undecided: standing.filter(s => !s.decision) }
}

const COUNT_KEYS = ["passed", "failed", "blocked", "notRun", "notApplicable", "total"] as const

const isCount = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0

function readCounts(raw: unknown): Counts | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  return COUNT_KEYS.every(k => isCount(r[k])) ? (Object.fromEntries(COUNT_KEYS.map(k => [k, r[k]])) as unknown as Counts) : null
}

const REVIEW_KEYS = ["waiting", "of", "passed", "failed", "blocked"] as const

// The outcomes waiting for review, undefined when none were saved, or null when they cannot be read.
function readReview(raw: unknown): Waiting | undefined | null {
  if (raw === undefined || raw === null) return undefined
  if (typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  if (!REVIEW_KEYS.every(k => isCount(r[k]))) return null
  const w = Object.fromEntries(REVIEW_KEYS.map(k => [k, r[k]])) as unknown as Waiting
  return w.waiting === w.passed + w.failed + w.blocked && w.waiting <= w.of ? w : null
}

// The time as an ISO 8601 string. A save hands the time back as a Date, a read as the saved string.
function readTime(raw: unknown): string | null {
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw.toISOString()
  return typeof raw === "string" && /^\d{4}-\d{2}-\d{2}T/.test(raw) && !Number.isNaN(Date.parse(raw)) ? raw : null
}

function readSignoff(raw: unknown): Signoff | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  const counts = readCounts(r.counts)
  const at = readTime(r.at)
  const review = readReview(r.review)
  const ok =
    typeof r.name === "string" && r.name.trim() !== "" &&
    typeof r.role === "string" &&
    at !== null &&
    (r.verdict === "go" || r.verdict === "noGo") &&
    counts !== null &&
    isCount(r.passPercent) && (r.passPercent as number) <= 100 &&
    review !== null &&
    typeof r.note === "string"
  if (!ok) return null
  return {
    name: r.name as string, role: r.role as string, at: at!, verdict: r.verdict as Signoff["verdict"], counts: counts!, passPercent: r.passPercent as number,
    ...(review ? { review } : {}), note: r.note as string,
  }
}

// The sign-offs of a saved record, leaving out any it cannot read, with a problem for each.
export function readSignoffs(raw: unknown): { signoffs: Signoff[]; problems: string[] } {
  if (raw === null || raw === undefined) return { signoffs: [], problems: [] }
  if (typeof raw !== "object") return { signoffs: [], problems: ["The saved sign-offs cannot be read."] }
  const r = raw as Record<string, unknown>
  if (typeof r.version === "number" && r.version > 1) return { signoffs: [], problems: ["The saved sign-offs are from a newer version of this page."] }
  if (!Array.isArray(r.signoffs)) return { signoffs: [], problems: ["The saved sign-offs cannot be read."] }
  const signoffs: Signoff[] = []
  const problems: string[] = []
  r.signoffs.forEach((item, i) => {
    const signoff = readSignoff(item)
    if (signoff) signoffs.push(signoff)
    else problems.push(`Sign-off ${i + 1} cannot be read, so it is left out.`)
  })
  return { signoffs, problems }
}
