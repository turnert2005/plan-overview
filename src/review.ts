// The outcomes that wait for review: a team that records an outcome before a person has reviewed it
// marks that in the comment of the result, and the page counts the points whose latest result carries
// the mark. The pass line still counts every outcome as Azure DevOps does. Pure: no SDK, no DOM, no
// clock.

import { latestResult, resultsByPoint, type Point, type Result } from "./model"
import { plural } from "./words"

// One point whose latest result waits for review, with the outcome it has.
export interface WaitingPoint {
  pointId: number
  suiteId: number
  caseId: number
  title: string
  configuration: string
  outcome: "passed" | "failed" | "blocked"
}

export interface Waiting {
  // The points whose latest result waits for review, and the points with an outcome to review.
  waiting: number
  of: number
  // The points waiting, by the point's own outcome.
  passed: number
  failed: number
  blocked: number
}

const MARK = "pending my review"
const VERDICT = /(?:^|\s)This outcome is the verdict of the \S.*?, pending my review\./

// A sentence ends at a full stop, a question mark or an exclamation mark followed by a space.
const sentences = (text: string): string[] => text.split(/(?<=[.!?])\s+/)

// Whether a result's comment marks its outcome as waiting for review. The rules that mark it are read
// before the ones that clear it.
export function isPendingReview(comment: string): boolean {
  const text = comment.trim()
  const [first = "", second = ""] = sentences(text)
  if (first.includes(", the verdict of the ") && text.includes(MARK)) return true
  if (VERDICT.test(text)) return true
  if (second.startsWith("Pending my review")) return true
  if (text.startsWith("Blocked, not called")) return false
  if (second.startsWith("I decided it") || second.startsWith("Decided by")) return false
  return text.toLowerCase().includes(MARK)
}

type Reviewable = Point & { outcome: WaitingPoint["outcome"] }

const isReviewable = (p: Point): p is Reviewable => p.outcome === "passed" || p.outcome === "failed" || p.outcome === "blocked"

// The points that passed, failed or were blocked whose latest result's comment marks the outcome as
// waiting for review, in the plan's order. Give it the results without roll-ups, so a roll-up run that
// records an outcome again does not hide the mark.
export function waitingPoints(points: readonly Point[], results: readonly Result[]): WaitingPoint[] {
  const byPoint = resultsByPoint(points, results)
  return points.filter(isReviewable)
    .filter(p => isPendingReview(latestResult(byPoint.get(p.id) ?? [])?.comment ?? ""))
    .map(p => ({ pointId: p.id, suiteId: p.suiteId, caseId: p.caseId, title: p.caseTitle, configuration: p.configuration, outcome: p.outcome }))
}

// How many points passed, failed or were blocked, and how many of those wait for review, by outcome.
export function waitingForReview(points: readonly Point[], results: readonly Result[]): Waiting {
  const counts: Waiting = { waiting: 0, of: points.filter(isReviewable).length, passed: 0, failed: 0, blocked: 0 }
  for (const p of waitingPoints(points, results)) {
    counts.waiting++
    counts[p.outcome]++
  }
  return counts
}

// "3 of 12 outcomes are provisional until someone reviews them: 2 passed and 1 failed.", or nothing
// when none waits.
export function reviewWords(w: Waiting): string {
  if (w.waiting === 0) return ""
  const parts = (["passed", "failed", "blocked"] as const).filter(o => w[o] > 0).map(o => `${w[o]} ${o}`)
  const split = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0]
  const one = w.waiting === 1
  return `${w.waiting} of ${plural(w.of, "outcome")} ${one ? "is" : "are"} provisional until someone reviews ${one ? "it" : "them"}: ${split}.`
}

// How an outcome leaves the count, said after the line on the page.
export const REVIEW_RULE = "A result leaves this count when its comment says who decided it."
