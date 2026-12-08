// The entries the page adds to the Discussion of a plan's work item when someone signs off or changes
// the exit criteria. Each entry is a revision of that work item, so Azure DevOps keeps who made it and
// when, which the extension's own data storage does not. Pure: no SDK, no DOM, no clock.

import { goNoGo, type PlanSettings } from "./gonogo"
import type { Counts } from "./model"
import { reviewWords } from "./review"
import type { Signoff } from "./signoff"
import { countsWords, escapeHtml as esc, passWords } from "./words"

// The numbers of the REST client's Operation.Add, which the service took live in place of "add", and
// Operation.Test.
const PATCH_ADD = 0
const PATCH_TEST = 5
const NO_POINTS: Counts = { passed: 0, failed: 0, blocked: 0, notRun: 0, notApplicable: 0, total: 0 }

// Text a person typed, safe in HTML, with each line break kept.
const typed = (text: string) => esc(text).replace(/\r?\n/g, "<br>")

export function signoffEntry(s: Signoff): string {
  const note = s.note ? `<p>Note: ${typed(s.note)}</p>` : ""
  const review = s.review ? reviewWords(s.review) : ""
  return `<p><b>Test Plan Overview sign-off: ${s.verdict === "go" ? "Go" : "No go"}.</b></p>` +
    `<p>${typed(s.name)} signed off as ${typed(s.role)}.</p>` +
    `<p>${passWords(s.counts, s.passPercent)} Points: ${countsWords(s.counts)}.</p>` +
    (review ? `<p>${review}</p>` : "") +
    note
}

export function criteriaEntry(settings: PlanSettings): string {
  // A rule's words do not depend on the counts, so the page's own words are read from an empty plan.
  const rules = goNoGo(settings, NO_POINTS, []).criteria.map(c => `<li>${c.rule}</li>`).join("")
  return "<p><b>Test Plan Overview exit criteria changed.</b></p>" +
    `<p>The plan is a Go when every criterion is met:</p><ul>${rules}</ul>` +
    `<p>A Bug in ${typed(settings.readyForRetest)} puts its failed or blocked cases in the retest queue.</p>`
}

// The change that adds an entry to the work item's Discussion. Given the revision the page read, it
// first tests that the work item is still at it, so Azure DevOps refuses the change when someone else
// changed the work item meanwhile.
export function historyPatch(entry: string, rev?: number): { op: number; path: string; value: string | number }[] {
  const test = rev === undefined ? [] : [{ op: PATCH_TEST, path: "/rev", value: rev }]
  return [...test, { op: PATCH_ADD, path: "/fields/System.History", value: entry }]
}
