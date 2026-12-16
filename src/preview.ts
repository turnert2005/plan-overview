// A local preview of the page with the invented sample plan, in light and dark, for a check on screen
// and for the Marketplace screenshots. It loads no SDK and calls nothing. The query picks the view:
// ?layout=tabs&tab=bugs shows the tab view on its Bugs tab, ?open=cases opens the list of cases,
// ?gap=201 opens the gap of Bug 201, ?print shows the sign-off sheet, ?many offers enough plans that the
// header has a box to find one, ?empty shows a plan with nothing in it, and ?decision=go or none shows
// the sample with a Go in place of its No go, or before anyone decides.

import { fitChart } from "./fit"
import { DEFAULT_SETTINGS } from "./gonogo"
import type { PlanChoice } from "./model"
import { overview } from "./overview"
import { isTabId, pageHtml, trendFigure } from "./render"
import { SAMPLE_SINCE, SAMPLE_TODAY, samplePlan } from "./sample"

const query = new URLSearchParams(location.search)
const tab = query.get("tab")
const plan = samplePlan()
const decision = query.get("decision")
const sample = decision === "go" ? { ...plan, signoffs: plan.signoffs.map(s => ({ ...s, decision: "go" as const })) } : decision === "none" ? { ...plan, signoffs: [] } : plan
const facts = query.has("empty")
  ? { ...sample, plan: { ...sample.plan, description: "" }, suites: [], points: [], results: [], bugs: [], underTest: [], tasks: [], signoffs: [], trend: [] }
  : sample
const o = overview(facts, DEFAULT_SETTINGS, SAMPLE_SINCE)
const plans: PlanChoice[] = [{ id: 41, name: "Checkout release", active: true }, { id: 42, name: "Loyalty release", active: true }]
if (query.has("many")) {
  for (let n = 1; n <= 12; n++) plans.push({ id: 100 + n, name: `Store release ${n}`, active: n > 9 })
}
const html = pageHtml(o, {
  layout: query.get("layout") === "tabs" ? "tabs" : "page",
  tab: isTabId(tab) ? tab : "summary",
  plans,
  notes: [],
  workItemUrl: id => `#item-${id}`,
  projectUrl: "#",
  viewer: "Reviewer B",
  today: SAMPLE_TODAY,
  locale: "en-US",
  timeZone: "UTC",
  open: query.getAll("open"),
  bugsOpen: query.getAll("gap").map(Number),
  readAt: `${SAMPLE_TODAY}T18:05:00.000Z`,
})

for (const id of ["light", "dark"]) {
  const el = document.getElementById(id)
  if (!el) continue
  el.classList.toggle("po-dark", id === "dark")
  el.classList.toggle("po-printing", query.has("print"))
  el.innerHTML = html
  fitChart(el.querySelector(".po-chart"), width => trendFigure(o, "en-US", "UTC", width))
}
