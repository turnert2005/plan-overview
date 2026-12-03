// A local preview of the page with an invented plan, in light and dark, for a check on screen and for
// the Marketplace screenshots. It loads no SDK and calls nothing. This first cut shows the go/no-go
// as plain lines; the drawn sections replace it with task 12 of docs/plans/plan-overview-v1.md.

import { DEFAULT_SETTINGS, goNoGo } from "./gonogo"
import { countOutcomes, passPercent, type Bug, type Point } from "./model"

const points: Point[] = (["passed", "passed", "passed", "failed", "blocked", "notRun"] as const).map((outcome, i) => ({
  id: i + 1, suiteId: 1, caseId: 100 + i, caseTitle: `Case ${i + 1}`, configuration: "Chrome", tester: { name: "Tester A" }, outcome,
}))
const bugs: Bug[] = [
  { id: 1, title: "Card payment declined", state: "Resolved", stateCategory: "Resolved", severity: 2, assignedTo: { name: "Developer A" }, targetDate: null, caseIds: [103] },
]

const counts = countOutcomes(points)
const result = goNoGo(DEFAULT_SETTINGS, counts, bugs)
const lines = [
  `Verdict: ${result.verdict === "go" ? "Go" : "No go"}`,
  `${passPercent(counts)}% of ${counts.total} points pass.`,
  ...result.criteria.map(c => `${c.met ? "Met" : "Not met"}: ${c.rule} ${c.actual}`),
]

for (const id of ["light", "dark"]) {
  const el = document.getElementById(id)
  if (!el) continue
  el.replaceChildren(...lines.map(text => Object.assign(document.createElement("p"), { className: "po-status", textContent: text })))
}
