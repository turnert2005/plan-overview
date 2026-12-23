// The drawing of the page (src/render.ts): the header, the go/no-go, the "What is needed" band and
// every section, in the one-page view and the tab view, and the sign-off sheet that prints. Every
// plan, person and work item here is invented.

import { describe, expect, it } from "vitest"

import { DEFAULT_SETTINGS, defaultsFor, type PlanSettings } from "../src/gonogo"
import type { Bug, Result } from "../src/model"
import { overview, type PlanFacts } from "../src/overview"
import { ANY_CASE, caseTable, NO_ROUNDS, pageHtml, PLAN_FIND_FROM, planMatchWords, planOptionsHtml, plansMatching, ROUNDS_SHOWN, SECTIONS, tabHash, tabOfHash, TABS, verdictLine, verdictNews, type CaseFilter, type PageView, type TabId } from "../src/render"
import { SAMPLE_SINCE, SAMPLE_TODAY, samplePlan } from "../src/sample"
import { escapeHtml } from "../src/words"

const VIEW: PageView = {
  layout: "page",
  tab: "summary",
  plans: [{ id: 41, name: "Checkout release", active: true }, { id: 42, name: "Loyalty release", active: true }],
  notes: [],
  workItemUrl: id => `https://example.test/items/${id}`,
  viewer: "Reviewer B",
  today: SAMPLE_TODAY,
  locale: "en-US",
  timeZone: "UTC",
}

const draw = (facts: PlanFacts = samplePlan(), view: Partial<PageView> = {}, settings: PlanSettings = DEFAULT_SETTINGS, withheld: string | null = null) =>
  pageHtml(overview(facts, settings, SAMPLE_SINCE, withheld), { ...VIEW, ...view })

// Why the page gives no verdict, as it would say when it cannot read the criteria.
const WHY = "The criteria cannot be read, so the page shows no verdict."

const page = draw()

// The HTML of one section, from its start to its end. Sections do not nest.
function sectionOf(html: string, id: string): string {
  const start = html.indexOf(`<section class="po-section" id="po-s-${id}"`)
  if (start < 0) return ""
  return html.slice(start, html.indexOf("</section>", start) + "</section>".length)
}

const count = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].length
const withPlan = (plan: Partial<PlanFacts["plan"]>): PlanFacts => ({ ...samplePlan(), plan: { ...samplePlan().plan, ...plan } })
// The sample plan with no comment on any result, so no outcome waits for review.
const unreviewed = (): PlanFacts => ({ ...samplePlan(), results: samplePlan().results.map(r => ({ ...r, comment: "" })) })
const REVIEW_WORDS = "3 of 12 outcomes are provisional until someone reviews them: 2 passed and 1 failed."
const REVIEW_LINE = `${REVIEW_WORDS} A result leaves this count when its comment says who decided it.`
// The sample plan with every result's comment marked, so each outcome with a result waits for review.
const allPending = (): PlanFacts => ({ ...samplePlan(), results: samplePlan().results.map(r => ({ ...r, comment: "Pending my review." })) })
// The sample plan on Chrome alone.
const oneConfiguration = (): PlanFacts => {
  const facts = samplePlan()
  return { ...facts, points: facts.points.map(p => ({ ...p, configuration: "Chrome" })), results: facts.results.map(r => ({ ...r, configuration: "Chrome" })) }
}
const itemLink = (id: number, title: string) => `<a href="https://example.test/items/${id}" target="_blank" rel="noopener noreferrer">${title}</a>`

describe("the one-page view", () => {
  it("shows the go/no-go, the band, the plan's description and then every section in the plan's order", () => {
    expect([...page.matchAll(/<h2 id="po-h-([a-z]+)"/g)].map(m => m[1])).toEqual(["gonogo", "needs", ...SECTIONS.map(s => s.id)])
    expect(page.indexOf('id="po-s-needs"')).toBeLessThan(page.indexOf('id="po-s-about"'))
    expect(page.indexOf('id="po-s-about"')).toBeLessThan(page.indexOf('id="po-s-outcomes"'))
    expect(page).toContain('<h2 id="po-h-gonogo">Go/no-go</h2>')
    expect(SECTIONS.map(s => s.title)).toEqual(["Outcomes", "Rounds", "Trend", "Bugs", "Retest queue", "Blocked", "Linked work items", "Since yesterday", "Builds and configurations", "Sign-off"])
  })

  it("has no tabs", () => {
    expect(page).not.toContain('role="tab"')
  })
})

describe("the header", () => {
  it("picks the plan, keeping the plan shown even when the list leaves it out", () => {
    expect(page).toContain('<select id="po-plan" data-plan aria-label="Test plan"><option value="41" selected>Checkout release</option><option value="42">Loyalty release</option></select>')
    expect(draw(samplePlan(), { plans: [{ id: 42, name: "Loyalty release", active: true }] })).toContain('<option value="41" selected>Checkout release</option><option value="42">Loyalty release</option>')
  })

  it("puts the active plans under their own heading when some plans are inactive", () => {
    const plans = [{ id: 41, name: "Checkout release", active: true }, { id: 12, name: "Old release", active: false }]
    expect(planOptionsHtml(plans, plans[0])).toBe(
      '<optgroup label="Active plans"><option value="41" selected>Checkout release</option></optgroup>' +
      '<optgroup label="Inactive plans"><option value="12">Old release</option></optgroup>',
    )
    expect(planOptionsHtml([plans[1]], plans[1])).toBe('<option value="12" selected>Old release</option>')
  })

  it("offers a box to find a plan once a project has many plans, and none before", () => {
    const many = Array.from({ length: PLAN_FIND_FROM }, (_, i) => ({ id: 100 + i, name: `Release ${i}`, active: true }))
    expect(page).not.toContain("data-plan-find")
    const drawn = draw(samplePlan(), { plans: many })
    expect(drawn).toContain('<input type="search" class="po-find" data-plan-find aria-label="Find a test plan" aria-controls="po-plan"')
    expect(drawn).toContain('<span class="po-hidden" id="po-plan-count" role="status"></span>')
    expect(draw(samplePlan(), { plans: many.slice(1) })).not.toContain("data-plan-find")
  })

  it("finds a plan by every word of its name, in any case and without accents, or by its id", () => {
    const plans = [
      { id: 41, name: "Checkout release 4", active: true },
      { id: 42, name: "Loyalty release", active: true },
      { id: 43, name: "Café checkout", active: false },
    ]
    const ids = (query: string) => plansMatching(plans, query).map(p => p.id)
    expect(ids("")).toEqual([41, 42, 43])
    expect(ids("CHECKOUT")).toEqual([41, 43])
    expect(ids("cafe")).toEqual([43])
    expect(ids("release checkout")).toEqual([41])
    expect(ids(" 42 ")).toEqual([42])
    expect(ids("nothing")).toEqual([])
    expect([0, 1, 2].map(planMatchWords)).toEqual(["No plan matches.", "1 plan matches.", "2 plans match."])
  })

  it("keeps what the viewer typed in the find box, and the picker narrowed to it, across a new drawing", () => {
    const many = Array.from({ length: PLAN_FIND_FROM }, (_, i) => ({ id: 100 + i, name: `Release ${i}`, active: true }))
    const drawn = draw(samplePlan(), { plans: many, planFind: "release 1" })
    expect(drawn).toContain('placeholder="Find a plan" autocomplete="off" value="release 1">')
    expect(drawn).toContain(
      '<select id="po-plan" data-plan aria-label="Test plan"><option value="41" selected>Checkout release</option>' +
      '<option value="101">Release 1</option><option value="110">Release 10</option><option value="111">Release 11</option></select>',
    )
    expect(drawn).toContain('<span class="po-hidden" id="po-plan-count" role="status">3 plans match.</span>')
    expect(draw(samplePlan(), { plans: many, planFind: '"<b>' })).toContain('value="&quot;&lt;b&gt;">')
    expect(draw(samplePlan(), { plans: many, planFind: "  " })).toContain('<span class="po-hidden" id="po-plan-count" role="status"></span>')
  })

  it("keeps the plan shown in the picker whatever the find box holds", () => {
    const plans = [{ id: 41, name: "Checkout release", active: true }, { id: 42, name: "Loyalty release", active: true }]
    expect(planOptionsHtml(plans, plans[0], "loyalty")).toBe('<option value="41" selected>Checkout release</option><option value="42">Loyalty release</option>')
    expect(planOptionsHtml(plans, plans[0], "nothing")).toBe('<option value="41" selected>Checkout release</option>')
    expect(planOptionsHtml(plans, plans[1], "check")).toBe('<option value="41">Checkout release</option><option value="42" selected>Loyalty release</option>')
  })

  it("toggles the view, pressing the one shown", () => {
    expect(page).toContain('data-layout="page" aria-pressed="true"')
    expect(page).toContain('data-layout="tabs" aria-pressed="false"')
    expect(draw(samplePlan(), { layout: "tabs" })).toContain('data-layout="tabs" aria-pressed="true"')
  })

  it("opens the criteria", () => {
    expect(page).toContain('data-action="edit"')
  })

  it("shows each note above the go/no-go", () => {
    const html = draw(samplePlan(), { notes: ["The saved settings cannot be read, so the defaults apply."] })
    expect(html).toContain('<ul class="po-notes" role="status"><li>The saved settings cannot be read, so the defaults apply.</li></ul>')
    expect(html.indexOf("po-notes")).toBeLessThan(html.indexOf('id="po-s-gonogo"'))
    expect(page).not.toContain("po-notes")
  })

  it("says when the plan was read, beside Refresh, in a line that can say it is reading again", () => {
    const html = draw(samplePlan(), { readAt: "2026-12-03T18:05:00.000Z" })
    expect(html).toContain('<span class="po-read" id="po-read-at" role="status">As of Thu 12/3, 6:05 PM UTC</span><button type="button" data-action="refresh">Refresh</button>')
    expect(page).toContain('<span class="po-read" id="po-read-at" role="status"></span>')
  })

  it("offers the Word report and the Excel workbook beside Refresh, each of the plan as last read", () => {
    expect(page).toContain(
      '<button type="button" data-action="refresh">Refresh</button>' +
      '<button type="button" data-action="export-report" title="Download a .docx file of the plan as the page last read it">Word report</button>' +
      '<button type="button" data-action="export-workbook" title="Download an .xlsx file of the plan as the page last read it">Excel workbook</button>' +
      '<button type="button" data-action="edit">Exit criteria</button>',
    )
  })

  it("keeps the time read and the four buttons in one group, so a narrow header wraps them together", () => {
    expect(page).toContain('<div class="po-head-tools"><span class="po-read" id="po-read-at" role="status"></span><button type="button" data-action="refresh">')
    expect(page).toContain('<button type="button" data-action="edit">Exit criteria</button></div></header>')
    expect(page).not.toContain("po-spacer")
  })

  it("shows a failed read again first, above the notes, as an alert", () => {
    const html = draw(samplePlan(), { alert: "Test Plan Overview could not read the plan again: <timeout>.", notes: ["A note."] })
    expect(html).toContain('<p class="po-errors" role="alert">Test Plan Overview could not read the plan again: &lt;timeout&gt;.</p>')
    expect(html.indexOf('role="alert"')).toBeLessThan(html.indexOf("po-notes"))
    expect(page).not.toContain('role="alert"')
  })
})

