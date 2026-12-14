// Which outcomes wait for review (src/review.ts): the rule that reads a result's comment, the count of
// the points whose latest result carries the mark, and the line that says it. Every comment, judge and
// count here is invented.

import { describe, expect, it } from "vitest"

import type { Outcome, Point, Result } from "../src/model"
import { isPendingReview, judgeOf, reviewWords, uncountedMentions, uncountedWords, waitingForReview, waitingPoints } from "../src/review"

// Each comment and whether it marks its outcome as waiting for review. The phrase counts only in the
// exact sentences that the sessions writing it use, so a comment that denies or clears review is never
// provisional.
const COMMENTS: [comment: string, pending: boolean][] = [
  // A first sentence that names the verdict and its judge, pending my review.
  ["Passed, the verdict of the nightly check, pending my review.", true],
  ["Failed, the verdict of the nightly check, pending my review. The total was wrong.", true],
  ["Blocked, not called, the verdict of the nightly check, pending my review.", true],
  // A sentence anywhere that says this outcome is the verdict of a judge, pending my review.
  ["This outcome is the verdict of the nightly check, pending my review.", true],
  ["The total matched the cart. This outcome is the verdict of the nightly check, pending my review.", true],
  ["Blocked, not called. This outcome is the verdict of the nightly check, pending my review.", true],
  ["This outcome is the verdict of the nightly check, pending my review.\nThe total matched the cart.", true],
  // A first or second sentence that opens with Pending my review.
  ["Pending my review.", true],
  ["The total matched the cart. Pending my review.", true],
  ["Passed, the verdict of the nightly check. Pending my review before sign-off.", true],
  ["Blocked, not called. Pending my review of the setup.", true],
  ["Blocked, not called! Pending my review.", true],
  // The phrase in any other sentence, in any other case or as part of another word.
  ["This is not pending my review.", false],
  ["Passed, the verdict of the nightly check. This is not pending my review.", false],
  ["Passed, the verdict of the nightly check, not pending my review.", false],
  ["Failed, the verdict of the nightly check. The total was wrong, so it is pending my review.", false],
  ["The total matched the cart, PENDING MY REVIEW.", false],
  ["pending my review", false],
  ["Not pending my review.", false],
  ["Pending my reviewer's sign-off.", false],
  ["This outcome was the verdict of the nightly check, pending my review.", false],
  ["This outcome is the verdict of the nightly check, pending my review later.", false],
  // A comment that says who decided it, or that it is blocked and not called.
  ["The total matched the cart. I decided it after the call, no longer pending my review.", false],
  ["The total matched the cart. Decided by Reviewer B, who cleared what was pending my review.", false],
  ["Passed, the verdict of the nightly check. Decided by Reviewer B, pending my review.", false],
  ["Blocked, not called, so pending my review of the setup.", false],
  // A sentence ends only at a stop followed by a space, and a third sentence opens nothing.
  ["Blocked, not called.Pending my review.", false],
  ["Passed on 4.2.3. Decided by Reviewer B. Pending my review.", false],
  // No phrase at all.
  ["The total matched the cart. Pending review by the team.", false],
  ["Waiting for a test voucher from the payments team", false],
  ["", false],
]

describe("a comment that marks its outcome as waiting for review", () => {
  it.each(COMMENTS)("reads %j as pending: %s", (comment, pending) => {
    expect(isPendingReview(comment)).toBe(pending)
  })

  it("never counts a comment that denies review, even after a sentence that names the verdict", () => {
    expect(isPendingReview("This is not pending my review.")).toBe(false)
    expect(isPendingReview("Passed, the verdict of the nightly check. This is not pending my review.")).toBe(false)
  })
})

const point = (id: number, outcome: Outcome): Point => ({
  id, suiteId: 1, caseId: 100 + id, caseTitle: `Case ${id}`, configuration: "Chrome", tester: null, outcome,
})

const result = (id: number, pointId: number, outcome: Outcome, completed: string, comment: string): Result => ({
  id, runId: 1, pointId, caseId: 100 + pointId, outcome, completed, configuration: "Chrome", build: null, comment, bugIds: [],
})

const PENDING = "This outcome is the verdict of the nightly check, pending my review."
const EARLY = "2026-12-01T10:00:00.000Z"
const LATE = "2026-12-02T10:00:00.000Z"

