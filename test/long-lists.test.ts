// The long lists of a large plan: the band of what is needed, Since yesterday and the printed sheet
// each show the first few and say where the rest are, so a plan with hundreds of Bugs or changes stays
// readable. Every plan, person and work item here is invented.

import { describe, expect, it } from "vitest"

import { DEFAULT_SETTINGS } from "../src/gonogo"
import type { Bug, Outcome, Point, Result } from "../src/model"
import { overview, type PlanFacts } from "../src/overview"
import { NEEDS_SHOWN, pageHtml, PRINT_SHOWN, SINCE_SHOWN, type PageView } from "../src/render"
import { SAMPLE_SINCE, SAMPLE_TODAY, samplePlan } from "../src/sample"

const VIEW: PageView = {
  layout: "page",
  tab: "summary",
  plans: [],
  notes: [],
  workItemUrl: id => `https://example.test/items/${id}`,
  viewer: "Reviewer B",
  today: SAMPLE_TODAY,
  locale: "en-US",
  timeZone: "UTC",
}

const bug = (id: number, state: string, stateCategory: Bug["stateCategory"], caseId: number): Bug =>
  ({ id, title: `Bug title ${id}`, state, stateCategory, severity: 1, assignedTo: { name: "Developer C" }, targetDate: null, caseIds: [caseId], under: null })

// 120 cases on one configuration: 30 failed and held by an active Bug each, 30 failed with a resolved
// Bug each, 30 blocked and 30 passed with two closed Bugs each. Each case was not run before yesterday
// began and has its outcome now, and no Bug existed then.
function longPlan(): PlanFacts {
  const sample = samplePlan()
  const points: Point[] = []
  const results: Result[] = []
  const bugs: Bug[] = []
  for (let i = 0; i < 120; i++) {
    const caseId = 5_000 + i
    const outcome: Outcome = i < 60 ? "failed" : i < 90 ? "blocked" : "passed"
    points.push({ id: 1_000 + i, suiteId: sample.suites[0].id, caseId, caseTitle: `Case ${i}`, configuration: "Chrome", tester: { name: "Tester A" }, outcome })
    results.push({
      id: 20_000 + i, runId: 300, pointId: 1_000 + i, caseId, outcome, completed: "2026-12-02T18:00:00.000Z", configuration: "Chrome",
      build: null, comment: "", bugIds: i < 60 ? [9_000 + i] : [],
    })
    if (i < 30) bugs.push(bug(9_000 + i, "Active", "InProgress", caseId))
    else if (i < 60) bugs.push(bug(9_000 + i, "Resolved", "Resolved", caseId))
    else if (i >= 90) bugs.push(bug(9_000 + i, "Closed", "Completed", caseId), bug(9_100 + i, "Closed", "Completed", caseId))
  }
  return { ...sample, points, results, bugs, underTest: [], bugStatesBefore: new Map(), trend: null, tasks: [], signoffs: [] }
}

const o = overview(longPlan(), DEFAULT_SETTINGS, SAMPLE_SINCE)
const draw = (view: Partial<PageView> = {}) => pageHtml(o, { ...VIEW, ...view })

// The HTML between two marks, the first of each.
const between = (html: string, from: string, to: string) => {
  const start = html.indexOf(from)
  return start < 0 ? "" : html.slice(start, html.indexOf(to, start))
}
const count = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].length
const band = (html: string) => between(html, 'id="po-s-needs"', "</section>")