describe("the go/no-go", () => {
  it("says nothing has run on a plan whose points are all not applicable, with no button that finds no case", () => {
    const facts = samplePlan()
    const none = sectionOf(draw({ ...facts, points: facts.points.map(p => ({ ...p, outcome: "notApplicable" as const })), results: [] }), "gonogo")
    expect(none).toContain('<span class="po-hidden">Not met: </span>Nothing has run, since no point applies.</div>')
    expect(none).not.toContain('data-outcome="notRun"')
  })

  const block = sectionOf(page, "gonogo")

  const CRITERIA: PlanSettings = {
    version: 1,
    criteria: [{ kind: "failed", atMost: 5 }, { kind: "openBugs", maxSeverity: 2, noSeverityHolds: true }, { kind: "notRun", atMost: 0 }, { kind: "passRate", atLeast: 90 }],
    readyForRetest: "Resolved",
  }
  const mixed = sectionOf(draw(samplePlan(), {}, CRITERIA), "gonogo")

  it("gives the verdict in a band of its color, then the pass line and the bar, then the criteria", () => {
    expect(block).toContain('<div class="po-band po-nogo">')
    expect(block).toMatch(/<h3 class="po-verdict"><svg class="po-icon po-icon-no"[^>]*>.*?<\/svg><span>No go<\/span>/)
    const order = ["po-verdict", 'class="po-pass"', '<svg class="po-bar"', 'class="po-criteria"'].map(part => block.indexOf(part))
    expect(order.every(i => i > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it("says under the bar how many outcomes wait for review and how one leaves the count, and nothing when none does", () => {
    const line = `<p class="po-review">${REVIEW_LINE}</p>`
    expect(block).toContain(line)
    expect(block.indexOf(line)).toBeGreaterThan(block.indexOf('class="po-legend"'))
    expect(block.indexOf(line)).toBeLessThan(block.indexOf('class="po-criteria"'))
    expect(sectionOf(draw(unreviewed()), "gonogo")).not.toContain("po-review")
  })

  it("says under the bar, above Sign off and on the printed sheet how many comments use the phrase in a form the page does not count", () => {
    const denied: PlanFacts = { ...samplePlan(), results: samplePlan().results.map(r => ({ ...r, comment: "This is not pending my review." })) }
    const note = "12 outcomes have comments that say &quot;pending my review&quot; in a form the page does not count, so read them."
    const page = draw(denied)
    expect(sectionOf(page, "gonogo")).toContain(`<p class="po-review">${note}</p>`)
    expect(sectionOf(page, "gonogo")).not.toContain("provisional")
    expect(sectionOf(page, "signoff")).toContain(`<p class="po-review">${note}</p>`)
    expect(page.slice(page.indexOf('class="po-print"'))).toContain(`<p>${note}</p>`)
  })

  it("lists under the line each outcome waiting for review, failed first, its case linked, with its configuration when the plan has more than one", () => {
    expect(block).toContain(`<p class="po-review">${REVIEW_LINE}</p><ul class="po-waiting">` +
      `<li>${itemLink(102, "Reset a password")} on Chrome, failed</li><li>${itemLink(101, "Sign in with email")} on Chrome, passed</li>` +
      `<li>${itemLink(110, "Expired saved card")} on Chrome, passed</li></ul>`)
    const one = sectionOf(draw(oneConfiguration()), "gonogo")
    expect(one).toContain(`<li>${itemLink(101, "Sign in with email")}, passed</li>`)
    expect(one).not.toContain("</a> on ")
    expect(sectionOf(draw(unreviewed()), "gonogo")).not.toContain("po-waiting")
  })

  it("lists up to ten outcomes waiting for review, and past ten gives a button that shows their cases", () => {
    const button = '<p class="po-review-more"><button type="button" class="po-linkish" data-action="filter" data-outcome="waiting" ' +
      'title="Show the cases with an outcome waiting for review">Show their cases</button></p>'
    const all = allPending()
    const waiting = overview(all, DEFAULT_SETTINGS, SAMPLE_SINCE).waiting
    expect(waiting.length).toBeGreaterThan(11)
    const keep = (n: number): PlanFacts => {
      const pending = new Set(waiting.slice(0, n).map(w => w.pointId))
      return { ...all, results: all.results.map(r => (r.pointId !== null && pending.has(r.pointId) ? r : { ...r, comment: "" })) }
    }
    const ten = sectionOf(draw(keep(10)), "gonogo")
    expect(ten).toContain("10 of 12 outcomes are provisional")
    expect(count(ten, /<li>[^<]*<a href/g)).toBe(10)
    expect(ten).not.toContain("po-review-more")
    const eleven = sectionOf(draw(keep(11)), "gonogo")
    expect(eleven).toContain(`11 of 12 outcomes are provisional until someone reviews them: 5 passed, 3 failed and 3 blocked. A result leaves this count when its comment says who decided it.</p>${button}`)
    expect(eleven).not.toContain("po-waiting")
  })

  it("puts each criterion's result first and its rule under it, the unmet ones first, with no label beside the icon", () => {
    expect([...mixed.matchAll(/<li class="po-(met|unmet)">/g)].map(m => m[1])).toEqual(["unmet", "unmet", "unmet", "met"])
    expect(mixed).toContain('<span class="po-hidden">Not met: </span>')
    expect(mixed).not.toMatch(/<span>(Not met|Met)<\/span>/)
    expect(mixed).toContain('<div class="po-actual"><span class="po-hidden">Met: </span>3 points fail.</div><div class="po-rule">At most 5 points fail.</div>')
    expect(mixed).toContain('<div class="po-rule">Every Bug of severity 1 to 2, or with no severity, is Closed.</div>')
  })

  it("links an unmet Bug criterion to each Bug that holds, in the order of the Bugs tab", () => {
    const holds = /4 Bugs do not meet the exit criteria: <a href="https:\/\/example\.test\/items\/203"[^>]*>Bug 203<\/a>, <a href="https:\/\/example\.test\/items\/208"[^>]*>Bug 208<\/a>, <a href="https:\/\/example\.test\/items\/205"[^>]*>Bug 205<\/a> and 1 more, listed under What is needed\./
    expect(block).toMatch(holds)
    const many: PlanFacts = { ...samplePlan(), bugs: [201, 211, 212, 213, 214].map(id => ({ ...samplePlan().bugs[0], id, title: `Bug title ${id}` })) }
    expect(sectionOf(draw(many), "gonogo")).toMatch(/5 Bugs do not meet the exit criteria: (<a [^>]*>Bug \d+<\/a>, ){2}<a [^>]*>Bug \d+<\/a> and 2 more, listed under What is needed\./)
  })

  it("makes an unmet count a button that shows the cases with that outcome", () => {
    expect(mixed).toContain('<button type="button" class="po-linkish" data-action="filter" data-outcome="notRun" title="Show the cases with this outcome">1 point is not run.</button>')
    expect(mixed).toContain('<button type="button" class="po-linkish" data-action="filter" data-outcome="any" title="Show every case, failed first">46% of the points pass.</button>')
    expect(mixed).not.toContain('data-outcome="failed" title="Show the cases with this outcome">3 points fail.')
    expect(block).toContain('<button type="button" class="po-linkish" data-action="filter" data-outcome="waiting" title="Show the cases with an outcome waiting for review">3 outcomes wait for review.</button>')
    const noCases: PlanFacts = { ...samplePlan(), suites: [], points: [], results: [] }
    expect(sectionOf(draw(noCases, {}, CRITERIA), "gonogo")).not.toContain('data-action="filter"')
  })

  it("shows the plan's dates, days left, iteration and owner", () => {
    expect(block).toContain("Mon 11/23 to Fri 12/11 UTC, 8 days left. Iteration Store\\Release 4. Owner Tester A.")
  })

  it("says how the dates stand when the plan ends today, has ended or has none", () => {
    expect(sectionOf(draw(withPlan({ endDate: "2026-12-04" })), "gonogo")).toContain("Mon 11/23 to Fri 12/4 UTC, 1 day left.")
    expect(sectionOf(draw(withPlan({ endDate: "2026-12-03" })), "gonogo")).toContain("Mon 11/23 to Thu 12/3 UTC, ending today.")
    expect(sectionOf(draw(withPlan({ startDate: null, endDate: null })), "gonogo")).toContain("The plan has no start or end date.")
    expect(sectionOf(draw(withPlan({ startDate: null })), "gonogo")).toContain("Ends Fri 12/11 UTC, 8 days left.")
    expect(sectionOf(draw(withPlan({ endDate: null })), "gonogo")).toContain("From Mon 11/23 UTC, with no end date.")
  })

  it("marks a plan past its end date beside the verdict", () => {
    const past = sectionOf(draw(withPlan({ endDate: "2026-12-01" })), "gonogo")
    expect(past).toMatch(/<span>No go<\/span><span class="po-chip">2 days past end<\/span><\/h3>/)
    expect(past).toContain("Mon 11/23 to Tue 12/1 UTC. Iteration")
    expect(sectionOf(draw(withPlan({ endDate: "2026-12-02" })), "gonogo")).toContain('<span class="po-chip">1 day past end</span>')
    expect(block).not.toContain("po-chip")
  })

  it("shows a plan its team closed as closed on its end date in place of the verdict, with its criteria as they stood", () => {
    const closed = sectionOf(draw(withPlan({ active: false, endDate: "2026-12-02" })), "gonogo")
    expect(closed).toContain('<div class="po-band po-closed">')
    expect(closed).toContain('<svg class="po-icon po-icon-closed"')
    expect(closed).toContain("<span>Closed Wed 12/2 UTC</span></h3>")
    expect(closed).not.toContain("<span>No go</span>")
    expect(closed).not.toContain("po-chip")
    expect(closed).toContain("Mon 11/23 to Wed 12/2 UTC. Iteration")
    expect(closed).toContain("Every Bug of severity 1 to 2, or with no severity, is Closed.")
    expect(closed).toContain('<p class="po-pass">')
  })

  it("says only Closed when the team closed the plan before its end date or it has none", () => {
    const early = sectionOf(draw(withPlan({ active: false })), "gonogo")
    expect(early).toContain("<span>Closed</span></h3>")
    expect(early).toContain("Mon 11/23 to Fri 12/11 UTC. Iteration")
    expect(early).not.toContain("days left")
    expect(sectionOf(draw(withPlan({ active: false, endDate: null })), "gonogo")).toContain("<span>Closed</span></h3>")
  })

  it("shows no verdict and no criterion, with the reason, when the page cannot read the criteria", () => {
    const withheld = sectionOf(draw(samplePlan(), {}, DEFAULT_SETTINGS, WHY), "gonogo")
    expect(withheld).toContain('<div class="po-band po-withheld">')
    expect(withheld).toContain('<h3 class="po-verdict"><svg class="po-icon po-icon-closed"')
    expect(withheld).toContain("<span>No verdict</span></h3>")
    expect(withheld).not.toContain("<span>No go</span>")
    expect(withheld).not.toContain('class="po-criteria"')
    expect(withheld).toContain(`<p class="po-withheld-why">${WHY}</p>`)
    expect(withheld).toContain('<p class="po-pass">')
    const closed = sectionOf(draw(withPlan({ active: false }), {}, DEFAULT_SETTINGS, WHY), "gonogo")
    expect(closed).toContain("<span>Closed</span></h3>")
    expect(closed).toContain(`<p class="po-withheld-why">${WHY}</p>`)
  })

  it("gives the verdict as the one heading of the band, so a screen reader can go to it, in tabs as on the page", () => {
    for (const html of [block, sectionOf(draw(samplePlan(), { layout: "tabs" }), "gonogo")]) {
      expect(count(html, /<h3 class="po-verdict">/g)).toBe(1)
      expect(html.indexOf('<h3 class="po-verdict">')).toBeLessThan(html.indexOf('class="po-pass"'))
    }
    expect(block).not.toContain('<p class="po-verdict">')
  })

  const decided = (html: string) => /<p class="po-signed">.*?<\/p>/.exec(sectionOf(html, "gonogo"))?.[0] ?? ""
  const heading = (html: string) => /<h3 class="po-verdict">.*?<span>(.*?)<\/span>/.exec(sectionOf(html, "gonogo"))?.[1]
  const tone = (html: string) => /<div class="po-band ([\w-]+)">/.exec(sectionOf(html, "gonogo"))?.[1]
  const see = (words: string) => `<button type="button" class="po-linkish" data-action="section" data-section="signoff">${words}</button>`
  const MEETS: PlanSettings = { version: 1, criteria: [{ kind: "failed", atMost: 5 }], readyForRetest: "Resolved" }
  const [signoff] = samplePlan().signoffs
  const { decision: _decision, criteria: _criteria, ...undecided } = signoff
  const goes = { ...signoff, name: "Reviewer C", decision: "go" as const, at: "2026-12-03T09:00:00.000Z" }
  const signed = (signoffs: PlanFacts["signoffs"], settings = DEFAULT_SETTINGS, view: Partial<PageView> = {}) => draw({ ...samplePlan(), signoffs }, view, settings)

  it("says only whether the exit criteria are met until someone decides, and never Go or No go", () => {
    const unmet = signed([])
    expect([heading(unmet), tone(unmet)]).toEqual(["Exit criteria not met", "po-nogo"])
    expect(decided(unmet)).toBe(`<p class="po-signed">No one has decided Go or No go yet. ${see("Open Sign-off")}</p>`)
    const met = signed([], MEETS)
    expect([heading(met), tone(met)]).toEqual(["Exit criteria met", "po-go"])
  })

  it("says Go once someone decides it, and how many exit criteria are not met", () => {
    const go = signed([goes])
    expect([heading(go), tone(go)]).toEqual(["Go, with 5 exit criteria not met", "po-excepted"])
    expect(decided(go)).toBe(`<p class="po-signed">Reviewer C decided Go on Thu 12/3, 9:00 AM UTC. ${see("See the sign-off")}</p>`)
    expect(sectionOf(go, "gonogo")).toContain("4 Bugs do not meet the exit criteria")
    expect(heading(signed([goes], { ...MEETS, criteria: [{ kind: "failed", atMost: 0 }, ...MEETS.criteria] }))).toBe("Go, with 1 exit criterion not met")
    const clean = signed([goes], MEETS)
    expect([heading(clean), tone(clean)]).toEqual(["Go", "po-go"])
  })

  it("says No go once someone decides it, even when the exit criteria are met", () => {
    for (const settings of [DEFAULT_SETTINGS, MEETS]) {
      const no = signed([signoff], settings)
      expect([heading(no), tone(no)]).toEqual(["No go", "po-nogo"])
    }
  })

  it("stays at No go while one person's No go stands, names them and counts the others", () => {
    const another = { ...goes, name: "Reviewer D" }
    const split = signed([signoff, goes, another])
    expect(heading(split)).toBe("No go")
    expect(decided(split)).toBe(`<p class="po-signed">Reviewer A decided No go on Wed 12/2, 5:00 PM UTC. 2 others decided Go. ${see("See the sign-offs")}</p>`)
    const withdrawn = signed([{ ...signoff, withdrawn: { id: 8, at: "2026-12-03T13:00:00.000Z", reason: "Fixed." } }, goes])
    expect(heading(withdrawn)).toBe("Go, with 5 exit criteria not met")
    expect(decided(signed([goes, { ...another, at: "2026-12-03T08:00:00.000Z" }]))).toContain("Reviewer C decided Go on Thu 12/3, 9:00 AM UTC. 1 other decided Go.")
  })

  it("gives the exit criteria not met when the decision was made only when they have changed since", () => {
    expect(decided(signed([{ ...goes, criteria: { unmet: 0, of: 5 } }]))).toContain("Reviewer C decided Go on Thu 12/3, 9:00 AM UTC, with all 5 exit criteria met then.")
    expect(decided(signed([{ ...goes, criteria: { unmet: 2, of: 5 } }]))).toContain(", with 2 of 5 exit criteria not met then.")
    expect(decided(signed([goes]))).not.toContain("then.")
  })

  it("takes no decision from a sign-off made before the page asked for one", () => {
    for (const verdict of ["go", "noGo"] as const) {
      const old = signed([{ ...undecided, verdict }])
      expect(heading(old)).toBe("Exit criteria not met")
      expect(decided(old)).toBe(`<p class="po-signed">No one has decided Go or No go yet. Reviewer A signed off on Wed 12/2, 5:00 PM UTC, before a sign-off recorded a decision. ${see("See the sign-off")}</p>`)
    }
    expect(heading(signed([undecided, goes]))).toBe("Go, with 5 exit criteria not met")
  })

  it("keeps who decided on a plan its team closed and on one with no verdict, under their own headlines", () => {
    const closed = draw({ ...withPlan({ active: false }), signoffs: [goes] })
    expect(heading(closed)).toBe("Closed")
    expect(decided(closed)).toContain("Reviewer C decided Go on ")
    expect(decided(draw({ ...withPlan({ active: false }), signoffs: [] }))).toBe("")
    const withheld = draw({ ...samplePlan(), signoffs: [goes] }, {}, DEFAULT_SETTINGS, WHY)
    expect(heading(withheld)).toBe("No verdict")
    expect(decided(withheld)).toContain("Reviewer C decided Go on ")
    expect(decided(draw({ ...samplePlan(), signoffs: [] }, {}, DEFAULT_SETTINGS, WHY))).toBe("")
  })

  it("says the verdict in one line, as the heading reads it", () => {
    const line = (facts: PlanFacts, settings = DEFAULT_SETTINGS) => verdictLine(overview(facts, settings, SAMPLE_SINCE), VIEW)
    expect(line(samplePlan(), CRITERIA)).toBe("No go.")
    expect(line({ ...samplePlan(), signoffs: [] }, CRITERIA)).toBe("Exit criteria not met.")
    expect(line(withPlan({ active: false, endDate: "2026-12-02" }))).toBe("Closed Wed 12/2 UTC.")
    expect(line(withPlan({ active: false }))).toBe("Closed.")
    expect(verdictLine(overview(samplePlan(), DEFAULT_SETTINGS, SAMPLE_SINCE, WHY), VIEW)).toBe("No verdict.")
    expect(verdictLine(overview(withPlan({ active: false }), DEFAULT_SETTINGS, SAMPLE_SINCE, WHY), VIEW)).toBe("Closed.")
  })

  it("tells a screen reader the verdict when it changed on the plan that stayed open, and nothing otherwise", () => {
    const was = { plan: 41, line: "No go." }
    expect(verdictNews(was, { plan: 41, line: "Go." })).toBe("Go.")
    expect(verdictNews(was, { plan: 41, line: "Closed." })).toBe("Closed.")
    expect(verdictNews(was, { plan: 41, line: "No go." })).toBe("")
    expect(verdictNews(was, { plan: 42, line: "Go." })).toBe("")
    expect(verdictNews(undefined, { plan: 41, line: "Go." })).toBe("")
  })

  it("shows the counts as a bar and in words, each outcome of the legend showing its cases", () => {
    expect(block).toContain('<svg class="po-bar"')
    expect(block).toContain("6 of 13 applicable points pass (46%).")
    expect(block).toContain('<p class="po-rate">The rate counts the 1 point not run, while the Progress report in Test Plans counts only the points that ran, so the two rates can differ.</p>')
    expect(block).toContain('data-action="filter" data-outcome="failed" title="Show the cases with this outcome"><span class="po-swatch po-failed"></span>Failed 3 (23%)</button>')
  })
})

describe("about this plan", () => {
  const about = sectionOf(page, "about")

  it("shows the plan's description, made safe, closed until the viewer opens it", () => {
    expect(about).toContain('<details class="po-details po-about" data-keep="about"><summary>About this plan</summary><div class="po-description">')
    expect(about).toContain("<p>Shoppers can pay by card, by gift card and by saved card before the holiday release.</p>")
    expect(about).toContain("<h3>In scope</h3><ul><li>")
    expect(about).toContain('<a href="https://example.test/test-cards" target="_blank" rel="noopener noreferrer">the shared test cards</a>')
    expect(sectionOf(draw(samplePlan(), { open: ["about"] }), "about")).toContain('data-keep="about" open>')
  })

  it("says so when the plan has no description", () => {
    for (const description of ["", " ", "<p>&nbsp;</p>", "<script>x()</script>"]) {
      expect(sectionOf(draw(withPlan({ description })), "about")).toContain('<p class="po-empty">The plan has no description yet.</p>')
    }
  })
})

describe("the What is needed band", () => {
  const band = sectionOf(page, "needs")

  it("lists the Bugs that do not meet the exit criteria, the blocked cases and the retest queue, in that order", () => {
    const headings = [...band.matchAll(/<h3>([^<]+)</g)].map(m => m[1].trim())
    expect(headings).toEqual(["Bugs that do not meet the exit criteria", "Blocked cases", "Retest queue"])
    expect(count(band, /<li>/g)).toBe(4 + 3 + 2)
  })

  it("says which linked work item a Bug that holds is under", () => {
    expect(band).toContain("Bug 208, severity 2, priority 2, New, under User Story 303</div>")
    expect(band).not.toContain("Bug 201, severity 2, priority 1, Resolved, target Tue 12/8 UTC, 2 cases failed or blocked, under")
  })

  it("names a Bug's priority beside its severity, and says when it has none", () => {
    expect(band).toContain("Bug 205, no severity, no priority, New")
    expect(band).toContain("Bug 203, severity 1, priority 1, Active")
  })

  it("names the owner of each", () => {
    expect(band).toContain("Card payment declined for a valid card")
    expect(band).toContain("Gift card service times out")
    expect(band).toContain("Waiting for a test voucher from the payments team")
    expect(band).toContain("No Bug or comment of its latest result says what it waits on")
    expect(count(band, /<span class="po-who"><span class="po-hidden">Owner: <\/span>Developer A<\/span>/g)).toBe(1)
    expect(count(band, /<span class="po-who"><span class="po-hidden">Owner: <\/span>Tester A<\/span>/g)).toBe(4)
  })

  it("says so when a list is empty", () => {
    const quiet = sectionOf(draw(samplePlan(), {}, { version: 1, criteria: [{ kind: "failed", atMost: 5 }], readyForRetest: "Ready" }), "needs")
    expect(quiet).toContain("No Bug fails the exit criteria.")
    expect(quiet).toContain("No case waits for a retest.")
  })
})

describe("the sections", () => {
  it("shows outcomes per suite, totals with sub-suites and each case's runs", () => {
    const outcomes = sectionOf(page, "outcomes")
    expect(outcomes).toContain('<th scope="row" class="po-d0">Checkout release</th><td class="po-num">6</td><td class="po-num">3</td><td class="po-num">3</td><td class="po-num">1</td>')
    for (const words of ["Round 1: 2 of 2 runs passed<br>Round 2: 1 of 1 run passed", "Round 1: 0 of 3 runs passed", "Round 2: 0 of 1 run passed", "Not run yet"]) expect(outcomes).toContain(words)
    expect(outcomes).toContain('<a href="https://example.test/items/7" target="_blank" rel="noopener noreferrer">Requirement 7</a>')
  })

  it("lists each case with its worst outcome, failed first, under a filter, a sort and a count", () => {
    const outcomes = sectionOf(page, "outcomes")
    const ids = (html: string) => [...html.matchAll(/<th scope="row"><a href="https:\/\/example\.test\/items\/(\d+)"/g)].map(m => Number(m[1]))
    expect(ids(outcomes)).toEqual([102, 103, 109, 104, 111, 105, 101, 107, 108, 110, 106])
    for (const control of ['data-cases="text"', 'data-cases="outcome"', 'data-cases="sort"']) expect(outcomes).toContain(control)
    expect(outcomes).toMatch(/<label[^>]*>Find a case <input type="search"/)
    expect(outcomes).toContain('<p class="po-shown" id="po-cases-shown" role="status">Showing 11 of 11 cases.</p>')
    expect(outcomes).toContain('<th scope="col" aria-sort="descending">Outcome</th>')
    expect(outcomes).toMatch(/<div class="po-tablebox" id="po-cases-box" tabindex="0" role="region" aria-label="Cases">/)
    expect(outcomes).toMatch(/<tr class="po-row-failed"><td><span class="po-tag"><span class="po-swatch po-failed"><\/span>Failed<\/span><\/td>/)
    expect(outcomes).not.toContain('class="po-group"')
    expect(outcomes).toMatch(/<details class="po-details" data-keep="cases">/)
    expect(sectionOf(draw(samplePlan(), { open: ["cases"] }), "outcomes")).toMatch(/<details class="po-details" data-keep="cases" open>/)
  })

  it("finds cases by title or suite, by outcome, and sorts them by title", () => {
    const o = overview(samplePlan(), DEFAULT_SETTINGS, SAMPLE_SINCE)
    const url = (id: number) => `https://example.test/items/${id}`
    const ids = (filter: Partial<CaseFilter>) => {
      const t = caseTable(o, { ...ANY_CASE, ...filter }, url)
      return { ids: [...t.html.matchAll(/<th scope="row"><a href="https:\/\/example\.test\/items\/(\d+)"/g)].map(m => Number(m[1])), words: t.words, html: t.html }
    }
    expect(ids({ text: "SAVED" }).ids).toEqual([109, 107, 108, 110])
    expect(ids({ text: "saved" }).words).toBe("Showing 4 of 11 cases.")
    expect(ids({ text: "104" }).ids).toEqual([104])
    expect(ids({ outcome: "notRun" }).ids).toEqual([105])
    expect(ids({ outcome: "blocked" }).ids).toEqual([103, 104, 111])
    expect(ids({ outcome: "waiting" }).ids).toEqual([102, 101, 110])
    const byTitle = ids({ sort: "title" })
    expect(byTitle.ids).toEqual([104, 110, 103, 109, 105, 111, 106, 108, 102, 107, 101])
    expect(byTitle.html).toContain('<th scope="col" aria-sort="ascending">Case</th>')
    expect(byTitle.html).not.toContain('aria-sort="descending"')
    expect(ids({ sort: "suite" }).ids).toEqual([101, 102, 103, 104, 105, 106, 111, 107, 108, 109, 110])
    const none = ids({ text: "no such case" })
    expect(none.ids).toEqual([])
    expect(none.words).toBe("Showing 0 of 11 cases.")
    expect(none.html).toContain("No case matches.")
    expect(caseTable(o, { ...ANY_CASE, text: "<b>" }, url).html).not.toContain("<b>")
  })

  it("offers the outcome Waiting for review only when an outcome waits, or when the viewer chose it", () => {
    expect(sectionOf(page, "outcomes")).toContain('<option value="waiting">Waiting for review</option></select>')
    expect(sectionOf(draw(unreviewed()), "outcomes")).not.toContain('value="waiting"')
    const chosen = draw(unreviewed(), { cases: { ...ANY_CASE, outcome: "waiting" } })
    expect(sectionOf(chosen, "outcomes")).toContain('<option value="waiting" selected>Waiting for review</option>')
    expect(sectionOf(chosen, "outcomes")).toContain("Showing 0 of 11 cases.")
  })

  it("draws the trend with its forecast and table, or says why not", () => {
    const trend = sectionOf(page, "trend")
    expect(trend).toContain('<svg class="po-trend"')
    expect(trend).toContain("At the pace of the last 7 days, 9 of 13 applicable points pass by Fri 12/11 UTC. Analytics counts each day in the organization's time zone.</p>")
    expect(trend).toContain(">End Fri 12/11 UTC</text>")
    expect(trend).toContain("Show the trend as a table")
    expect(sectionOf(draw({ ...samplePlan(), trend: null }), "trend")).toContain("Analytics could not be read, so the trend is not shown.")
    expect(sectionOf(draw({ ...samplePlan(), trend: [] }), "trend")).toContain("Analytics has no daily snapshot of this plan yet.")
    const one = sectionOf(draw({ ...samplePlan(), trend: samplePlan().trend!.slice(0, 1) }), "trend")
    expect(one).toContain("The trend needs snapshots from two days to draw a line.")
    expect(one).not.toContain("<svg")
    expect(sectionOf(draw(withPlan({ endDate: null })), "trend")).toContain("The plan has no end date, so there is no forecast.")
    expect(sectionOf(draw(withPlan({ endDate: "2026-12-01" })), "trend")).toContain("The plan's end date has passed, so there is no forecast.")
  })

  it("ranks the Bugs the plan found, with their severity, priority, state, target date and cases", () => {
    const [found] = sectionOf(page, "bugs").split("<h3>Under test</h3>")
    expect([...found.matchAll(/<tr><td class="po-bugtitle"><a href="https:\/\/example\.test\/items\/(\d+)"/g)].map(m => Number(m[1]))).toEqual([203, 202, 208, 205, 201, 204])
    expect(found).toContain('<th scope="col">Severity</th><th scope="col">Priority</th><th scope="col">State</th>')
    expect(found).toContain('<td class="po-nowrap">Severity 1</td><td class="po-nowrap">Priority 1</td><td>Active</td>')
    expect(found).toContain('<td class="po-nowrap">No severity</td><td class="po-nowrap">No priority</td><td>New</td>')
    expect(found).toContain('<td class="po-nowrap">Tue 12/8 UTC</td>')
    expect(found).toContain("Pay by saved card")
    expect(count(found, /<span>Not met<\/span>/g)).toBe(4)
    expect(found).toContain("The Bugs a test of this plan found, open first, then ready for retest, then Closed, each by priority and then by most cases failed or blocked. A case counts under each Bug the latest result of its failed or blocked point links, or under each Bug the case links by Tests or Tested By when that result links none.")
  })

  it("counts as found a Bug whose parent is a work item linked to the plan, and names that work item", () => {
    const [found] = sectionOf(page, "bugs").split("<h3>Under test</h3>")
    expect(found).toContain("A Bug whose parent is a work item linked to the plan counts as found too.")
    const rowOf = (html: string) => html.slice(html.indexOf("items/208"), html.indexOf("</tr>", html.indexOf("items/208")))
    const row = rowOf(found)
    expect(row).toContain('<span class="po-id">208</span><div class="po-under">Under <a href="https://example.test/items/303" target="_blank" rel="noopener noreferrer">User Story 303</a></div>')
    expect(row).toContain("<span>Not met</span>")
    expect(row).toContain('<td class="po-bugcases"><span class="po-muted">No case</span></td>')
    expect(rowOf(sectionOf(draw({ ...samplePlan(), tasks: [] }), "bugs"))).toContain(">Work item 303</a></div>")
    const none = sectionOf(draw({ ...samplePlan(), bugs: samplePlan().bugs.filter(b => b.under === null) }), "bugs")
    expect(none).not.toContain("counts as found too")
    expect(none).not.toContain("po-under")
  })

  it("lists a Bug's cases one to a line, and more than three behind a count that opens", () => {
    const [found] = sectionOf(page, "bugs").split("<h3>Under test</h3>")
    expect(found).toMatch(/<ul class="po-cases"><li><a [^>]+>[^<]+<\/a> on Chrome<\/li><li><a /)
    const many = { ...samplePlan(), bugs: samplePlan().bugs.map(b => (b.id === 201 ? { ...b, caseIds: [101, 102, 103, 104, 105, 106] } : b)) }
    const [manyFound] = sectionOf(draw(many), "bugs").split("<h3>Under test</h3>")
    const row = manyFound.slice(manyFound.indexOf("items/201"), manyFound.indexOf("</tr>", manyFound.indexOf("items/201")))
    expect(row).toMatch(/<details class="po-more"><summary>\d+ cases<\/summary><ul class="po-cases">/)
    expect(count(row, /<li>/g)).toBeGreaterThan(3)
  })

  it("names the configurations a Bug was found on when the plan has more than one, and none for a case it is only linked to", () => {
    const [found, underTest] = sectionOf(page, "bugs").split("<h3>Under test</h3>")
    expect(found).toContain('<li><a href="https://example.test/items/103" target="_blank" rel="noopener noreferrer">Pay by card</a> on Chrome</li>')
    expect(found).toContain('<li><a href="https://example.test/items/109" target="_blank" rel="noopener noreferrer">Pay by saved card</a> on Chrome</li>')
    expect(underTest).not.toContain(" on ")
    const facts = samplePlan()
    const both = { ...facts, results: facts.results.map(r => (r.pointId === 6 ? { ...r, bugIds: [201] } : r)) }
    const [bothFound] = sectionOf(draw(both), "bugs").split("<h3>Under test</h3>")
    expect(bothFound).toContain(">Pay by card</a> on Chrome and Edge</li>")
    const linked = { ...facts, bugs: facts.bugs.map(b => (b.id === 201 ? { ...b, caseIds: [...b.caseIds, 101] } : b)) }
    expect(sectionOf(draw(linked), "bugs")).toContain(">Sign in with email</a></li>")
  })

  it("names no configuration in the Bugs view when the plan has one", () => {
    const facts = samplePlan()
    const one = { ...facts, points: facts.points.map(p => ({ ...p, configuration: "Chrome" })), results: facts.results.map(r => ({ ...r, configuration: "Chrome" })) }
    const bugs = sectionOf(draw(one), "bugs")
    expect(bugs).toContain(">Pay by card</a></li>")
    expect(bugs).not.toContain("</a> on ")
  })

  it("shows a Bug's target date as a day of the viewer's time zone and names the zone", () => {
    const due = { ...samplePlan(), bugs: samplePlan().bugs.map(b => (b.id === 201 ? { ...b, targetDate: "2026-12-20" } : b)) }
    const html = draw(due, { timeZone: "America/Chicago" })
    expect(sectionOf(html, "bugs")).toContain('<td class="po-nowrap">Sun 12/20 CST</td>')
    expect(sectionOf(html, "needs")).toContain("Bug 201, severity 2, priority 1, Resolved, target Sun 12/20 CST, 2 cases failed or blocked")
  })

  it("says when a Bug has no target date", () => {
    const noDate = { ...samplePlan(), bugs: samplePlan().bugs.map(b => ({ ...b, targetDate: null })) }
    expect(sectionOf(draw(noDate), "bugs")).toContain('<span class="po-muted">No target date</span>')
    expect(sectionOf(draw(noDate), "bugs")).not.toContain(">None<")
  })

  it("shows the configuration Azure DevOps makes by a short name, with its whole name on hover", () => {
    const raw = "Default configuration created @ 11/20/2026 10:15:04 AM"
    const facts = samplePlan()
    const renamed: PlanFacts = {
      ...facts,
      points: facts.points.map(p => (p.configuration === "Chrome" ? { ...p, configuration: raw } : p)),
      results: facts.results.map(r => (r.configuration === "Chrome" ? { ...r, configuration: raw } : r)),
    }
    const html = draw(renamed)
    const shown = `<span title="${raw}">Default</span>`
    for (const id of ["retest", "blocked", "builds", "bugs"]) expect(sectionOf(html, id)).toContain(shown)
    expect(sectionOf(html, "needs")).toContain(shown)
    expect(html).not.toMatch(new RegExp(`>${raw}<`))
  })

  it("lists apart the Bugs the cases only test, open before ready for retest, which do not count toward the exit criteria", () => {
    const [, underTest] = sectionOf(page, "bugs").split("<h3>Under test</h3>")
    expect([...underTest.matchAll(/<tr><td class="po-bugtitle"><a href="https:\/\/example\.test\/items\/(\d+)"/g)].map(m => Number(m[1]))).toEqual([207, 206])
    expect(underTest).toContain("They do not count toward the exit criteria.")
    expect(underTest).not.toContain(">Exit criteria</th>")
    expect(underTest).toContain("Linked cases failed or blocked")
    expect(underTest).not.toContain(">Cases failed or blocked<")
    expect(underTest).toContain("No result of this plan names them.")
    expect(count(underTest, /<span>Not met<\/span>/g)).toBe(0)
    const none = sectionOf(draw({ ...samplePlan(), bugs: [], underTest: [] }), "bugs")
    expect(none).toContain("No test of this plan has found a Bug.")
    expect(none).toContain("No case tests a Bug that this plan did not find.")
  })

  it("names each Bug by its own type, such as an Issue in a Basic project", () => {
    const facts = samplePlan()
    const html = draw({ ...facts, bugs: facts.bugs.map(b => ({ ...b, type: "Issue" })), underTest: facts.underTest.map(b => ({ ...b, type: "Issue" })) })
    const needs = sectionOf(html, "needs")
    expect(needs).toContain("Issue 208, severity 2, priority 2, New, under User Story 303</div>")
    expect(needs).not.toMatch(/>Bug \d+</)
    expect(needs).not.toMatch(/Bug \d+, severity/)
    expect(sectionOf(html, "gonogo")).toContain('title="Gift card service times out">Issue 203</a>')
    expect(html.slice(html.indexOf('class="po-print"'))).toContain("<li>Issue 201, Card payment declined for a valid card.")
    expect(html.slice(html.indexOf('class="po-print"'))).not.toMatch(/<li>Bug \d+,/)
  })

  it("keeps the name of an outcome counted as failed, such as Inconclusive, in the retest queue", () => {
    const facts = samplePlan()
    const inconclusive = { ...facts, points: facts.points.map(p => (p.outcome === "failed" ? { ...p, outcomeName: "Inconclusive" } : p)) }
    const html = draw(inconclusive)
    const retest = sectionOf(html, "retest")
    expect(retest).toContain('<span class="po-swatch po-failed"></span>Inconclusive</span>')
    expect(retest).not.toContain('<span class="po-swatch po-failed"></span>Failed</span>')
    expect(sectionOf(html, "needs")).toContain(", inconclusive. ")
    expect(sectionOf(html, "needs")).not.toContain(", failed. ")
  })

  it("lists the retest queue with the state that fills it", () => {
    const retest = sectionOf(page, "retest")
    expect(retest).toContain("Failed or blocked cases whose Bug is Resolved, ready for a retest. A Bug a test found is retested only on the configurations where it was found.</p>")
    expect(count(retest, /<tr><td>/g)).toBe(2)
  })

  it("says when the state is the project's retest default, and who set it when", () => {
    const html = draw(samplePlan(), { timeZone: "America/Denver", retestDefault: { by: "Reviewer <A>", at: "2026-12-03T16:00:00.000Z" } }, defaultsFor("Ready for test"))
    expect(sectionOf(html, "retest")).toContain(
      "Failed or blocked cases whose Bug is Ready for test, ready for a retest. A Bug a test found is retested only on the configurations where it was found. " +
      "The plan has no exit criteria of its own, so the state is the project's retest default, set by Reviewer &lt;A&gt; on Thu 12/3, 9:00 AM MST.</p>",
    )
    expect(sectionOf(draw(samplePlan(), { retestDefault: { by: "Reviewer A", at: "" } }), "retest")).toContain(
      "so the state is the project's retest default, set by Reviewer A.</p>",
    )
    expect(sectionOf(draw(samplePlan(), { retestDefault: { by: "", at: "" } }), "retest")).toContain(
      "so the state is the project's retest default, set by someone.</p>",
    )
  })

  it("says why the retest queue stays empty when the project's Bug types have no state for it, in its section and in the band", () => {
    const scrum: PlanFacts = { ...samplePlan(), bugStates: ["New", "Approved", "Committed", "Done", "Removed"] }
    const html = draw(scrum, {}, defaultsFor(""))
    const words = escapeHtml("The project's Bug types have no state in the Resolved category, so the retest queue stays empty until the exit criteria name a Bug state for it.")
    expect(sectionOf(html, "retest")).toContain(`<p class="po-notes">${words}</p>`)
    expect(sectionOf(html, "retest")).toContain("Failed or blocked cases whose Bug is in the state the exit criteria name for a retest.")
    expect(sectionOf(html, "retest")).not.toContain("No case waits for a retest.")
    expect(sectionOf(html, "needs")).toContain(`<p class="po-notes">${words}</p>`)
  })

  it("says why the retest queue stays empty when the plan names a state no Bug type has, and says nothing when one has it", () => {
    const agile: PlanFacts = { ...samplePlan(), bugStates: ["New", "Active", "Resolved", "Closed"] }
    const typo = draw(agile, {}, { ...DEFAULT_SETTINGS, readyForRetest: "Ready <for> retest" })
    const words = "The project&#39;s Bug types have no state named Ready &lt;for&gt; retest, so the retest queue stays empty until the exit criteria name one they have."
    expect(sectionOf(typo, "retest")).toContain(`<p class="po-notes">${words}</p>`)
    expect(sectionOf(typo, "needs")).toContain(`<p class="po-notes">${words}</p>`)
    for (const html of [draw(agile), page]) expect(html).not.toContain("stays empty until")
  })

  it("lists each blocked case, what it waits on and who owns that", () => {
    const blocked = sectionOf(page, "blocked")
    expect(count(blocked, /<tr><td>/g)).toBe(3)
    expect(blocked).toContain("Waiting for a test voucher from the payments team")
    expect(blocked).toContain("Each blocked point and what it waits on: the Bugs its latest result links, or else the first sentence of that result's comment.")
    expect(blocked).not.toContain("needs a rerun")
  })

  it("says when a Bug a blocked case waits on is Closed, so its tester owns the rerun", () => {
    const facts = samplePlan()
    const closed = { ...facts, bugs: facts.bugs.map(b => b.id === 203 ? { ...b, state: "Closed", stateCategory: "Completed" as const } : b) }
    const blocked = sectionOf(draw(closed), "blocked")
    expect(blocked).toContain(`Waits on ${itemLink(203, "Bug 203")}, Gift card service times out, now Closed, so the case needs a rerun`)
    const row = blocked.slice(blocked.indexOf("Gift card service times out"))
    expect(row.slice(0, row.indexOf("</tr>"))).toContain("Tester B")
  })

  it("lists the work items linked to the plan with each one's type, or says there are none", () => {
    const linked = sectionOf(page, "linked")
    expect(linked).toContain("Load test data for gift cards")
    expect(linked).toContain("3 work items are linked to the test plan: Task 2, User Story 1.")
    expect(linked).toContain("<td>Task</td>")
    expect(linked).toContain("<td>User Story</td>")
    const tasksOnly = { ...samplePlan(), tasks: samplePlan().tasks.filter(t => t.type === "Task") }
    expect(sectionOf(draw(tasksOnly), "linked")).toContain("2 work items are linked to the test plan: Task 2.")
    expect(sectionOf(draw({ ...samplePlan(), tasks: [] }), "linked")).toContain("No work item is linked to the test plan.")
  })

  it("shows what changed since yesterday", () => {
    const since = sectionOf(page, "since")
    expect(since).toContain("The 24 hours since Wed 12/2, 3:00 PM UTC.")
    expect(since).toContain("6 results were recorded.")
    expect(count(since, /<tr><td>/g)).toBe(4 + 3)
    expect(since).toContain("Not filed yet")
    expect(sectionOf(draw({ ...samplePlan(), bugStatesBefore: null }), "since")).toContain("Azure DevOps could not say what state each Bug was in yesterday, so Bug changes are not shown.")
  })

  it("says how many results since yesterday are in a roll-up run, which is left out", () => {
    // A roll-up of each point's latest result, all but the first completed before yesterday began.
    const rolledUp = (sinceYesterday: number) => {
      const facts = samplePlan()
      const latest = new Map<number, Result>()
      for (const r of facts.results) if (r.pointId !== null && (latest.get(r.pointId)?.completed ?? "") < r.completed) latest.set(r.pointId, r)
      const rollUp = [...latest.values()].map((r, i) => ({ ...r, id: 900 + i, runId: 9, runName: "Sign-off copy", completed: i < sinceYesterday ? "2026-12-03T18:00:00.000Z" : "2026-12-01T09:00:00.000Z" }))
      return sectionOf(draw({ ...facts, results: [...facts.results, ...rollUp] }), "since")
    }
    expect(rolledUp(12)).toContain("6 results were recorded. 12 more are in a run that records again what other runs recorded, such as a roll-up for a sign-off, so they are left out.")
    expect(rolledUp(1)).toContain("6 results were recorded. 1 more is in a run that records again what other runs recorded, such as a roll-up for a sign-off, so it is left out.")
    expect(sectionOf(page, "since")).not.toContain("roll-up")
  })

  it("shows the builds, latest first, and the configurations when there is more than one", () => {
    const builds = sectionOf(page, "builds")
    expect(builds).toContain("The latest result of each point in each build, the build with the latest result first.")
    expect(builds).toContain("A run that records again what other runs recorded, such as a roll-up for a sign-off, is left out. A run whose name starts with Roll-up counts as one when other runs have each of its points.")
    expect(builds).not.toContain("earlier result")
    expect(builds.indexOf("4.2.3")).toBeLessThan(builds.indexOf("4.2.2"))
    expect(builds).toContain("<h3>Configurations</h3>")
    const chromeOnly = { ...samplePlan(), points: samplePlan().points.filter(p => p.configuration === "Chrome") }
    expect(sectionOf(draw(chromeOnly), "builds")).toContain("Every point runs on Chrome.")
  })

  it("says under the builds how many earlier results of a point in the same row it leaves out", () => {
    const plan = samplePlan()
    const built = plan.results.find(r => r.build !== null && r.pointId !== null)!
    const before = (r: typeof built, hours: number) => ({ ...r, id: 90000 + hours, outcome: "failed" as const, completed: new Date(Date.parse(r.completed) - hours * 3600000).toISOString() })
    const once = sectionOf(draw({ ...plan, results: [...plan.results, before(built, 1)] }), "builds")
    expect(once).toContain('<p class="po-muted">The counts leave out 1 earlier result, replaced by a later result of the same point in the same row.</p>')
    const twice = sectionOf(draw({ ...plan, results: [...plan.results, before(built, 1), before(built, 2)] }), "builds")
    expect(twice).toContain("The counts leave out 2 earlier results, each replaced by a later result of the same point in the same row.")
    expect(twice.indexOf("earlier results")).toBeGreaterThan(twice.indexOf("</table>"))
    expect(twice.indexOf("earlier results")).toBeLessThan(twice.indexOf("<h3>Configurations</h3>"))
  })

  it("shows the sign-offs and a form to sign off as the viewer", () => {
    const signoff = sectionOf(page, "signoff")
    for (const words of ["Reviewer A", "Product owner", "Wed 12/2, 5:00 PM UTC", "38%", "Waiting on the card payment fix."]) expect(signoff).toContain(words)
    expect(signoff).toContain('data-form="signoff"')
    expect(signoff).toContain("Sign off as Reviewer B")
    expect(signoff).toContain('data-action="print"')
  })

  it("says above Sign off how many outcomes wait for review, which the sign-off records", () => {
    const signoff = sectionOf(page, "signoff")
    const line = `<p class="po-review">${REVIEW_LINE}</p>`
    expect(signoff).toContain("The sign-off records your decision with 5 of 5 exit criteria not met, the counts and the outcomes waiting for review, as they stand now.")
    expect(signoff.indexOf(line)).toBeGreaterThan(signoff.indexOf("Sign off as Reviewer B"))
    expect(signoff.indexOf(line)).toBeLessThan(signoff.indexOf('type="submit"'))
    const none = sectionOf(draw(unreviewed()), "signoff")
    expect(none).not.toContain("po-review")
    expect(none).toContain("The sign-off records your decision with 4 of 5 exit criteria not met, and the counts as they stand now.")
  })

  it("lists how many outcomes waited for review at each sign-off, only when one did", () => {
    const head = '<th scope="col" class="po-num">Waiting for review</th>'
    const { review: _, ...before } = samplePlan().signoffs[0]
    const sheet = (html: string) => html.slice(html.indexOf('<div class="po-print">'))
    expect(sectionOf(page, "signoff")).toContain(head)
    expect(sectionOf(page, "signoff")).toContain('<table class="po-table po-signoffs-table">')
    expect(sectionOf(page, "signoff")).toContain('<td class="po-num">38%</td><td class="po-num">2</td>')
    expect(sheet(page)).toContain(head)
    const mixed = draw({ ...samplePlan(), signoffs: [...samplePlan().signoffs, before] })
    expect(sectionOf(mixed, "signoff")).toContain('<td class="po-num">Not recorded</td>')
    const none = { ...before, review: { waiting: 0, of: 13, passed: 0, failed: 0, blocked: 0 } }
    expect(sectionOf(draw({ ...samplePlan(), signoffs: [...samplePlan().signoffs, none] }), "signoff")).toContain('<td class="po-num">38%</td><td class="po-num">0</td>')
    const old = draw({ ...samplePlan(), signoffs: [before] })
    expect(sectionOf(old, "signoff")).not.toContain(head)
    expect(sheet(old)).not.toContain(head)
  })

  it("says each sign-off is also recorded on the plan's work item", () => {
    expect(sectionOf(page, "signoff")).toContain("Each sign-off is also recorded in the Discussion of the plan's work item, which keeps who made it and when.")
  })

  it("keeps what was typed when a sign-off has problems", () => {
    const signoff = sectionOf(draw(samplePlan(), { signoff: { role: "Lead", note: "Ship it.", problems: ["Keep the note to 1000 characters."] } }), "signoff")
    expect(signoff).toContain('value="Lead"')
    expect(signoff).toContain(">Ship it.</textarea>")
    expect(signoff).toContain("Keep the note to 1000 characters.")
  })

  it("does not offer to sign off when the page cannot tell who the viewer is", () => {
    const signoff = sectionOf(draw(samplePlan(), { viewer: "" }), "signoff")
    expect(signoff).not.toContain('data-form="signoff"')
    expect(signoff).toContain("The page could not tell who you are, so it cannot record a sign-off.")
  })
})

describe("checking, replacing and withdrawing a sign-off", () => {
  // On the record: a sign-off of the viewer's that stands, an earlier one of theirs it replaced, and one
  // someone else withdrew.
  const base = samplePlan().signoffs[0]
  const mine = { ...base, name: "Reviewer B", role: "Test lead", at: "2026-12-03T09:00:00.000Z", verdict: "go" as const, id: 9, byId: "id-b", byLogin: "b@example.test" }
  const older = { ...mine, at: "2026-12-02T09:00:00.000Z", verdict: "noGo" as const, id: 5, replaced: { id: 9, at: mine.at } }
  const theirs = { ...base, id: 3, byId: "id-a", byLogin: "a@example.test", withdrawn: { id: 7, at: "2026-12-02T18:00:00.000Z", reason: "Signed the wrong plan." } }
  const facts: PlanFacts = { ...samplePlan(), signoffs: [theirs, older, mine] }
  const asB: Partial<PageView> = { viewerId: "id-b", viewerLogin: "b@example.test" }
  const section = (view: Partial<PageView> = {}, f: PlanFacts = facts) => sectionOf(draw(f, { ...asB, ...view }), "signoff")
  const sheet = (f: PlanFacts) => { const html = draw(f, asB); return html.slice(html.indexOf('<div class="po-print">')) }

  it("offers no sign-off while the page shows no verdict, and still lets the viewer withdraw their own", () => {
    const withheld = (view: Partial<PageView> = {}) => sectionOf(draw(facts, { ...asB, ...view }, DEFAULT_SETTINGS, WHY), "signoff")
    expect(withheld()).not.toContain('data-form="signoff"')
    expect(withheld()).toContain("No sign-off can be recorded while the page shows no verdict.")
    expect(withheld()).toContain('data-action="withdraw" data-entry="9"')
    expect(withheld({ signoff: { decision: "go", role: "Test lead", note: "", problems: [], confirm: true } })).not.toContain('data-form="signoff-confirm"')
    expect(withheld({ withdraw: { id: 9, reason: "", problems: [] } })).toContain('data-form="withdraw"')
  })

  it("says whether each sign-off stands, was replaced or was withdrawn, and why", () => {
    const s = section()
    expect(s).toContain('<th scope="col">Status</th>')
    expect(s).toContain("Withdrawn Wed 12/2, 6:00 PM UTC")
    expect(s).toContain("Reason: Signed the wrong plan.")
    expect(s).toContain("Replaced Thu 12/3, 9:00 AM UTC")
    expect(count(s, /<td>Stands/g)).toBe(1)
  })

  it("says how a sign-off is replaced or withdrawn, and no longer that it cannot be changed", () => {
    expect(section()).not.toContain("cannot be changed")
    expect(section()).toContain("A later sign-off replaces the same person's earlier one, and each person can withdraw their own.")
  })

  it("offers to withdraw only the viewer's own sign-off that stands", () => {
    expect(count(section(), /data-action="withdraw"/g)).toBe(1)
    expect(section()).toContain('data-action="withdraw" data-entry="9"')
    expect(section({ viewerId: "id-c", viewerLogin: "c@example.test" })).not.toContain('data-action="withdraw"')
    // The viewer's sign-in name finds their sign-off when Azure DevOps gives the page no id that matches.
    expect(section({ viewerId: "", viewerLogin: "B@Example.test" })).toContain('data-entry="9"')
  })

  it("asks the viewer to check a sign-off before it is recorded, with all it records", () => {
    const s = section({ signoff: { decision: "go", role: "Test lead", note: "Ship it.", problems: [], confirm: true } })
    expect(s).toContain('data-form="signoff-confirm"')
    expect(s).not.toContain('data-form="signoff"')
    expect(s).not.toContain('name="role"')
    for (const words of [
      "Check the sign-off before it is recorded", "Decision: Go, with 5 of 5 exit criteria not met.", "Reviewer B signs off as Test lead.", "6 of 13 applicable points pass (46%). Points: 6 passed, 3 failed, 3 blocked, 1 not run, 1 not applicable.",
      REVIEW_WORDS, "Note: Ship it.", "It replaces your sign-off of Thu 12/3, 9:00 AM UTC.", "Record the sign-off", 'data-action="signoff-back"',
    ]) expect(s).toContain(words)
  })

  it("says on the check before a sign-off which work items the page could not read", () => {
    const check = { signoff: { decision: "go" as const, role: "Test lead", note: "", problems: [], confirm: true } }
    expect(section(check, { ...facts, unread: [281] })).toContain(
      "<p>The page could not read work item 281, which this plan names, so the verdict may leave out a Bug. " +
      "It may have been deleted, or your account may not have permission to read it.</p>")
    expect(section(check)).not.toContain("the verdict may leave out a Bug")
  })

  it("warns on the check before a sign-off of a Bug the verdict leaves out that a failing case tests", () => {
    const check = { signoff: { decision: "go" as const, role: "Test lead", note: "", problems: [], confirm: true } }
    expect(section(check, { ...facts, testLinks: new Map([[206, [103]]]) })).toContain(
      "<p>Bug 206 would not meet the exit criteria and is tested by a case that fails, but no result of this plan is associated with it, so the verdict leaves it out. " +
      "Associate it with a failed result to count it.</p>")
    expect(section(check)).not.toContain("is tested by a case that fails")
  })

  it("asks for Go or No go with neither chosen, and keeps the choice when the viewer goes back", () => {
    const choices = (view: Partial<PageView>) => [...section(view).matchAll(/<input type="radio" name="decision" value="(\w+)"( checked)?>/g)].map(m => [m[1], !!m[2]])
    expect(choices({})).toEqual([["go", false], ["noGo", false]])
    expect(choices({ signoff: { decision: "noGo", role: "", note: "", problems: ["Give your role."] } })).toEqual([["go", false], ["noGo", true]])
  })

  it("tells a viewer who decides Go, before it is recorded, that someone else's No go keeps the page at No go", () => {
    const check = (decision: "go" | "noGo", signoffs: PlanFacts["signoffs"]) => section({ signoff: { decision, role: "Lead", note: "", problems: [], confirm: true } }, { ...facts, signoffs })
    const no = (name: string, n: number) => ({ ...base, name, id: n, byId: `id-${n}`, byLogin: `${n}@example.test` })
    expect(check("go", [no("Reviewer <C>", 20)])).toContain("<p>Reviewer &lt;C&gt; decided No go, so the page stays at No go until that sign-off is changed or withdrawn.</p>")
    expect(check("go", [no("Reviewer C", 20), no("Reviewer D", 21)])).toContain("so the page stays at No go until those sign-offs are changed or withdrawn.")
    expect(check("noGo", [no("Reviewer C", 20)])).not.toContain("the page stays at No go")
    // The viewer's own No go is the one this sign-off replaces.
    expect(check("go", [{ ...mine, decision: "noGo" as const }])).not.toContain("the page stays at No go")
  })

  it("lists what each sign-off decided beside the exit criteria then, and Not recorded for one that has no decision", () => {
    const { decision: _d, criteria: _c, ...old } = base
    const cells = (s: PlanFacts["signoffs"][number]) => section({}, { ...facts, signoffs: [s] })
    expect(cells({ ...base, decision: "go", criteria: { unmet: 3, of: 5 } })).toContain("<td>Go</td><td>3 of 5 not met</td>")
    expect(cells({ ...base, decision: "noGo", criteria: { unmet: 0, of: 5 } })).toContain("<td>No go</td><td>All 5 met</td>")
    expect(cells(old)).toContain("<td>Not recorded</td><td>Not met</td>")
  })

  it("says nothing of replacing when the viewer has no sign-off that stands", () => {
    const s = section({ viewerId: "id-c", viewerLogin: "c@example.test", signoff: { decision: "go", role: "Lead", note: "", problems: [], confirm: true } })
    expect(s).toContain('data-form="signoff-confirm"')
    expect(s).not.toContain("It replaces")
    expect(s).not.toContain("Note:")
  })

  it("asks why before it withdraws the viewer's sign-off", () => {
    const s = section({ withdraw: { id: 9, reason: "Wrong plan.", problems: ["Keep the reason to 1000 characters."] } })
    expect(s).toContain('data-form="withdraw"')
    expect(s).toContain("Withdraw your sign-off of Thu 12/3, 9:00 AM UTC")
    expect(s).toContain(">Wrong plan.</textarea>")
    expect(s).toContain("Keep the reason to 1000 characters.")
    expect(s).toContain('data-action="withdraw-cancel"')
    expect(s).not.toContain('data-form="signoff"')
  })

  it("draws no form to withdraw a sign-off that is not the viewer's or no longer stands", () => {
    expect(section({ withdraw: { id: 5, reason: "", problems: [] } })).not.toContain('data-form="withdraw"')
    expect(section({ withdraw: { id: 3, reason: "", problems: [] } })).not.toContain('data-form="withdraw"')
    expect(section({ withdraw: { id: 3, reason: "", problems: [] } })).toContain('data-form="signoff"')
  })

  it("says when someone edited or deleted the comment of a sign-off later, on the page and the printed sheet", () => {
    const edited = { ...mine, changed: { deleted: false, by: "Reviewer C", at: "2026-12-04T10:00:00.000Z" } }
    const gone = { ...theirs, changed: { deleted: true, by: "Reviewer C", at: "2026-12-04T11:00:00.000Z" } }
    const s = section({}, { ...samplePlan(), signoffs: [gone, edited] })
    expect(s).toContain("Edited later by Reviewer C Fri 12/4, 10:00 AM UTC")
    expect(s).toContain("Deleted from the Discussion later by Reviewer C Fri 12/4, 11:00 AM UTC")
    expect(sheet({ ...samplePlan(), signoffs: [edited] })).toContain("Edited later by Reviewer C Fri 12/4, 10:00 AM UTC")
    expect(section()).not.toContain("later by")
  })

  it("tells apart two people with the same name by their sign-in names", () => {
    const twin = { ...mine, id: 11, byId: "id-b2", byLogin: "b2@example.test" }
    const s = section({}, { ...samplePlan(), signoffs: [mine, twin] })
    expect(s).toContain("b@example.test")
    expect(s).toContain("b2@example.test")
    expect(section()).not.toContain("@example.test")
  })

  it("prints only the sign-offs that stand, and counts the rest", () => {
    const printed = sheet(facts)
    expect(printed).toContain("Test lead")
    expect(printed).not.toContain("Signed the wrong plan.")
    expect(printed).not.toContain("Product owner")
    expect(printed).not.toContain('data-action="withdraw"')
    expect(printed).toContain("<p>2 more were replaced or withdrawn, and the Sign-off section of the page lists them.</p>")
    expect(sheet({ ...samplePlan(), signoffs: [older, mine] })).toContain("<p>1 more was replaced or withdrawn, and the Sign-off section of the page lists it.</p>")
    const none = sheet({ ...samplePlan(), signoffs: [theirs] })
    expect(none).toContain("<p>No sign-off stands.</p>")
    expect(none).not.toContain("No one has signed off")
  })
})

describe("links into Azure DevOps", () => {
  const PROJECT = "https://example.test/project/"
  const linked = draw(samplePlan(), { projectUrl: PROJECT })
  const opens = (path: string, text: string) => `<a href="${PROJECT}${path.replace(/&/g, "&amp;")}" target="_blank" rel="noopener noreferrer">${text}</a>`

  it("opens the plan, each suite, each build and each changed result in Azure DevOps", () => {
    expect(linked).toContain(opens("_testPlans/execute?planId=41", "Open in Test Plans"))
    const outcomes = sectionOf(linked, "outcomes")
    expect(outcomes).toContain(`<th scope="row" class="po-d0">${opens("_testPlans/execute?planId=41&suiteId=1", "Checkout release")}`)
    expect(count(outcomes, /<th scope="row" class="po-d\d"><a href="https:\/\/example\.test\/project\/_testPlans\/execute\?planId=41&amp;suiteId=\d+"/g)).toBe(4)
    expect(count(sectionOf(linked, "builds"), /_build\/results\?buildId=\d+"/g)).toBe(3)
    expect(count(sectionOf(linked, "since"), /_testManagement\/runs\?_a=resultSummary&amp;runId=\d+&amp;resultId=\d+"/g)).toBe(4)
  })

  it("links each case's suite in the list of cases", () => {
    const o = overview(samplePlan(), DEFAULT_SETTINGS, SAMPLE_SINCE)
    const html = caseTable(o, ANY_CASE, id => `https://example.test/items/${id}`, PROJECT).html
    expect(count(html, /<td><a href="https:\/\/example\.test\/project\/_testPlans\/execute\?planId=41&amp;suiteId=\d+"/g)).toBe(11)
  })

  it("shows them as text when it has no address for the project", () => {
    for (const path of ["_testPlans", "_build", "_testManagement"]) expect(page).not.toContain(path)
    expect(page).not.toContain("Open in Test Plans")
  })
})

describe("the tab view", () => {
  it("keeps the tab in the URL's hash, so a reload, a shared link and back and forward open it", () => {
    for (const tab of TABS) {
      expect(tabHash(tab)).toBe(`tab=${tab}`)
      expect(tabOfHash(tabHash(tab))).toBe(tab)
      expect(tabOfHash(`#${tabHash(tab)}`)).toBe(tab)
    }
    expect(tabOfHash("x=1&tab=bugs")).toBe("bugs")
    expect(tabOfHash("tab=nothing")).toBeNull()
    expect(tabOfHash("bugs")).toBeNull()
    expect(tabOfHash("")).toBeNull()
    expect(tabOfHash(undefined)).toBeNull()
  })

  it("has a Summary tab and one tab for each section, with one selected, and every tab controls the panel", () => {
    for (const tab of TABS) {
      const html = draw(samplePlan(), { layout: "tabs", tab })
      const tabs = [...html.matchAll(/<button type="button" role="tab" id="po-tab-([a-z]+)"[^>]*>/g)]
      expect(tabs.map(m => m[1])).toEqual(["summary", ...SECTIONS.map(s => s.id)])
      const selected = tabs.filter(m => m[0].includes('aria-selected="true"'))
      expect(selected.map(m => m[1])).toEqual([tab])
      for (const t of tabs) expect(t[0]).toContain('aria-controls="po-panel"')
      expect(selected[0][0]).toContain('tabindex="0"')
      expect(html).toContain(`<div class="po-panel" id="po-panel" role="tabpanel" aria-labelledby="po-tab-${tab}" tabindex="0">`)
    }
  })

  it("shows the go/no-go, What is needed and the description on the Summary tab, and one section on each other tab", () => {
    const summary = draw(samplePlan(), { layout: "tabs", tab: "summary" })
    expect([...summary.matchAll(/<h2 id="po-h-([a-z]+)"/g)].map(m => m[1])).toEqual(["gonogo", "needs"])
    expect(summary).toContain('<h2 id="po-h-gonogo" class="po-hidden">Go/no-go</h2>')
    expect(summary).toContain("6 of 13 applicable points pass (46%).")
    expect(summary).toContain("<summary>About this plan</summary>")
    expect(summary.indexOf('id="po-s-needs"')).toBeLessThan(summary.indexOf('id="po-s-about"'))
    const bugs = draw(samplePlan(), { layout: "tabs", tab: "bugs" })
    expect([...bugs.matchAll(/<h2 id="po-h-([a-z]+)"/g)].map(m => m[1])).toEqual(["bugs"])
  })

  it("counts the Bugs that do not meet the exit criteria, the retest queue and the blocked points on their tabs, each badge naming what it counts, with a warning sign when a Bug does not meet the exit criteria", () => {
    const html = draw(samplePlan(), { layout: "tabs" })
    const bugs = "4 of the 5 open Bugs found by this plan do not meet the exit criteria."
    expect(html).toContain(`>Bugs <span class="po-badge po-badge-alert" title="${bugs}" aria-hidden="true"><svg class="po-badge-icon" `)
    expect(html).toContain(`</svg>4</span><span class="po-hidden">, ${bugs}</span></button>`)
    expect(html).toContain('>Retest queue <span class="po-badge" title="2 points wait for a retest." aria-hidden="true">2</span><span class="po-hidden">, 2 points wait for a retest.</span></button>')
    expect(html).toContain('>Blocked <span class="po-badge" title="3 points are blocked." aria-hidden="true">3</span>')
    const calm = draw(samplePlan(), { layout: "tabs" }, { version: 1, criteria: [{ kind: "failed", atMost: 5 }], readyForRetest: "Resolved" })
    expect(calm).toContain('>Bugs <span class="po-badge" title="5 open Bugs found by this plan. None fails the exit criteria." aria-hidden="true">5</span>')
  })

  it("says so when every open Bug found does not meet the exit criteria", () => {
    const facts = samplePlan()
    const one = { ...facts, bugs: facts.bugs.filter(b => b.id === 203) }
    expect(draw(one, { layout: "tabs" })).toContain('title="The 1 open Bug found by this plan does not meet the exit criteria." aria-hidden="true"><svg')
    const two = { ...facts, bugs: facts.bugs.filter(b => b.id === 203 || b.id === 208) }
    expect(draw(two, { layout: "tabs" })).toContain('title="None of the 2 open Bugs found by this plan meets the exit criteria." aria-hidden="true"><svg')
  })
})

describe("a plan with one build and one configuration", () => {
  // The sample plan on Chrome alone, with every result in the given build, or in none.
  const onChrome = (build: Result["build"]): PlanFacts => {
    const facts = samplePlan()
    return {
      ...facts,
      points: facts.points.filter(p => p.configuration === "Chrome"),
      results: facts.results.filter(r => r.configuration === "Chrome").map(r => ({ ...r, build })),
    }
  }
  const aBuild = samplePlan().results.find(r => r.build !== null)!.build
  const tabsIn = (html: string) => [...html.matchAll(/<button type="button" role="tab" id="po-tab-([a-z]+)"/g)].map(m => m[1])
  const without = ["summary", ...SECTIONS.map(s => s.id).filter(id => id !== "builds")]

  it("leaves out the Builds and configurations tab and section, which would only repeat the outcomes", () => {
    for (const facts of [onChrome(null), onChrome(aBuild)]) {
      expect(tabsIn(draw(facts, { layout: "tabs" }))).toEqual(without)
      const html = draw(facts)
      expect([...html.matchAll(/<h2 id="po-h-([a-z]+)"/g)].map(m => m[1])).toEqual(["gonogo", "needs", ...without.slice(1)])
      expect(sectionOf(html, "builds")).toBe("")
    }
  })

  it("shows the Summary tab when asked for the Builds and configurations tab", () => {
    const html = draw(onChrome(null), { layout: "tabs", tab: "builds" })
    expect(html).toContain('<button type="button" role="tab" id="po-tab-summary" data-tab="summary" aria-selected="true" aria-controls="po-panel" tabindex="0">')
    expect(html).toContain('<div class="po-panel" id="po-panel" role="tabpanel" aria-labelledby="po-tab-summary" tabindex="0">')
    expect(sectionOf(html, "gonogo")).not.toBe("")
  })

  it("keeps them when the results are in more than one build, or the points on more than one configuration", () => {
    const facts = onChrome(null)
    const twoBuilds = { ...facts, results: facts.results.map((r, i) => (i === 0 ? { ...r, build: aBuild } : r)) }
    expect(tabsIn(draw(twoBuilds, { layout: "tabs" }))).toEqual(["summary", ...SECTIONS.map(s => s.id)])
    const twoConfigurations = { ...samplePlan(), results: samplePlan().results.map(r => ({ ...r, build: aBuild })) }
    expect(sectionOf(draw(twoConfigurations), "builds")).toContain("<h3>Configurations</h3>")
  })
})

describe("the sign-off sheet", () => {
  it("says there is no verdict, and why, in place of the verdict and the criteria", () => {
    const html = draw(samplePlan(), {}, DEFAULT_SETTINGS, WHY)
    const sheet = html.slice(html.indexOf('<div class="po-print">'))
    expect(sheet).toContain(`<h2>No verdict.</h2><p>Reviewer A decided No go on Wed 12/2, 5:00 PM UTC, with 5 of 5 exit criteria not met then.</p><p>${WHY}</p>`)
    expect(sheet).not.toContain("<h2>No go.</h2>")
    expect(sheet).not.toContain("Not met.")
  })

  it("prints the plan, the verdict, the criteria, the counts, the sign-offs and lines to sign on", () => {
    const sheet = page.slice(page.indexOf('<div class="po-print">'))
    for (const words of ["Sign-off sheet", "Checkout release", "Printed Thu 12/3 UTC.", "<h2>No go.</h2><p>Reviewer A decided No go on Wed 12/2, 5:00 PM UTC.</p>", "Go or No go", "Every Bug of severity 1 to 2, or with no severity, is Closed.", "6 passed, 3 failed, 3 blocked, 1 not run, 1 not applicable", "Reviewer A", "Signature"]) {
      expect(sheet).toContain(words)
    }
    const past = draw(withPlan({ endDate: "2026-12-01" }))
    expect(past.slice(past.indexOf('<div class="po-print">'))).toContain("Mon 11/23 to Tue 12/1 UTC, 2 days past its end date.")
    const closed = draw(withPlan({ active: false, endDate: "2026-12-02" }))
    const closedSheet = closed.slice(closed.indexOf('<div class="po-print">'))
    expect(closedSheet).toContain("<p>Mon 11/23 to Wed 12/2 UTC. Iteration")
    expect(closedSheet).toContain("<h2>Closed Wed 12/2 UTC.</h2>")
    expect(closedSheet).not.toContain("<h2>No go.</h2>")
    expect(draw(samplePlan(), { layout: "tabs", tab: "bugs" })).toContain('<div class="po-print">')
  })

  it("names the plan by its id, project and organization, so a printed sheet says which plan it signs", () => {
    const sheet = (html: string) => html.slice(html.indexOf('<div class="po-print">'))
    expect(sheet(draw(samplePlan(), { project: "Store", organization: "example-org" }))).toContain("<p>Plan 41 in project Store of organization example-org.</p>")
    expect(sheet(draw(samplePlan(), { project: "A & B" }))).toContain("<p>Plan 41 in project A &amp; B.</p>")
    expect(sheet(page)).toContain("<p>Plan 41.</p>")
  })

  it("says which linked work item a Bug that holds is under", () => {
    const sheet = page.slice(page.indexOf('<div class="po-print">'))
    expect(sheet).toContain("<li>Bug 208, Saved card charged twice on retry. Severity 2, priority 2, New. Under User Story 303. Assigned to Developer B.</li>")
    expect(sheet).toContain("<li>Bug 203, Gift card service times out. Severity 1, priority 1, Active. Assigned to Developer B.</li>")
  })

  it("prints the unmet criteria first, then the met ones, each in the order of the settings", () => {
    const settings: PlanSettings = { ...DEFAULT_SETTINGS, criteria: [{ kind: "notRun", atMost: 5 }, { kind: "failed", atMost: 0 }, { kind: "blocked", atMost: 9 }, { kind: "passRate", atLeast: 90 }] }
    const html = draw(samplePlan(), {}, settings)
    const sheet = html.slice(html.indexOf('<div class="po-print">'))
    // One point has not run, three failed and three are blocked, and 46% pass.
    const criteria = overview(samplePlan(), settings, SAMPLE_SINCE).gonogo.criteria
    expect(criteria.map(c => c.met)).toEqual([true, false, true, false])
    const line = (c: (typeof criteria)[number]) => `<li>${c.met ? "Met" : "Not met"}. ${escapeHtml(c.rule)} ${escapeHtml(c.actual)}</li>`
    expect(sheet).toContain([criteria[1], criteria[3], criteria[0], criteria[2]].map(line).join(""))
  })

  it("says under the counts how many outcomes wait for review, and nothing when none does", () => {
    const sheet = page.slice(page.indexOf('<div class="po-print">'))
    expect(sheet).toContain(`(46%).</p><p>${REVIEW_WORDS}</p><h2>Bugs that do not meet the exit criteria</h2>`)
    const none = draw(unreviewed())
    expect(none.slice(none.indexOf('<div class="po-print">'))).not.toContain("provisional")
  })

  it("says when the numbers were read", () => {
    const html = draw(samplePlan(), { readAt: "2026-12-03T18:05:00.000Z" })
    expect(html.slice(html.indexOf('<div class="po-print">'))).toContain("<p>Printed Thu 12/3 UTC. The numbers are as of Thu 12/3, 6:05 PM UTC.</p>")
    expect(page.slice(page.indexOf('<div class="po-print">'))).toContain("<p>Printed Thu 12/3 UTC.</p>")
  })
})

describe("every view", () => {
  const views: Partial<PageView>[] = [{ layout: "page" }, ...TABS.map((tab: TabId) => ({ layout: "tabs" as const, tab }))]

  it("escapes every text from Azure DevOps or from a team", () => {
    const evil = `<img src=x onerror=alert(1)> & "q" 'a'`
    const escaped = "&lt;img src=x onerror=alert(1)&gt; &amp; &quot;q&quot; &#39;a&#39;"
    const base = samplePlan()
    const facts: PlanFacts = {
      ...base,
      plan: { ...base.plan, name: evil, description: evil, iteration: evil, owner: { name: evil } },
      suites: base.suites.map(s => ({ ...s, name: evil })),
      points: base.points.map(p => ({ ...p, caseTitle: evil, configuration: p.configuration + evil, tester: { name: evil } })),
      results: base.results.map(r => ({ ...r, comment: evil, configuration: r.configuration + evil, build: r.build && { ...r.build, number: evil } })),
      bugs: base.bugs.map(b => ({ ...b, title: evil, assignedTo: { name: evil } })),
      underTest: base.underTest.map(b => ({ ...b, title: evil, state: evil, assignedTo: { name: evil } })),
      tasks: base.tasks.map(t => ({ ...t, type: evil, title: evil, state: evil, assignedTo: { name: evil } })),
      signoffs: base.signoffs.map(s => ({ ...s, name: evil, role: evil, note: evil })),
    }
    const settings: PlanSettings = { ...DEFAULT_SETTINGS, readyForRetest: evil }
    for (const view of views) {
      const html = draw(facts, { ...view, plans: [{ id: 41, name: evil, active: true }], notes: [evil], viewer: evil, signoff: { role: evil, note: evil, problems: [evil] } }, settings)
      expect(html).not.toContain("<img")
      expect(html).toContain(escaped)
    }
  })

  it("has no em dash or en dash", () => {
    const sparse: PlanFacts = { ...samplePlan(), trend: null, bugStatesBefore: null, tasks: [], signoffs: [] }
    for (const view of views) {
      for (const facts of [samplePlan(), sparse]) {
        for (const viewer of ["Reviewer B", ""]) expect(draw(facts, { ...view, viewer })).not.toMatch(/[\u2013\u2014]/)
      }
    }
  })

  it("opens every work item link in a new tab", () => {
    expect(count(page, /<a href=/g)).toBe(count(page, /<a href="[^"]+" target="_blank" rel="noopener noreferrer"[ >]/g))
    expect(count(page, /<a href=/g)).toBeGreaterThan(20)
  })
})

describe("a plan that is empty, never run, or lost a suite or a case", () => {
  const broken = /NaN|undefined|Infinity|\bnull\b|\[object/

  it("draws a plan with nothing in it as not meeting its exit criteria, and says what each part lacks", () => {
    const empty: PlanFacts = { ...withPlan({ description: "" }), suites: [], points: [], results: [], bugs: [], underTest: [], tasks: [], signoffs: [], trend: [] }
    const html = draw(empty, { open: ["cases"] })
    expect(html).not.toMatch(broken)
    const gonogo = sectionOf(html, "gonogo")
    expect(gonogo).toContain("<span>Exit criteria not met</span>")
    expect(gonogo).toContain('<span class="po-hidden">Not met: </span>The plan has no test points yet.</div><div class="po-rule">A plan meets its exit criteria only when it has a point that applies.</div>')
    for (const words of [
      "The plan has no description yet.", "The plan has no suites yet.", "Analytics has no daily snapshot of this plan yet.", "No test of this plan has found a Bug.",
      "No case waits for a retest.", "No case is blocked.", "No work item is linked to the test plan.", "The plan has no test points yet.",
      "No one has signed off on this plan yet.",
    ]) expect(html).toContain(words)
    expect(sectionOf(html, "builds")).toBe("")
    expect(draw(empty, { print: true } as Partial<PageView>)).not.toMatch(broken)
  })

  it("draws a plan whose points have never run", () => {
    const facts = samplePlan()
    const html = draw({ ...facts, results: [], points: facts.points.map(p => ({ ...p, outcome: "notRun" as const })), trend: null }, { open: ["cases"] })
    expect(html).not.toMatch(broken)
    expect(sectionOf(html, "gonogo")).toContain("<span>No go</span>")
    expect(sectionOf(html, "gonogo")).toContain("14 points are not run.")
    expect(sectionOf(html, "builds")).toContain("No result is recorded yet.")
    expect(sectionOf(html, "since")).toContain("No point's outcome changed.")
    expect(sectionOf(html, "trend")).toContain("Analytics could not be read, so the trend is not shown.")
  })

  it("leaves out the results of a deleted suite or case, and counts a point whose suite it could not read under the top suite", () => {
    const facts = samplePlan()
    const gone = { ...facts.results[0], id: 990, pointId: 990, caseId: 990, outcome: "failed" as const }
    const goneCase = { ...facts.results[0], id: 991, pointId: null, caseId: 991, outcome: "blocked" as const }
    const orphan = { ...facts.points[0], id: 992, suiteId: 99, caseId: 992, caseTitle: "Case of a suite since deleted", outcome: "passed" as const }
    const before = overview(facts, DEFAULT_SETTINGS, SAMPLE_SINCE)
    const after = overview({ ...facts, results: [...facts.results, gone, goneCase] }, DEFAULT_SETTINGS, SAMPLE_SINCE)
    expect(after.counts).toEqual(before.counts)
    expect(after.blocked).toEqual(before.blocked)
    const html = draw({ ...facts, points: [...facts.points, orphan], results: [...facts.results, gone, goneCase] }, { open: ["cases"] })
    expect(html).not.toMatch(broken)
    expect(html).not.toContain("Case 990")
    expect(html).toContain("Case of a suite since deleted")
    const rows = overview({ ...facts, points: [...facts.points, orphan] }, DEFAULT_SETTINGS, SAMPLE_SINCE).suites
    expect(rows[0].cases.map(c => c.caseId)).toContain(992)
    expect(rows.reduce((n, s) => n + s.counts.total, 0)).toBe(facts.points.length + 1)
  })
})

// A work item the page could not read, or one a result names outside the Bug category, once dropped out
// of the page with no word.
describe("work items the page could not read, and those outside the Bug category", () => {
  const sheet = (html: string) => html.slice(html.indexOf('class="po-print"'))

  it("names in the verdict band and on the sign-off sheet each work item the plan names that the page could not read", () => {
    const html = draw({ ...samplePlan(), unread: [281, 285] })
    const band = sectionOf(html, "gonogo")
    expect(band).toContain("The page could not read 2 work items this plan names, so the verdict may leave out a Bug: ")
    expect(band).toContain(`<a href="https://example.test/items/285" target="_blank" rel="noopener noreferrer">285</a>.`)
    expect(band).toContain("They may have been deleted, or your account may not have permission to read them.")
    expect(sheet(html)).toContain(
      "<p>The page could not read 2 work items this plan names, so the verdict may leave out a Bug: 281 and 285. " +
      "They may have been deleted, or your account may not have permission to read them.</p>")
  })

  it("names one unread work item in the singular, and lists ten before it counts the rest", () => {
    expect(sheet(draw({ ...samplePlan(), unread: [281] }))).toContain(
      "<p>The page could not read work item 281, which this plan names, so the verdict may leave out a Bug. " +
      "It may have been deleted, or your account may not have permission to read it.</p>")
    const many = Array.from({ length: 13 }, (_, i) => 300 + i)
    expect(sheet(draw({ ...samplePlan(), unread: many }))).toContain("leave out a Bug: 300, 301, 302, 303, 304, 305, 306, 307, 308, 309 and 3 more.")
  })

  it("says nothing of unread work items when the page read every one", () => {
    expect(page).not.toContain("the verdict may leave out a Bug")
    expect(draw({ ...samplePlan(), unread: [] })).not.toContain("the verdict may leave out a Bug")
  })

  it("lists in the Bugs section each work item a result names outside the Bug category, and says it does not count toward the exit criteria", () => {
    const facts = samplePlan()
    const first = facts.points[0]
    const others = [{ id: 76, type: "Defect", title: "Checkout <total> is wrong", state: "Active", assignedTo: { name: "Developer A" }, caseIds: [first.caseId, 990] }]
    const html = draw({ ...facts, others })
    const bugs = sectionOf(html, "bugs")
    expect(bugs).toContain("<h3>Outside the Bug category</h3>")
    expect(bugs).toContain(
      "Work items a result of this plan names whose type is not one of the project's Bug types, such as a custom defect type. They do not count toward the exit criteria.")
    expect(bugs).toContain(`>Checkout &lt;total&gt; is wrong</a> <span class="po-id">76</span>`)
    expect(bugs).toContain("<td>Defect</td><td>Active</td><td")
    expect(bugs).toContain("Developer A")
    expect(bugs).toContain(`>${escapeHtml(first.caseTitle)}</a>`)
    expect(bugs).toContain(">Case 990</a>")
    expect(sectionOf(html, "gonogo")).toBe(sectionOf(draw(facts), "gonogo"))
  })

  it("leaves the list out when no result names a work item outside the Bug category", () => {
    expect(sectionOf(page, "bugs")).not.toContain("Outside the Bug category")
    expect(sectionOf(draw({ ...samplePlan(), others: [] }), "bugs")).not.toContain("Outside the Bug category")
  })
})

describe("a Bug under test that a failing case tests", () => {
  const sheet = (html: string) => html.slice(html.indexOf('class="po-print"'))
  // Bug 206 is Resolved and of severity 2, and Bug 207 is of severity 3. Case 103 fails on Chrome and
  // case 102 fails on Chrome, while case 104 is blocked.
  const linked = (): PlanFacts => ({ ...samplePlan(), testLinks: new Map([[206, [104, 103]], [207, [102]]]) })
  const ONE = "would not meet the exit criteria and is tested by a case that fails, but no result of this plan is associated with it, so the verdict leaves it out. " +
    "Associate it with a failed result to count it."
  const toThree: PlanSettings = { ...DEFAULT_SETTINGS, criteria: [{ kind: "openBugs", maxSeverity: 3, noSeverityHolds: true }] }

  it("warns in the verdict band and on the sign-off sheet of an open Bug at a criterion's level that a failing case tests", () => {
    const html = draw(linked())
    expect(sectionOf(html, "gonogo")).toContain(`<p class="po-linked">Bug ${itemLink(206, "206")} ${ONE}</p>`)
    expect(sheet(html)).toContain(`<p>Bug 206 ${ONE}</p>`)
    expect(overview(linked(), DEFAULT_SETTINGS, SAMPLE_SINCE).gonogo).toEqual(overview(samplePlan(), DEFAULT_SETTINGS, SAMPLE_SINCE).gonogo)
  })

  it("names such a Bug by its own type, such as Issue", () => {
    const facts = linked()
    const html = draw({ ...facts, underTest: facts.underTest.map(b => ({ ...b, type: "Issue" })) })
    expect(sectionOf(html, "gonogo")).toContain(`<p class="po-linked">Issue ${itemLink(206, "206")} ${ONE}</p>`)
    expect(sheet(html)).toContain(`<p>Issue 206 ${ONE}</p>`)
  })

  it("names several such Bugs in the plural", () => {
    expect(sheet(draw(linked(), {}, toThree))).toContain(
      "<p>2 Bugs would not meet the exit criteria and are tested by a case that fails, but no result of this plan is associated with them, so the verdict leaves them out: 207 and 206. " +
      "Associate one with a failed result to count it.</p>")
  })

  it("warns of nothing when no failing case tests a Bug at a criterion's level", () => {
    expect(draw()).not.toContain("is tested by a case that fails")
    expect(draw({ ...samplePlan(), testLinks: new Map([[206, [101, 104]], [207, [102]]]) })).not.toContain("tested by a case that fails")
  })
})

describe("the rounds", () => {
  const rounds = sectionOf(page, "rounds")
  // The sample plan with every run in round 1, so no round compares with an earlier one.
  const oneRound = (): PlanFacts => ({ ...samplePlan(), results: samplePlan().results.map(r => ({ ...r, runName: "UAT round 1" })) })
  const noRounds = (): PlanFacts => ({ ...samplePlan(), results: samplePlan().results.map(r => ({ ...r, runName: "Chrome pass" })) })

  it("names the current round and its days under the plan's dates in the band", () => {
    expect(sectionOf(page, "gonogo")).toContain('<p class="po-meta po-round">Round 2, Thu 12/3 UTC.</p>')
    expect(draw(noRounds())).not.toContain("po-round")
  })

  it("gives each round its days in the viewer's time zone, its runs and its cases run, passed, failed and blocked", () => {
    expect(rounds).toContain('A run whose name starts with its round, such as &quot;Round 2:&quot; or &quot;UAT round 2&quot;, is in that round.')
    expect(rounds).toContain('<tr><th scope="row" class="po-nowrap">Round 1</th><td class="po-nowrap">Wed 11/25 to Tue 12/1 UTC</td><td class="po-num">2</td><td class="po-num">7</td><td class="po-num">4</td><td class="po-num">3</td><td class="po-num po-zero">0</td></tr>')
    expect(rounds).toContain('<th scope="row" class="po-nowrap">Round 2 <span class="po-muted">current</span></th><td class="po-nowrap">Thu 12/3 UTC</td>')
    expect(sectionOf(draw(undefined, { timeZone: "Pacific/Kiritimati" }), "rounds")).toContain("Thu 11/26 to Wed 12/2 GMT+14")
    expect(rounds).toContain("2 cases have no passed, failed or blocked result in any round.")
  })

  it("lists each case with its outcome in each round and its movement, the cases that need attention first", () => {
    const cases = rounds.slice(rounds.indexOf("<h3>Each case by round</h3>"))
    expect(cases).toContain("how it moved into round 2, the current round")
    expect([...cases.matchAll(/<span class="po-id">(\d+)<\/span><\/th>/g)].map(m => Number(m[1]))).toEqual([102, 104, 111, 103, 109, 108, 110, 101, 107])
    expect([...cases.matchAll(/<td class="po-nowrap">([A-Za-z ]+)<\/td><\/tr>/g)].map(m => m[1])).toEqual([
      "Newly failing", "First run", "First run", "Not rerun", "Not rerun", "Not rerun", "Fixed", "Still passing", "Still passing",
    ])
    expect(cases).toContain('<td><span class="po-muted">Not run</span></td><td><span class="po-tag"><span class="po-swatch po-blocked"></span>Blocked</span></td><td class="po-nowrap">First run</td>')
  })

  it("counts the runs in no round and the roll-ups", () => {
    const facts = samplePlan()
    const extra = [
      { ...facts.results[0], id: 990, runId: 20, runName: "Sign-off check", completed: "2026-12-03T16:00:00.000Z" },
      { ...facts.results[0], id: 991, runId: 21, runName: "Roll-up for sign-off", namedRollUp: true as const, completed: "2026-12-03T17:00:00.000Z" },
    ]
    const section = sectionOf(draw({ ...facts, results: [...facts.results, ...extra] }), "rounds")
    expect(section).toContain("1 run falls in no round, since its name carries no round. 1 run records again what other runs recorded, such as a roll-up for a sign-off, so it counts in no round.")
  })

  it("puts the runs in rounds by the owner's round dates when no run name carries a round", () => {
    const dates = { timeZone: "America/Chicago", windows: [{ round: 1, first: "2026-11-23", last: "2026-11-27" }, { round: 2, first: "2026-11-30", last: "2026-12-04" }] }
    const section = sectionOf(draw({ ...noRounds(), roundDates: dates }), "rounds")
    expect(section).toContain("by the round dates the plan&#39;s owner recorded as whole days in America/Chicago.")
    expect(section).toContain('Round 1</th><td class="po-nowrap">Mon 11/23 to Sat 11/28 UTC</td><td class="po-num">1</td>')
    expect(section).toContain('Round 2 <span class="po-muted">current</span></th><td class="po-nowrap">Mon 11/30 to Sat 12/5 UTC</td><td class="po-num">2</td>')
    const named = sectionOf(draw({ ...samplePlan(), roundDates: dates }), "rounds")
    expect(named).toContain("The round dates the plan&#39;s owner recorded are set aside, since run names give the rounds.")
  })

  it("offers the plan's owner alone a way to set round dates, with rounds or without", () => {
    expect(rounds).not.toContain('data-action="round-dates"')
    expect(sectionOf(draw(undefined, { ownsPlan: true }), "rounds")).toContain('<button type="button" data-action="round-dates">Set round dates</button>')
    expect(sectionOf(draw(noRounds(), { ownsPlan: true }), "rounds")).toContain('data-action="round-dates"')
    expect(sectionOf(draw(noRounds()), "rounds")).not.toContain('data-action="round-dates"')
  })

  it("says when no run name and no round dates give the rounds", () => {
    const section = sectionOf(draw(noRounds()), "rounds")
    expect(section).toContain(escapeHtml(NO_ROUNDS))
    expect(section).not.toContain("<table")
  })

  it("shows the first hundred cases until the viewer asks for every case", () => {
    const facts = samplePlan()
    const many = Array.from({ length: ROUNDS_SHOWN + 5 }, (_, i) => ({ ...facts.points[0], id: 1000 + i, caseId: 5000 + i, caseTitle: `Case ${5000 + i}` }))
    const ran = many.map((p, i) => ({ ...facts.results[0], id: 9000 + i, runId: 30, runName: "UAT round 2", pointId: p.id, caseId: p.caseId }))
    const big = { ...facts, points: [...facts.points, ...many], results: [...facts.results, ...ran] }
    const capped = sectionOf(draw(big), "rounds")
    expect(capped).toContain(`The first ${ROUNDS_SHOWN} of ${ROUNDS_SHOWN + 14} cases are shown.`)
    expect(capped).toContain('data-action="rounds-all"')
    expect(count(capped, /<th scope="row"><a /g)).toBe(ROUNDS_SHOWN)
    const all = sectionOf(draw(big, { roundsAll: true }), "rounds")
    expect(all).not.toContain('data-action="rounds-all"')
    expect(count(all, /<th scope="row"><a /g)).toBe(ROUNDS_SHOWN + 14)
  })

  it("counts each Bug's cases that failed in an earlier round and pass now, once two rounds have results", () => {
    const bugs = sectionOf(page, "bugs")
    expect(bugs).toContain('<th scope="col" class="po-num">Failed in an earlier round, pass now</th>')
    expect(bugs).toContain("A case counts as failed in an earlier round and passing now when each of its points that failed in a round before the current one, with a result that links the Bug, passes now.")
    expect(bugs).toMatch(/Expired card shows no message<\/a> <span class="po-id">204<\/span>.*?<td class="po-num po-zero">0<\/td><td class="po-num">1<\/td>/)
    // Under test, no Bug counts earlier failures.
    expect(count(bugs, /Failed in an earlier round, pass now<\/th>/g)).toBe(1)
    const single = sectionOf(draw(oneRound()), "bugs")
    expect(single).not.toContain("Failed in an earlier round")
    expect(single).not.toContain("passing now")
  })

  it("says in the band how many cases a Bug that does not meet the exit criteria failed in an earlier round that pass now", () => {
    const facts = samplePlan()
    const open = { ...facts, bugs: facts.bugs.map(b => b.id === 204 ? { ...b, state: "Active", stateCategory: "InProgress" as const } : b) }
    expect(sectionOf(draw(open), "needs")).toContain("1 case failed in an earlier round and passes now")
  })
})

describe("each case's runs by round and its results", () => {
  const PROJECT = "https://example.test/project/"
  const url = (id: number) => `https://example.test/items/${id}`
  const heads = (...names: string[]) => names.map(n => `<th scope="col">${n}</th>`).join("")
  const opensIn = (path: string, text: string) => `<a href="${PROJECT}${path.replace(/&/g, "&amp;")}" target="_blank" rel="noopener noreferrer">${text}</a>`
  const o = overview(samplePlan(), DEFAULT_SETTINGS, SAMPLE_SINCE)
  // The sample plan with its runs named outside any round.
  const noRounds = (): PlanFacts => {
    const facts = samplePlan()
    return { ...facts, results: facts.results.map(r => ({ ...r, runName: `Chrome pass ${r.runId}` })) }
  }
  // A case's row in the list of cases, and the row of its results when it is open.
  const rowOf = (html: string, caseId: number) => html.split('<tr class="po-row-').find(s => s.includes(`/items/${caseId}"`))?.split("</tr>")[0] ?? ""
  const resultsOf = (html: string, key: string) => {
    const start = html.indexOf(`<tr class="po-case-runs po-row-`, html.indexOf(`aria-controls="po-runs-${key}"`))
    return start < 0 ? "" : html.slice(start, html.indexOf("</td></tr>", html.indexOf("</tbody></table>", start)) + 10)
  }
  const resultIds = (html: string) => [...html.matchAll(/resultId=(\d+)"/g)].map(m => Number(m[1]))

  it("splits each case's runs by round, in round order", () => {
    const html = caseTable(o, ANY_CASE, url).html
    expect(rowOf(html, 101)).toContain('<td class="po-nowrap">Round 1: 2 of 2 runs passed<br>Round 2: 1 of 1 run passed<br><button')
    expect(rowOf(html, 102)).toContain(">Round 1: 2 of 2 runs passed<br>Round 2: 0 of 1 run passed<br>")
    expect(rowOf(html, 103)).toContain(">Round 1: 0 of 3 runs passed<br>")
    expect(rowOf(html, 105)).toContain('<td class="po-nowrap">Not run yet</td>')
  })

  it("counts each case's runs as before when the plan has no rounds", () => {
    const html = caseTable(overview(noRounds(), DEFAULT_SETTINGS, SAMPLE_SINCE), ANY_CASE, url).html
    expect(rowOf(html, 101)).toContain('<td class="po-nowrap">3 of 3 runs passed<br><button')
  })

  it("offers to open the results of each case that has any", () => {
    const html = caseTable(o, ANY_CASE, url).html
    expect(rowOf(html, 103)).toContain('<button type="button" class="po-linkish" data-action="case-runs" data-case="3-103" aria-expanded="false">Show results<span class="po-hidden"> of case 103</span></button></td>')
    expect(rowOf(html, 105)).not.toContain('data-action="case-runs"')
    expect(html).not.toContain("po-case-runs")
  })

  it("lists each result of an open case with its round, run, date, outcome, who decided it, Bugs and files", () => {
    const html = caseTable(o, ANY_CASE, url, PROJECT, { open: ["3-103"], files: new Map([["1-3", 2], ["2-8", 0]]), locale: "en-US", timeZone: "UTC" }).html
    expect(rowOf(html, 103)).toContain('data-case="3-103" aria-expanded="true" aria-controls="po-runs-3-103">Hide results<span class="po-hidden"> of case 103</span></button>')
    const rows = resultsOf(html, "3-103")
    expect(rows).toContain('<td colspan="9">')
    expect(rows).toContain('<caption class="po-hidden">Each result of case 103</caption>')
    expect(rows).toContain(heads("Round", "Run", "Date", "Outcome", "Decided by", "Bugs") + '<th scope="col" class="po-num">Files</th>')
    expect(rows).toContain(
      `<tr><td>Round 1</td><td>${opensIn("_testManagement/runs?_a=resultSummary&runId=1&resultId=3", "UAT round 1")}</td><td>Wed 11/25, 4:00 PM UTC</td>` +
      `<td><span class="po-tag"><span class="po-swatch po-failed"></span>Failed</span></td><td>Tester A</td><td>${itemLink(201, "Bug 201")}</td><td class="po-num">2</td></tr>`)
    expect(resultIds(rows)).toEqual([3, 8, 9])
    expect(rows).toContain('<td class="po-num po-zero">0</td>')
    expect(rows).toContain('<td class="po-muted">None</td><td class="po-num po-muted">Reading</td></tr>')
    expect(caseTable(o, ANY_CASE, url, PROJECT, { open: ["2-103"] }).html).not.toContain("po-case-runs")
  })

  it("names the judge while the outcome waits for review, else the account that last changed the result, else its tester", () => {
    const facts = samplePlan()
    const changed = facts.results.map(r => {
      if (r.id === 1) return { ...r, lastUpdatedBy: { name: "Reviewer A" } }
      if (r.id !== 6) return r
      const copy = { ...r }
      delete copy.runBy
      return copy
    })
    const html = caseTable(overview({ ...facts, results: changed }, DEFAULT_SETTINGS, SAMPLE_SINCE), ANY_CASE, url, PROJECT, { open: ["2-101"], timeZone: "UTC" }).html
    const rows = resultsOf(html, "2-101")
    expect(resultIds(rows)).toEqual([1, 6, 17])
    expect(rows).toContain("Passed</span></td><td>Reviewer A</td>")
    expect(rows).toContain('Passed</span></td><td class="po-muted">Not recorded</td>')
    expect(rows).toContain('Passed</span></td><td>The automated check<br><span class="po-muted">Waiting for review</span></td>')
    expect(rows).not.toContain("Tester A")
  })

  it("shows a result's files that could not be read, and no Round column when the plan has no rounds", () => {
    const html = caseTable(overview(noRounds(), DEFAULT_SETTINGS, SAMPLE_SINCE), ANY_CASE, url, undefined, { open: ["3-103"], files: new Map([["1-3", null]]), timeZone: "UTC" }).html
    const rows = resultsOf(html, "3-103")
    expect(rows).not.toContain(">Round<")
    expect(rows).toContain("<tr><td>Chrome pass 1</td>")
    expect(rows).toContain('<td class="po-num po-muted">Could not be read</td>')
  })

  it("marks a result outside every round, and leaves out the results of roll-up runs", () => {
    const facts = samplePlan()
    const blocked = facts.results.find(r => r.id === 9)!
    const spot = { ...blocked, id: 950, runId: 7, runName: "Chrome spot check", completed: "2026-12-02T10:00:00.000Z" }
    const rollUp = facts.results.filter(r => r.id === 8 || r.id === 9).map((r, i) => ({ ...r, id: 960 + i, runId: 9, runName: "Roll-up for sign-off", namedRollUp: true as const, completed: "2026-12-03T18:00:00.000Z" }))
    const html = caseTable(overview({ ...facts, results: [...facts.results, spot, ...rollUp] }, DEFAULT_SETTINGS, SAMPLE_SINCE), ANY_CASE, url, undefined, { open: ["3-103"], timeZone: "UTC" }).html
    expect(rowOf(html, 103)).toContain(">Round 1: 0 of 3 runs passed<br>No round: 0 of 1 run passed<br>")
    const rows = resultsOf(html, "3-103")
    expect(rows).toContain("<tr><td>No round</td><td>Chrome spot check</td>")
    expect(rows).not.toContain("Roll-up for sign-off")
    expect(rows).toContain('</table><p class="po-intro">This list leaves out 2 results of roll-up runs.</p></td></tr>')
  })

  it("keeps the cases the viewer opened when the page draws again", () => {
    const outcomes = sectionOf(draw(samplePlan(), { open: ["cases"], casesOpen: ["3-103"], files: new Map([["1-3", 1]]) }), "outcomes")
    expect(outcomes).toContain('<tr class="po-case-runs po-row-failed" id="po-runs-3-103">')
    expect(outcomes).toContain('<td class="po-num">1</td></tr>')
  })
})

describe("the reasons for points not run", () => {
  const url = (id: number) => `https://example.test/items/${id}`
  const rowOf = (html: string, caseId: number) => html.split('<tr class="po-row-').find(s => s.includes(`/items/${caseId}"`))?.split("</tr>")[0] ?? ""
  // The sample plan with both points of case 101 and the point of case 110 not run, the case 110
  // tagged as case 105 is and case 101 not tagged.
  const moreNotRun = (): PlanFacts => {
    const facts = samplePlan()
    return {
      ...facts,
      points: facts.points.map(p => ([1, 2, 13].includes(p.id) ? { ...p, outcome: "notRun" as const } : p)),
      notRunReasons: new Map([[105, "Waiting on test data"], [110, "Waiting on test data"]]),
    }
  }
  const reasonRows = (html: string) => {
    const box = html.slice(html.indexOf("po-reasons-table"), html.indexOf("</table>", html.indexOf("po-reasons-table")))
    return [...box.matchAll(/<tr><th scope="row">([^<]*)<\/th><td class="po-num">(\d+)<\/td>/g)].map(m => [m[1], Number(m[2])])
  }

  it("splits the count of points not run by reason in the Summary", () => {
    expect(sectionOf(page, "gonogo")).toContain('<p class="po-reasons">1 not run: 1 waiting on test data.</p>')
    const summary = sectionOf(draw(moreNotRun()), "gonogo")
    expect(summary).toContain('<p class="po-reasons">4 not run: 2 no reason recorded, 2 waiting on test data.</p>')
    // The line follows the bar, before the note on the rate.
    expect(summary.indexOf("po-reasons")).toBeGreaterThan(summary.indexOf("po-barbox"))
    expect(summary.indexOf("po-reasons")).toBeLessThan(summary.indexOf("po-rate"))
  })

  it("leaves the line and the table out when every point has run", () => {
    const facts = samplePlan()
    const ran = draw({ ...facts, points: facts.points.filter(p => p.outcome !== "notRun") })
    expect(ran).not.toContain("po-reasons")
  })

  it("lists the reasons in Outcomes, No reason recorded first, each with its points and its cases in the plan's order", () => {
    const outcomes = sectionOf(draw(moreNotRun()), "outcomes")
    expect(outcomes).toContain("<h3>Points not run, by reason</h3>")
    expect(outcomes).toContain('<p class="po-intro">Each point not run, by the reason that a tag in the form &quot;Not run: &lt;reason&gt;&quot; on its case gives.</p>')
    expect(reasonRows(outcomes)).toEqual([["No reason recorded", 2], ["Waiting on test data", 2]])
    const waiting = outcomes.slice(outcomes.indexOf("Waiting on test data</th>"))
    expect(waiting.indexOf("/items/105")).toBeLessThan(waiting.indexOf("/items/110"))
    expect(outcomes).toContain(`${"Sign in with email"}</a> on Chrome and Edge</li>`)
    // The table comes after the suites and before the list of cases.
    expect(outcomes.indexOf("po-reasons-table")).toBeGreaterThan(outcomes.indexOf("<th scope=\"col\">Suite</th>"))
    expect(outcomes.indexOf("po-reasons-table")).toBeLessThan(outcomes.indexOf("Show each case and its runs"))
  })

  it("makes a reason safe", () => {
    const facts = { ...samplePlan(), notRunReasons: new Map([[105, "<b>Waiting</b>"]]) }
    const html = draw(facts, { open: ["cases"] })
    expect(html).not.toContain("<b>Waiting</b>")
    expect(html).toContain("&lt;b&gt;Waiting&lt;/b&gt;")
  })

  it("shows the reason under each case whose worst outcome is not run, and none under the others", () => {
    const html = caseTable(overview(moreNotRun(), DEFAULT_SETTINGS, SAMPLE_SINCE), ANY_CASE, url).html
    expect(rowOf(html, 105)).toContain('<span class="po-id">105</span><div class="po-reason"><span class="po-hidden">Why not run: </span>Waiting on test data</div></th>')
    expect(rowOf(html, 101)).toContain('<div class="po-reason"><span class="po-hidden">Why not run: </span>No reason recorded</div></th>')
    expect(rowOf(html, 102)).not.toContain("po-reason")
    expect(rowOf(html, 106)).not.toContain("po-reason")
  })
})

describe("the gap on each Bug", () => {
  // Bug 201's Acceptance Criteria and the comment of its newest failed result, as the sample has them.
  const ACCEPTANCE = "<p>A valid card is accepted on the first try.</p><ul><li>A saved card pays without its number typed again.</li><li>A declined card says why.</li></ul>"
  const SAID = "The bank accepts the saved card, and checkout still says it was declined."
  const bugsOf = (html: string) => sectionOf(html, "bugs")
  // The row a Bug opens, up to the end of its cell.
  const gapOf = (html: string, id: number) => {
    const start = html.indexOf(`<tr class="po-bug-gap" id="po-gap-${id}">`)
    return start < 0 ? "" : html.slice(start, html.indexOf("</td></tr>", start))
  }
  // The columns of the table of Bugs, which comes after the totals.
  const columns = (html: string) => {
    const start = html.indexOf("po-bugs-table")
    return count(html.slice(start, html.indexOf("</thead>", start)), /<th scope="col"/g)
  }
  const withBug = (id: number, change: Partial<Bug>): PlanFacts => {
    const facts = samplePlan()
    const edit = (b: Bug) => (b.id === id ? { ...b, ...change } : b)
    return { ...facts, bugs: facts.bugs.map(edit), underTest: facts.underTest.map(edit) }
  }

  it("gives each Bug a button that opens its gap, and opens none until the viewer asks", () => {
    const bugs = bugsOf(page)
    expect(bugs).toContain('<button type="button" class="po-linkish" data-action="bug-gap" data-bug="201" aria-expanded="false">Show the gap<span class="po-hidden"> of Bug 201</span></button>')
    expect(bugs).toContain('data-action="bug-gap" data-bug="206" aria-expanded="false"')
    expect(bugs).not.toContain("po-bug-gap")
    expect(bugs).not.toContain('aria-controls="po-gap-')
  })

  it("opens a Bug's row under it, across every column, with its Acceptance Criteria made safe as Fixed when", () => {
    const bugs = bugsOf(draw(withBug(201, { acceptanceCriteria: `${ACCEPTANCE}<script>alert(1)</script>` }), { bugsOpen: [201, 206] }))
    expect(bugs).toContain('data-bug="201" aria-expanded="true" aria-controls="po-gap-201">Hide the gap<span class="po-hidden"> of Bug 201</span></button>')
    const [found, underTest] = bugs.split("<h3>Under test</h3>")
    const own = found.indexOf("</tr>", found.indexOf('items/201"')) + "</tr>".length
    expect(found.slice(own)).toMatch(new RegExp(`^<tr class="po-bug-gap" id="po-gap-201"><td colspan="${columns(found)}">`))
    expect(underTest).toContain(`<tr class="po-bug-gap" id="po-gap-206"><td colspan="${columns(underTest)}">`)
    expect(columns(found)).not.toBe(columns(underTest))
    expect(gapOf(found, 201)).toContain(`<h4>Fixed when</h4><div class="po-description">${ACCEPTANCE}</div>`)
    expect(bugs).not.toContain("<script")
    // The Bugs keep their order and their own rows.
    expect([...found.matchAll(/<tr><td class="po-bugtitle"><a href="https:\/\/example\.test\/items\/(\d+)"/g)].map(m => Number(m[1]))).toEqual([203, 202, 208, 205, 201, 204])
  })

  it("says No gap recorded for a Bug whose Acceptance Criteria are empty, hold no words or are missing", () => {
    const bugs = bugsOf(draw(withBug(203, { acceptanceCriteria: "<div><br></div>" }), { bugsOpen: [202, 203, 206] }))
    for (const id of [202, 203, 206]) expect(gapOf(bugs, id)).toContain('<h4>Fixed when</h4><p class="po-muted">No gap recorded</p>')
  })

  it("lists under Tests the cases its counts hold, so the list agrees with them", () => {
    const bugs = bugsOf(draw(samplePlan(), { bugsOpen: [201, 204, 208] }))
    expect(gapOf(bugs, 201)).toContain(`<h4>Tests</h4><ul class="po-cases"><li>${itemLink(103, "Pay by card")} on Chrome, failed</li><li>${itemLink(109, "Pay by saved card")} on Chrome, failed</li></ul>`)
    expect(gapOf(bugs, 204)).toContain(`<h4>Tests</h4><ul class="po-cases"><li>${itemLink(110, "Expired saved card")} on Chrome, failed in an earlier round and passes now</li></ul>`)
    expect(gapOf(bugs, 208)).toContain('<h4>Tests</h4><p class="po-muted">No case counts under it now.</p>')
    const o = overview(samplePlan(), DEFAULT_SETTINGS, SAMPLE_SINCE)
    for (const r of [...o.bugs, ...o.underTest]) {
      const gap = gapOf(bugsOf(draw(samplePlan(), { bugsOpen: [r.bug.id] })), r.bug.id)
      expect(count(gap.slice(gap.indexOf("<h4>Tests</h4>")), /<li>/g)).toBe(r.held + r.earlierPassing)
    }
  })

  it("says what a Bug does today, word for word and made safe, with its case and day, and nothing for a Closed Bug or one no record speaks for", () => {
    const bugs = bugsOf(draw(samplePlan(), { bugsOpen: [201, 204, 208] }))
    expect(gapOf(bugs, 201)).toContain(
      `<h4>What it does today</h4><blockquote class="po-today">${SAID}</blockquote><p class="po-meta">From a failed result of ${itemLink(109, "Pay by saved card")} on Chrome, Tue 12/1 UTC.</p>`,
    )
    expect(gapOf(bugs, 204)).not.toContain("What it does today")
    expect(gapOf(bugs, 208)).not.toContain("What it does today")
    const facts = samplePlan()
    const marked = { ...facts, results: facts.results.map(r => (r.comment === SAID ? { ...r, comment: "<b>Declined</b>\nTwice." } : r)) }
    expect(gapOf(bugsOf(draw(marked, { bugsOpen: [201] })), 201)).toContain('<blockquote class="po-today">&lt;b&gt;Declined&lt;/b&gt;\nTwice.</blockquote>')
  })

  // A live result names its configuration by id alone, as the check of dev copy 2.4.0 found.
  it("names the configuration of the point that ran when the result names none, and names none when neither does", () => {
    const facts = samplePlan()
    const live = { ...facts, results: facts.results.map(r => ({ ...r, configuration: "" })) }
    const gap = gapOf(bugsOf(draw(live, { bugsOpen: [201] })), 201)
    expect(gap).toContain(`From a failed result of ${itemLink(109, "Pay by saved card")} on Chrome, Tue 12/1 UTC.</p>`)
    const pointless = { ...facts, results: facts.results.map(r => (r.comment === SAID ? { ...r, pointId: null, configuration: "" } : r)) }
    const bare = gapOf(bugsOf(draw(pointless, { bugsOpen: [201] })), 201)
    expect(bare).toContain(`From a failed result of ${itemLink(109, "Pay by saved card")}, Tue 12/1 UTC.</p>`)
    expect(bare).not.toContain(" on ,")
  })
})

describe("the totals of the Bugs", () => {
  const bugsOf = (html: string) => sectionOf(html, "bugs")
  const head = (...names: string[]) => names.map(n => `<th scope="col" class="po-num">${n}</th>`).join("")
  const cells = (...counts: number[]) => counts.map(n => `<td class="po-num${n ? "" : " po-zero"}">${n}</td>`).join("")

  it("opens the Bugs with how many the plan found, open, ready for retest and Closed, how many do not meet the exit criteria, and how many more are under test", () => {
    const bugs = bugsOf(page)
    const totals = "This plan found 6 Bugs: 5 open and 1 Closed. 1 open Bug is ready for retest. 4 Bugs do not meet the exit criteria. 2 more Bugs are under test."
    expect(bugs).toContain(`<h2 id="po-h-bugs">Bugs</h2><p class="po-totals">${totals}</p>`)
    expect(bugs.indexOf(totals)).toBeLessThan(bugs.indexOf("<h3>Found by this plan</h3>"))
  })

  it("counts the Bugs found in each state by severity, in the order of the workflow, with a total for each", () => {
    const bugs = bugsOf(page)
    const table = bugs.slice(bugs.indexOf("<h3>By state and severity</h3>"), bugs.indexOf("<h3>Found by this plan</h3>"))
    expect(table).toContain(`<thead><tr><th scope="col">State</th>${head("Severity 1", "Severity 2", "Severity 3", "No severity", "Total")}</tr></thead>`)
    expect([...table.matchAll(/<th scope="row">([^<]+)<\/th>/g)].map(m => m[1])).toEqual(["New", "Active", "Resolved", "Closed", "Total"])
    expect(table).toContain(`<tr><th scope="row">New</th>${cells(0, 1, 0, 1, 2)}</tr>`)
    expect(table).toContain(`<tr><th scope="row">Active</th>${cells(1, 0, 1, 0, 2)}</tr>`)
    expect(table).toContain(`<tr class="po-total"><th scope="row">Total</th>${cells(1, 3, 1, 1, 6)}</tr>`)
    expect(table).toContain('class="po-table po-states-table"')
  })

  it("shows Severity 1 up to the highest severity found, so a severity with no Bug still reads 0", () => {
    const facts = samplePlan()
    const noCritical = { ...facts, bugs: facts.bugs.map(b => (b.severity === 1 ? { ...b, severity: 4 } : b)) }
    expect(bugsOf(draw(noCritical))).toContain(`<th scope="col">State</th>${head("Severity 1", "Severity 2", "Severity 3", "Severity 4", "No severity", "Total")}`)
    const rated = { ...facts, bugs: facts.bugs.map(b => ({ ...b, severity: b.severity ?? 3 })) }
    expect(bugsOf(draw(rated))).not.toContain(">No severity</th>")
  })

  it("counts by state alone when no Bug has a severity, as in a Basic project", () => {
    const facts = samplePlan()
    const bugs = bugsOf(draw({ ...facts, bugs: facts.bugs.map(b => ({ ...b, severity: null })) }))
    expect(bugs).toContain("<h3>By state</h3>")
    expect(bugs).toContain(`<thead><tr><th scope="col">State</th>${head("Bugs")}</tr></thead>`)
    expect(bugs).toContain(`<tr class="po-total"><th scope="row">Total</th>${cells(6)}</tr>`)
  })

  it("says when no Bug fails the exit criteria, leaves out the retest and under test counts when there are none, and gives no totals when the plan found no Bug", () => {
    const facts = samplePlan()
    const calm = { ...facts, bugs: facts.bugs.filter(b => b.id === 202 || b.id === 204), underTest: [] }
    expect(bugsOf(draw(calm))).toContain('<p class="po-totals">This plan found 2 Bugs: 1 open and 1 Closed. No Bug fails the exit criteria.</p>')
    const one = { ...facts, bugs: facts.bugs.filter(b => b.id === 203), underTest: facts.underTest.slice(0, 1) }
    expect(bugsOf(draw(one))).toContain('<p class="po-totals">This plan found 1 Bug: 1 open and 0 Closed. 1 Bug does not meet the exit criteria. 1 more Bug is under test.</p>')
    const none = bugsOf(draw({ ...facts, bugs: [] }))
    expect(none).not.toContain("po-totals")
    expect(none).not.toContain("po-states-table")
  })

  it("counts no Bug as ready for retest when the plan names no such state", () => {
    const bugs = bugsOf(draw(samplePlan(), {}, defaultsFor("")))
    expect(bugs).toContain("This plan found 6 Bugs: 5 open and 1 Closed. 4 Bugs do not meet the exit criteria.")
    expect(bugs).not.toContain("ready for retest.</p>")
  })

  it("takes the project's order of its Bug states", () => {
    const facts = { ...samplePlan(), bugStates: ["Resolved", "Active", "New", "Closed"] }
    const bugs = bugsOf(draw(facts))
    const table = bugs.slice(bugs.indexOf('po-states-table'), bugs.indexOf("<h3>Found by this plan</h3>"))
    // Each state keeps its step of the workflow, so the project's order sorts only within a step.
    expect([...table.matchAll(/<th scope="row">([^<]+)<\/th>/g)].map(m => m[1])).toEqual(["New", "Active", "Resolved", "Closed", "Total"])
  })

  it("escapes a state's name", () => {
    const facts = samplePlan()
    const odd = { ...facts, bugs: facts.bugs.map(b => (b.id === 205 ? { ...b, state: "<Triage>" } : b)) }
    expect(bugsOf(draw(odd))).toContain('<th scope="row">&lt;Triage&gt;</th>')
  })
})
