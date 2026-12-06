// The sign-off record of a plan: who signed off, when, at what verdict, on what counts and with how
// many outcomes waiting for review. Saved once per plan in the extension's data storage. Pure: no SDK,
// no DOM, no clock.

import type { GoNoGo } from "./gonogo"
import { passPercent, type Counts } from "./model"
import type { Waiting } from "./review"

export interface Signoff {
  name: string
  role: string
  // When it was made, as an ISO 8601 time.
  at: string
  verdict: GoNoGo["verdict"]
  counts: Counts
  passPercent: number
  // The outcomes waiting for review when it was made. A sign-off saved before 1.3.0 has none.
  review?: Waiting
  note: string
}

// The saved record. It may hold a sign-off this page cannot read, which it keeps as it is.
export interface SignoffRecord {
  version: 1
  signoffs: unknown[]
}

export const MAX_ROLE = 100
export const MAX_NOTE = 1000

// A sign-off from the form, or the problems that stop it.
export function makeSignoff(
  input: { name: string; role: string; note: string },
  at: string,
  verdict: GoNoGo["verdict"],
  counts: Counts,
  review: Waiting,
): { signoff: Signoff | null; problems: string[] } {
  const name = input.name.trim()
  const role = input.role.trim()
  const note = input.note.trim()
  const problems: string[] = []
  if (!name) problems.push("The page could not tell who you are, so it cannot record a sign-off.")
  if (!role) problems.push("Give your role.")
  if (role.length > MAX_ROLE) problems.push(`Keep the role to ${MAX_ROLE} characters.`)
  if (note.length > MAX_NOTE) problems.push(`Keep the note to ${MAX_NOTE} characters.`)
  if (problems.length) return { signoff: null, problems }
  return { signoff: { name, role, at, verdict, counts: { ...counts }, passPercent: passPercent(counts), review: { ...review }, note }, problems }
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

// The saved record with the sign-off added at its end, keeping every saved item as it is, or null
// when the record is from a newer version of the page and must not be written over.
export function addSignoff(saved: unknown, signoff: Signoff): SignoffRecord | null {
  const r = saved && typeof saved === "object" ? (saved as Record<string, unknown>) : {}
  if (typeof r.version === "number" && r.version > 1) return null
  return { version: 1, signoffs: [...(Array.isArray(r.signoffs) ? r.signoffs : []), signoff] }
}
