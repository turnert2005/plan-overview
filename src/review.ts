// The outcomes that wait for review: a team that records an outcome before a person has reviewed it
// marks that in the comment of the result, and the page counts the points whose latest result carries
// the mark. The pass line still counts every outcome as Azure DevOps does. Pure: no SDK, no DOM, no
// clock.

import { byWorst, latestResult, resultsByPoint, type Point, type Result } from "./model"
import { plural } from "./words"

// One point whose latest result waits for review, with the outcome it has.
export interface WaitingPoint {
  pointId: number
  suiteId: number
  caseId: number
  title: string
  configuration: string
  outcome: "passed" | "failed" | "blocked"
  // The outcome's own name when it is counted as failed but is not Failed, such as Inconclusive.
  outcomeName?: string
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

// The exact sentences that mark an outcome as waiting for review, as the sessions that write them gave
// them. Until a fixed marker replaces them, the phrase counts in no other sentence, so a comment that
// denies or clears review never marks its outcome.
const OF_JUDGE = /^\S.*?, the verdict of (the \S.*), pending my review\.$/s
const OF_RECORD = /^This outcome is the verdict of (the \S.*), pending my review\.$/s
// A first sentence that names the verdict and its judge, when the next one opens with Pending my review.
const OF_JUDGE_ALONE = /^\S.*?, the verdict of (the \S.*)\.$/s
const OPENS = /^Pending my review\b/

// A sentence ends at a full stop, a question mark or an exclamation mark followed by a space.
const sentences = (text: string): string[] => text.split(/(?<=[.!?])\s+/)

// Whether a result's comment marks its outcome as waiting for review: its first sentence names the
// verdict and its judge, pending my review; any sentence says this outcome is the verdict of a judge,
// pending my review; or its first or second sentence opens with Pending my review.
export function isPendingReview(comment: string): boolean {
  const all = sentences(comment.trim())
  const [first = "", second = ""] = all
  return OF_JUDGE.test(first) || all.some(s => OF_RECORD.test(s)) || OPENS.test(first) || OPENS.test(second)
}

// The judge a comment names while its outcome waits for review, as the comment writes it, such as "the
// nightly check", or null when it names none or the outcome does not wait.
export function judgeOf(comment: string): string | null {
  if (!isPendingReview(comment)) return null
  const all = sentences(comment.trim())
  const [first = "", second = ""] = all
  const named = OF_JUDGE.exec(first) ?? all.map(s => OF_RECORD.exec(s)).find(m => m !== null) ?? (OPENS.test(second) ? OF_JUDGE_ALONE.exec(first) : null)
  return named ? named[1] : null
}

type Reviewable = Point & { outcome: WaitingPoint["outcome"] }

const isReviewable = (p: Point): p is Reviewable => p.outcome === "passed" || p.outcome === "failed" || p.outcome === "blocked"

// The points that passed, failed or were blocked whose latest result's comment marks the outcome as
// waiting for review, the failed first, then the blocked, then the passed, each in the plan's order.
// Give it the results without roll-ups, so a roll-up run that
// records an outcome again does not hide the mark.
export function waitingPoints(points: readonly Point[], results: readonly Result[]): WaitingPoint[] {
  const byPoint = resultsByPoint(points, results)
  return byWorst(points.filter(isReviewable), p => p.outcome)
    .filter(p => isPendingReview(latestResult(byPoint.get(p.id) ?? [])?.comment ?? ""))
    .map(p => ({ pointId: p.id, suiteId: p.suiteId, caseId: p.caseId, title: p.caseTitle, configuration: p.configuration, outcome: p.outcome, ...(p.outcomeName ? { outcomeName: p.outcomeName } : {}) }))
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

// The phrase in any form and any case, so the page can say when a comment uses it in a sentence that
// does not count.
const PHRASE = /pending my review/i

// How many points that passed, failed or were blocked have a latest result whose comment says the
// phrase in a sentence that does not mark the outcome, so a person can read those comments.
export function uncountedMentions(points: readonly Point[], results: readonly Result[]): number {
  const byPoint = resultsByPoint(points, results)
  return points.filter(isReviewable).filter(p => {
    const comment = latestResult(byPoint.get(p.id) ?? [])?.comment ?? ""
    return PHRASE.test(comment) && !isPendingReview(comment)
  }).length
}

// "3 outcomes have comments that say ... so read them.", or nothing when there are none.
export function uncountedWords(n: number): string {
  if (n === 0) return ""
  return n === 1
    ? '1 outcome has a comment that says "pending my review" in a form the page does not count, so read it.'
    : `${n} outcomes have comments that say "pending my review" in a form the page does not count, so read them.`
}

// How an outcome leaves the count, said after the line on the page.
export const REVIEW_RULE = "A result leaves this count when its comment says who decided it."
