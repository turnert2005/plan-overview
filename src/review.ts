// The outcomes that wait for review: a team that records an outcome before a person has reviewed it
// marks that in the comment of the result, and the page counts the points whose latest result carries
// the mark. The pass line still counts every outcome as Azure DevOps does. Pure: no SDK, no DOM, no
// clock.

import { latestResult, resultsByPoint, type Point, type Result } from "./model"
import { plural } from "./words"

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

// The points that passed, failed or were blocked, and how many of them have a latest result whose
// comment marks it as waiting for review. Give it the results without roll-ups, so a roll-up run
// that records an outcome again does not hide the mark.
export function waitingForReview(points: readonly Point[], results: readonly Result[]): Waiting {
  const byPoint = resultsByPoint(points, results)
  const counts: Waiting = { waiting: 0, of: 0, passed: 0, failed: 0, blocked: 0 }
  for (const p of points) {
    if (p.outcome !== "passed" && p.outcome !== "failed" && p.outcome !== "blocked") continue
    counts.of++
    if (!isPendingReview(latestResult(byPoint.get(p.id) ?? [])?.comment ?? "")) continue
    counts.waiting++
    counts[p.outcome]++
  }
  return counts
}

// "3 of 12 outcomes are waiting for review: 2 passed and 1 failed.", or nothing when none waits.
export function reviewWords(w: Waiting): string {
  if (w.waiting === 0) return ""
  const parts = (["passed", "failed", "blocked"] as const).filter(o => w[o] > 0).map(o => `${w[o]} ${o}`)
  const split = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0]
  return `${w.waiting} of ${plural(w.of, "outcome")} ${w.waiting === 1 ? "is" : "are"} waiting for review: ${split}.`
}