describe("the long lists of a large plan", () => {
  it("is a plan whose every list is longer than the page shows at once", () => {
    expect(o.holding.length).toBeGreaterThan(NEEDS_SHOWN)
    expect(o.holding.length).toBeGreaterThan(PRINT_SHOWN)
    expect(o.blocked.length).toBeGreaterThan(NEEDS_SHOWN)
    expect(o.retest.length).toBeGreaterThan(NEEDS_SHOWN)
    expect(o.outcomeChanges.length).toBeGreaterThan(SINCE_SHOWN)
    expect(o.bugChanges!.length).toBeGreaterThan(SINCE_SHOWN)
  })

  it(`shows the first ${NEEDS_SHOWN} of each list in the band, counts them all, and opens the section with the rest`, () => {
    const html = band(draw())
    const lists: [string, string, number][] = [
      ["Bugs that do not meet the exit criteria", "bugs", o.holding.length],
      ["Blocked cases", "blocked", o.blocked.length],
      ["Retest queue", "retest", o.retest.length],
    ]
    for (const [title, section, total] of lists) {
      const part = between(html, `<h3>${title}`, "</ul>")
      expect(part).toContain(`<span class="po-badge">${total}</span>`)
      expect(count(part, /<li>/g)).toBe(NEEDS_SHOWN)
      const more = between(html.slice(html.indexOf(`<h3>${title}`)), '<p class="po-more">', "</p>")
      expect(more).toContain(`The first ${NEEDS_SHOWN} of ${total} are shown.`)
      expect(more).toContain(`data-action="section" data-section="${section}"`)
    }
    expect(html).toContain(`See all ${o.blocked.length} in the Blocked section`)
    expect(band(draw({ layout: "tabs" }))).toContain(`See all ${o.blocked.length} on the Blocked tab`)
  })

  it("keeps the first of each list, the Bug that holds the most first", () => {
    const html = band(draw())
    expect(html).toContain(`Bug ${o.holding[0].bug.id}`)
    expect(html).not.toContain(`Bug ${o.holding[NEEDS_SHOWN].bug.id},`)
  })

  it("shows a list as short as the cap whole, with no line about the rest", () => {
    const facts = longPlan()
    const short = overview({ ...facts, points: facts.points.slice(60, 60 + NEEDS_SHOWN), results: facts.results.slice(60, 60 + NEEDS_SHOWN), bugs: [] }, DEFAULT_SETTINGS, SAMPLE_SINCE)
    const html = band(pageHtml(short, VIEW))
    expect(count(between(html, "<h3>Blocked cases", "</ul>"), /<li>/g)).toBe(NEEDS_SHOWN)
    expect(html).not.toContain("po-more")
  })

  it(`shows the latest ${SINCE_SHOWN} changes in Since yesterday, and every one once asked`, () => {
    const since = between(draw(), 'id="po-s-since"', "</section>")
    const outcomes = between(since, "<h3>Outcomes that changed</h3>", "<h3>Bugs that changed state</h3>")
    expect(count(outcomes, /<tr><td>/g)).toBe(SINCE_SHOWN)
    expect(outcomes).toContain(`The latest ${SINCE_SHOWN} of ${o.outcomeChanges.length} are shown.`)
    expect(outcomes).toContain(`data-action="since-all"`)
    const bugs = since.slice(since.indexOf("<h3>Bugs that changed state</h3>"))
    expect(count(bugs, /<tr><td>/g)).toBe(SINCE_SHOWN)
    expect(bugs).toContain(`The first ${SINCE_SHOWN} of ${o.bugChanges!.length} are shown.`)

    const all = between(draw({ sinceAll: true }), 'id="po-s-since"', "</section>")
    expect(count(all, /<tr><td>/g)).toBe(o.outcomeChanges.length + o.bugChanges!.length)
    expect(all).not.toContain("since-all")
  })

  it(`prints the first ${PRINT_SHOWN} Bugs that do not meet the exit criteria and says how many more do`, () => {
    const list = between(draw(), "<h2>Bugs that do not meet the exit criteria</h2>", "<h2>Sign-offs recorded</h2>")
    expect(count(list, /<li>/g)).toBe(PRINT_SHOWN)
    expect(list).toContain(`<p>${o.holding.length - PRINT_SHOWN} more Bugs do not meet the exit criteria, and the Bugs section of the page lists them.</p>`)
  })
})