describe("the outcomes waiting for review", () => {
  it("counts the points whose latest result is marked, split by the point's outcome", () => {
    const points = [point(1, "passed"), point(2, "passed"), point(3, "failed"), point(4, "blocked"), point(5, "passed")]
    const results = [
      result(11, 1, "passed", LATE, PENDING),
      result(12, 2, "passed", LATE, "Pending my review."),
      result(13, 3, "failed", LATE, PENDING),
      result(14, 4, "blocked", LATE, PENDING),
      result(15, 5, "passed", LATE, "Checked by hand."),
    ]
    expect(waitingForReview(points, results)).toEqual({ waiting: 4, of: 5, passed: 2, failed: 1, blocked: 1 })
  })

  it("reads only each point's latest result", () => {
    const points = [point(1, "passed"), point(2, "failed")]
    const results = [
      result(11, 1, "failed", EARLY, PENDING),
      result(12, 1, "passed", LATE, "Checked by hand."),
      result(13, 2, "failed", LATE, PENDING),
      result(14, 2, "passed", EARLY, "Checked by hand."),
    ]
    expect(waitingForReview(points, results)).toEqual({ waiting: 1, of: 2, passed: 0, failed: 1, blocked: 0 })
  })

  it("never counts a point not run or not applicable, nor counts it among the outcomes", () => {
    const points = [point(1, "notRun"), point(2, "notApplicable"), point(3, "passed")]
    const results = [result(11, 1, "notRun", LATE, PENDING), result(12, 2, "notApplicable", LATE, PENDING), result(13, 3, "passed", LATE, PENDING)]
    expect(waitingForReview(points, results)).toEqual({ waiting: 1, of: 1, passed: 1, failed: 0, blocked: 0 })
  })

  it("gives each point waiting with its case, configuration and outcome, in the plan's order", () => {
    const points = [point(3, "blocked"), point(1, "passed"), point(2, "failed")]
    const results = [result(11, 1, "passed", LATE, PENDING), result(12, 2, "failed", LATE, "Checked by hand."), result(13, 3, "blocked", LATE, PENDING)]
    expect(waitingPoints(points, results)).toEqual([
      { pointId: 3, suiteId: 1, caseId: 103, title: "Case 3", configuration: "Chrome", outcome: "blocked" },
      { pointId: 1, suiteId: 1, caseId: 101, title: "Case 1", configuration: "Chrome", outcome: "passed" },
    ])
  })

  it("lists the failed outcomes first, then the blocked, then the passed, each in the plan's order", () => {
    const points = [point(1, "passed"), point(2, "blocked"), point(3, "failed"), point(4, "passed"), point(5, "failed")]
    const results = points.map(p => result(10 + p.id, p.id, p.outcome, LATE, PENDING))
    expect(waitingPoints(points, results).map(w => w.pointId)).toEqual([3, 5, 2, 1, 4])
  })

  it("counts none for a point with no result", () => {
    expect(waitingForReview([point(1, "passed")], [])).toEqual({ waiting: 0, of: 1, passed: 0, failed: 0, blocked: 0 })
  })
})

// A comment that says "pending my review" in a sentence the page does not count leaves its outcome
// out of the count, so the page says how many such comments there are for a person to read.
describe("the outcomes whose comment says the phrase in a form the page does not count", () => {
  it("counts each point whose latest result says the phrase in a sentence that does not mark it", () => {
    const points = [point(1, "passed"), point(2, "failed"), point(3, "blocked"), point(4, "passed"), point(5, "notRun")]
    const results = [
      result(11, 1, "passed", LATE, "This is not pending my review."),
      result(12, 2, "failed", LATE, "Waiting: PENDING MY REVIEW"),
      result(13, 3, "blocked", LATE, PENDING),
      result(14, 4, "passed", LATE, "Checked by hand."),
      result(15, 5, "notRun", LATE, "Not run yet, pending my review later."),
    ]
    expect(uncountedMentions(points, results)).toBe(2)
  })

  it("reads only each point's latest result", () => {
    const points = [point(1, "passed")]
    expect(uncountedMentions(points, [result(11, 1, "passed", EARLY, "Not pending my review."), result(12, 1, "passed", LATE, "Checked by hand.")])).toBe(0)
    expect(uncountedMentions(points, [result(11, 1, "passed", EARLY, "Checked by hand."), result(12, 1, "passed", LATE, "Not pending my review.")])).toBe(1)
  })

  it("says how many, so a person reads those comments, or nothing when there are none", () => {
    expect(uncountedWords(0)).toBe("")
    expect(uncountedWords(1)).toBe('1 outcome has a comment that says "pending my review" in a form the page does not count, so read it.')
    expect(uncountedWords(3)).toBe('3 outcomes have comments that say "pending my review" in a form the page does not count, so read them.')
  })
})

describe("the line that says how many outcomes wait for review", () => {
  const waiting = (passed: number, failed: number, blocked: number, of: number) => ({ waiting: passed + failed + blocked, of, passed, failed, blocked })

  it("gives the count of the outcomes and splits it by outcome", () => {
    expect(reviewWords(waiting(2, 1, 0, 12))).toBe("3 of 12 outcomes are provisional until someone reviews them: 2 passed and 1 failed.")
    expect(reviewWords(waiting(4, 2, 1, 12))).toBe("7 of 12 outcomes are provisional until someone reviews them: 4 passed, 2 failed and 1 blocked.")
    expect(reviewWords(waiting(0, 0, 2, 9))).toBe("2 of 9 outcomes are provisional until someone reviews them: 2 blocked.")
  })

  it("agrees with one outcome", () => {
    expect(reviewWords(waiting(1, 0, 0, 12))).toBe("1 of 12 outcomes is provisional until someone reviews it: 1 passed.")
    expect(reviewWords(waiting(0, 1, 0, 1))).toBe("1 of 1 outcome is provisional until someone reviews it: 1 failed.")
  })

  it("is empty when no outcome waits", () => {
    expect(reviewWords(waiting(0, 0, 0, 12))).toBe("")
  })
})

describe("the judge a comment names while its outcome waits for review", () => {
  it("reads the judge from the sentence that marks the outcome", () => {
    expect(judgeOf("Passed, the verdict of the nightly check, pending my review.")).toBe("the nightly check")
    expect(judgeOf("Blocked, not called, the verdict of the nightly check, pending my review. The total was wrong.")).toBe("the nightly check")
    expect(judgeOf("The total matched the cart. This outcome is the verdict of the nightly check, pending my review.")).toBe("the nightly check")
    expect(judgeOf("Failed, the verdict of the nightly check. Pending my review.")).toBe("the nightly check")
  })

  it("names no judge when the comment names none or the outcome does not wait for review", () => {
    for (const comment of ["Pending my review.", "Pending my review. The total was wrong.", "Failed, the verdict of the nightly check.", "Passed, the verdict of the nightly check, reviewed by me.", ""]) {
      expect(judgeOf(comment)).toBeNull()
    }
  })
})
