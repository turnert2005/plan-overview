// The form for a plan's exit criteria and its ready-for-retest state (src/editor.ts): drawn from the
// saved settings, read back from the form, and checked before it is saved.

import { describe, expect, it } from "vitest"

import {
  defaultWords, draftAfterDefault, draftOf, editorHtml, FIRST_FIELD, MAX_ROUNDS, readDefaultDraft, readDraft, readRoundDatesDraft, readyStateFrom, retestDefaultHtml,
  roundDatesDraftOf, roundDatesHtml, roundDatesOf, settingsOf, type CriteriaDraft, type RoundDatesDraft,
} from "../src/editor"
import { DEFAULT_SETTINGS, type PlanSettings } from "../src/gonogo"

const SETTINGS: PlanSettings = {
  version: 1,
  criteria: [{ kind: "openBugs", maxSeverity: 2 }, { kind: "passRate", atLeast: 95 }, { kind: "blocked", atMost: 0 }],
  readyForRetest: "Ready for test",
}

const VIEW = { planName: "Checkout release", states: ["New", "Active", "Resolved", "Closed"], problems: [] as string[] }

const unescape = (text: string) => text.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")

// The values a browser would send for the form: each input's value and each select's selected option.
function formValues(html: string): Map<string, string> {
  const values = new Map<string, string>()
  for (const m of html.matchAll(/<input name="([^"]+)"[^>]*\bvalue="([^"]*)"/g)) values.set(m[1], unescape(m[2]))
  for (const m of html.matchAll(/<select name="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    const selected = /<option value="([^"]*)" selected>/.exec(m[2])
    if (selected) values.set(m[1], unescape(selected[1]))
  }
  return values
}

describe("the draft of the criteria", () => {
  it("starts from the saved settings", () => {
    expect(draftOf(SETTINGS)).toEqual({
      rows: [{ kind: "openBugsRated", value: "2" }, { kind: "passRate", value: "95" }, { kind: "blocked", value: "0" }],
      readyForRetest: "Ready for test",
    })
    expect(draftOf(DEFAULT_SETTINGS)).toEqual({
      rows: [{ kind: "openBugs", value: "2" }, { kind: "notRun", value: "0" }, { kind: "failed", value: "0" }, { kind: "blocked", value: "0" },
        { kind: "waiting", value: "0" }],
      readyForRetest: "Resolved",
    })
  })

  it("keeps a Bug criterion saved before 2.0 as it was, and gives the defaults the one that holds a Bug with no severity", () => {
    expect(draftOf(SETTINGS).rows[0]).toEqual({ kind: "openBugsRated", value: "2" })
    expect(draftOf(DEFAULT_SETTINGS).rows[0]).toEqual({ kind: "openBugs", value: "2" })
  })

  it("comes back the same through the form", () => {
    const draft = draftOf(SETTINGS)
    expect(readDraft(formValues(editorHtml(draft, VIEW)))).toEqual(draft)
  })

  it("reads no more rows than the form says it has", () => {
    expect(readDraft(new Map([["count", "x"], ["kind-0", "failed"], ["value-0", "1"], ["ready", "Resolved"]]))).toEqual({ rows: [], readyForRetest: "Resolved" })
  })
})

describe("the criteria form held while the project's retest default changed", () => {
  const held = draftOf(DEFAULT_SETTINGS)

  it("takes the new default where it showed the one the plan used by default", () => {
    expect(draftAfterDefault(held, "Resolved", "New")).toEqual({ ...held, readyForRetest: "New" })
    expect(draftAfterDefault({ ...held, readyForRetest: " Resolved " }, "Resolved", "New").readyForRetest).toBe("New")
  })

  it("keeps a state the viewer chose, and every criterion as it was", () => {
    const chosen = { ...held, readyForRetest: "Active" }
    expect(draftAfterDefault(chosen, "Resolved", "New")).toBe(chosen)
    expect(draftAfterDefault(held, "Resolved", "New").rows).toBe(held.rows)
  })
})

describe("checking the draft", () => {
  it("turns a good draft into settings", () => {
    expect(settingsOf(draftOf(SETTINGS))).toEqual({ settings: SETTINGS, problems: [], invalid: [] })
    expect(settingsOf(draftOf(DEFAULT_SETTINGS))).toEqual({ settings: { ...DEFAULT_SETTINGS }, problems: [], invalid: [] })
    expect(settingsOf({ rows: [{ kind: "openBugs", value: "3" }], readyForRetest: "Resolved" }).settings?.criteria).toEqual([{ kind: "openBugs", maxSeverity: 3, noSeverityHolds: true }])
    expect(settingsOf({ rows: [{ kind: "openBugsRated", value: "3" }], readyForRetest: "Resolved" }).settings?.criteria).toEqual([{ kind: "openBugs", maxSeverity: 3 }])
    expect(settingsOf({ rows: [{ kind: "failed", value: " 3 " }], readyForRetest: " Resolved " })).toEqual({
      settings: { version: 1, criteria: [{ kind: "failed", atMost: 3 }], readyForRetest: "Resolved" },
      problems: [],
      invalid: [],
    })
  })

  it("names each problem, one sentence each, and saves nothing", () => {
    const draft: CriteriaDraft = {
      rows: [{ kind: "openBugs", value: "" }, { kind: "passRate", value: "120" }, { kind: "failed", value: "1.5" }, { kind: "later", value: "1" }],
      readyForRetest: " ",
    }
    expect(settingsOf(draft)).toEqual({
      settings: null,
      problems: [
        "Criterion 1 needs a number.",
        "Criterion 2 needs a percent from 0 to 100.",
        "Criterion 3 needs a whole number of points, 0 or more.",
        "Criterion 4 has a kind this page does not know.",
        "Name the Bug state that puts a case in the retest queue.",
      ],
      invalid: ["value-0", "value-1", "value-2", "kind-3", "ready"],
    })
  })

  it("needs a number for N, so a blank, a word or a negative is a problem with that field", () => {
    for (const value of ["", "   ", "abc", "1e3", "-1", "-0.5"]) {
      const { settings, problems, invalid } = settingsOf({ rows: [{ kind: "failed", value }], readyForRetest: "Resolved" })
      expect(settings).toBeNull()
      expect(problems).toHaveLength(1)
      expect(problems[0]).toMatch(/^Criterion 1 needs /)
      expect(invalid).toEqual(["value-0"])
    }
    expect(settingsOf({ rows: [{ kind: "failed", value: "0" }], readyForRetest: "Resolved" }).settings).not.toBeNull()
  })

  it("needs at least one criterion", () => {
    expect(settingsOf({ rows: [], readyForRetest: "Resolved" }).problems).toEqual(["Add at least one criterion, or use the default criteria."])
  })
})

describe("the form", () => {
  const html = editorHtml(draftOf(SETTINGS), VIEW)

  it("has a row for each criterion, with its kind and number, and a way to remove it", () => {
    expect(html).toContain('<input name="count" type="hidden" value="3">')
    expect(html).toContain('<option value="passRate" selected>At least N% of the points pass</option>')
    expect(html).toContain('<input name="value-1" type="number" inputmode="decimal" value="95"')
    expect([...html.matchAll(/data-action="remove-criterion" data-index="(\d+)"/g)].map(m => m[1])).toEqual(["0", "1", "2"])
  })

  it("offers the Bug criterion saved before 2.0 in its own words only on its own row", () => {
    expect(html).toContain('<option value="openBugsRated" selected>Every Bug of severity 1 to N is Closed</option>')
    expect(html.match(/value="openBugsRated"/g)).toHaveLength(1)
    expect(html).toContain('<option value="openBugs">Every Bug of severity 1 to N, or with no severity, is Closed</option>')
    expect(editorHtml(draftOf(DEFAULT_SETTINGS), VIEW)).not.toContain("openBugsRated")
  })

  it("offers a limit on outcomes waiting for review, as the defaults have, and reads it back", () => {
    const defaults = editorHtml(draftOf(DEFAULT_SETTINGS), VIEW)
    expect(defaults).toContain('<option value="waiting" selected>At most N outcomes wait for review</option>')
    expect(html).toContain('<option value="waiting">At most N outcomes wait for review</option>')
    expect(readDraft(formValues(defaults))).toEqual(draftOf(DEFAULT_SETTINGS))
    expect(settingsOf({ rows: [{ kind: "waiting", value: "2" }], readyForRetest: "Resolved" }).settings?.criteria).toEqual([{ kind: "waiting", atMost: 2 }])
  })

  it("offers the Bug states for the ready-for-retest state", () => {
    expect(html).toContain('<input name="ready" type="text" value="Ready for test" list="po-states"')
    expect(html).toContain('<datalist id="po-states"><option value="New"></option><option value="Active"></option><option value="Resolved"></option><option value="Closed"></option></datalist>')
  })

  it("says a save is recorded on the plan's work item", () => {
    expect(html).toContain("Each save is recorded in the Discussion of the plan's work item, which keeps who made it and when.")
  })

  it("adds, saves, cancels and goes back to the default", () => {
    for (const action of ['data-action="add-criterion"', 'type="submit"', 'data-action="cancel"', 'data-action="defaults"']) expect(html).toContain(action)
    expect(html).toContain('data-form="criteria"')
  })

  it("shows the problems above the rows", () => {
    const withProblems = editorHtml(draftOf(SETTINGS), { ...VIEW, problems: ["Criterion 1 needs a number."] })
    expect(withProblems).toContain('<ul class="po-errors" id="po-editor-problems" role="alert"><li>Criterion 1 needs a number.</li></ul>')
  })

  it("marks each field a problem is about and points it at the problems, and no other", () => {
    const marked = editorHtml(draftOf(SETTINGS), { ...VIEW, problems: ["Criterion 2 needs a number.", "Name the Bug state that puts a case in the retest queue."], invalid: ["value-1", "ready"] })
    const flagged = [...marked.matchAll(/name="([^"]+)"[^>]*aria-invalid="true" aria-describedby="po-editor-problems"/g)].map(m => m[1])
    expect(flagged).toEqual(["value-1", "ready"])
    expect(html).not.toContain("aria-invalid")
  })

  it("opens on the first criterion's kind, past the hidden count, or on the retest state when there is none", () => {
    expect(FIRST_FIELD).toBe('select, input:not([type="hidden"])')
    const first = (drawn: string) => drawn.match(/<(?:select|input)\b(?![^>]*type="hidden")[^>]*>/)![0]
    expect(html.indexOf('type="hidden"')).toBeLessThan(html.indexOf("<select"))
    expect(first(html)).toContain('name="kind-0"')
    expect(first(editorHtml({ rows: [], readyForRetest: "" }, VIEW))).toContain('name="ready"')
  })

  it("names each N for a screen reader by its criterion, and says Escape cancels", () => {
    expect(html).toContain('<span>N<span class="po-hidden"> for criterion 2</span></span>')
    expect(html).toContain('<button type="button" data-action="cancel" aria-keyshortcuts="Escape">Cancel</button>')
  })

  it("escapes the plan's name, the states and the problems, and has no em or en dash", () => {
    const evil = `<img src=x onerror=alert(1)> "q"`
    const drawn = editorHtml({ rows: [{ kind: "failed", value: evil }], readyForRetest: evil }, { planName: evil, states: [evil], problems: [evil] })
    expect(drawn).not.toContain("<img")
    expect(editorHtml({ rows: [], readyForRetest: evil }, { planName: evil, states: [evil, "New"], known: true, problems: [] })).not.toContain("<img")
    expect(editorHtml({ rows: [], readyForRetest: evil }, { planName: evil, states: ["New"], known: true, problems: [] })).not.toContain("<img")
    expect(drawn).not.toMatch(/[\u2013\u2014]/)
    expect(html).not.toMatch(/[\u2013\u2014]/)
  })
})

describe("the ready-for-retest state, when the page read every state of the project's Bug types", () => {
  const KNOWN = { ...VIEW, known: true }
  const row = [{ kind: "failed", value: "0" }]

  it("is chosen from those states only", () => {
    const html = editorHtml(draftOf(DEFAULT_SETTINGS), KNOWN)
    expect(html).toContain('<select name="ready"><option value="New">New</option><option value="Active">Active</option>' +
      '<option value="Resolved" selected>Resolved</option><option value="Closed">Closed</option></select>')
    expect(html).not.toContain('name="ready" type="text"')
    expect(html).not.toContain("<datalist")
    expect(readDraft(formValues(html))).toEqual(draftOf(DEFAULT_SETTINGS))
  })

  it("asks for a choice when the defaults name no state", () => {
    const html = editorHtml({ ...draftOf(DEFAULT_SETTINGS), readyForRetest: "" }, KNOWN)
    expect(html).toContain('<select name="ready"><option value="" selected>Choose a Bug state</option><option value="New">New</option>')
    expect(readDraft(formValues(html)).readyForRetest).toBe("")
  })

  it("shows a saved state that no Bug type has as such, so a save without a change is refused", () => {
    const html = editorHtml(draftOf(SETTINGS), KNOWN)
    expect(html).toContain('<option value="Ready for test" selected>Ready for test, a state no Bug type of the project has</option>')
    expect(html.match(/ selected>/g)!.length).toBe(4)
  })

  it("refuses a state no Bug type has, and saves the project's own spelling of one it has", () => {
    expect(settingsOf({ rows: row, readyForRetest: "Ready for retest" }, VIEW.states)).toEqual({
      settings: null, problems: ["The project's Bug types have no state named Ready for retest, so choose one they have."], invalid: ["ready"],
    })
    expect(settingsOf({ rows: row, readyForRetest: " resolved " }, VIEW.states).settings?.readyForRetest).toBe("Resolved")
  })

  it("takes the state as typed when the page could not read the project's Bug states", () => {
    expect(settingsOf({ rows: row, readyForRetest: "Ready for retest" }).settings?.readyForRetest).toBe("Ready for retest")
    expect(settingsOf({ rows: row, readyForRetest: "Ready for retest" }, null).settings?.readyForRetest).toBe("Ready for retest")
  })
})

describe("a Bug state typed for the retest queue", () => {
  it("is the project's own spelling of a state its Bug types have", () => {
    expect(readyStateFrom(" resolved ", VIEW.states)).toEqual({ state: "Resolved", problem: null })
    expect(readyStateFrom(" Ready for retest ")).toEqual({ state: "Ready for retest", problem: null })
  })

  it("names the one problem that stops it", () => {
    expect(readyStateFrom(" ", VIEW.states)).toEqual({ state: null, problem: "Name the Bug state that puts a case in the retest queue." })
    expect(readyStateFrom("x".repeat(129))).toEqual({ state: null, problem: "Keep the Bug state to 128 characters." })
    expect(readyStateFrom("Ready for retest", VIEW.states)).toEqual({
      state: null, problem: "The project's Bug types have no state named Ready for retest, so choose one they have.",
    })
  })
})

describe("the project's retest default", () => {
  const STANDING = { readyForRetest: "Ready for test", by: "Reviewer A", when: "Thu 12/3, 9:00 AM MST" }

  it("is said in one sentence, with who set it and when, or what applies without it", () => {
    expect(defaultWords(STANDING, "Resolved")).toBe("The project's retest default is Ready for test, set by Reviewer A on Thu 12/3, 9:00 AM MST.")
    expect(defaultWords({ ...STANDING, when: "" }, "Resolved")).toBe("The project's retest default is Ready for test, set by Reviewer A.")
    expect(defaultWords({ ...STANDING, by: "", when: "" }, "Resolved")).toBe("The project's retest default is Ready for test, set by someone.")
    expect(defaultWords(null, "Resolved")).toBe("The project has no retest default, so a plan with no exit criteria of its own uses Resolved.")
    expect(defaultWords(null, "")).toBe("The project has no retest default, so a plan with no exit criteria of its own has no retest queue.")
  })

  it("is offered for a change under the plan's own state in the criteria form", () => {
    const html = editorHtml(draftOf(SETTINGS), { ...VIEW, projectDefault: defaultWords(STANDING, "Resolved") })
    expect(html).toContain('<p class="po-default">The project&#39;s retest default is Ready for test, set by Reviewer A on Thu 12/3, 9:00 AM MST. ' +
      '<button type="button" data-action="default-edit">Change the project\'s retest default</button></p>')
    expect(html.indexOf("po-default")).toBeGreaterThan(html.indexOf('name="ready"'))
    expect(editorHtml(draftOf(SETTINGS), VIEW)).not.toContain("po-default")
  })

  const DEFAULT_VIEW = { states: VIEW.states, known: true, problems: [] as string[], now: defaultWords(STANDING, "Resolved") }

  it("has its own form, which says what applies now and offers the Bug states", () => {
    const html = retestDefaultHtml("Resolved", DEFAULT_VIEW)
    expect(html).toMatch(/^<form class="po-form po-editor" data-form="retest-default" novalidate><h2 id="po-editor-title">Retest default for the project<\/h2>/)
    expect(html).toContain("A plan with exit criteria of its own keeps its own state.")
    expect(html).toContain("<p>The project&#39;s retest default is Ready for test, set by Reviewer A on Thu 12/3, 9:00 AM MST.</p>")
    expect(html).toContain('<select name="ready"><option value="New">New</option><option value="Active">Active</option><option value="Resolved" selected>Resolved</option>')
    expect(html).toContain('<button type="submit" class="po-primary">Save</button><button type="button" data-action="default-cancel" aria-keyshortcuts="Escape">Cancel</button>')
    expect(readDefaultDraft(formValues(html))).toBe("Resolved")
    expect(html.match(/<(?:select|input)\b(?![^>]*type="hidden")[^>]*>/)![0]).toContain('name="ready"')
  })

  it("offers the states to type from when the page could not read them all", () => {
    const html = retestDefaultHtml("Ready for test", { ...DEFAULT_VIEW, known: false })
    expect(html).toContain('<input name="ready" type="text" value="Ready for test" list="po-states" maxlength="128">')
    expect(readDefaultDraft(formValues(html))).toBe("Ready for test")
    expect(readDefaultDraft(new Map())).toBe("")
  })

  it("marks the state when the last save had a problem with it", () => {
    const html = retestDefaultHtml("", { ...DEFAULT_VIEW, problems: ["Name the Bug state that puts a case in the retest queue."], invalid: ["ready"] })
    expect(html).toContain('<ul class="po-errors" id="po-editor-problems" role="alert"><li>Name the Bug state that puts a case in the retest queue.</li></ul>')
    expect(html).toContain('<select name="ready" aria-invalid="true" aria-describedby="po-editor-problems">')
  })

  it("escapes every text it draws", () => {
    const evil = '<img src=x onerror="alert(1)">'
    const html = retestDefaultHtml(evil, { states: [evil], problems: [evil], now: evil })
    expect(html).not.toContain("<img")
    expect(editorHtml(draftOf(SETTINGS), { ...VIEW, projectDefault: evil })).not.toContain("<img")
  })
})

describe("the round dates form", () => {
  const DATES = {
    timeZone: "America/Chicago",
    windows: [{ round: 1, first: "2026-11-23", last: "2026-11-27" }, { round: 2, first: "2026-11-30", last: "2026-12-04" }],
  }
  const ROUNDS_VIEW = { planName: "Checkout release", timeZone: "America/Chicago", problems: [] as string[] }
  const draft = (...rows: [string, string][]): RoundDatesDraft => ({ rows: rows.map(([first, last]) => ({ first, last })) })

  it("starts from the round dates on the record, or from none", () => {
    expect(roundDatesDraftOf(DATES)).toEqual(draft(["2026-11-23", "2026-11-27"], ["2026-11-30", "2026-12-04"]))
    expect(roundDatesDraftOf(null)).toEqual({ rows: [] })
  })

  it("reads back what the form holds, up to the most rounds a form may hold", () => {
    const html = roundDatesHtml(roundDatesDraftOf(DATES), ROUNDS_VIEW)
    expect(readRoundDatesDraft(formValues(html))).toEqual(roundDatesDraftOf(DATES))
    expect(readRoundDatesDraft(new Map([["count", String(MAX_ROUNDS + 5)]])).rows).toHaveLength(MAX_ROUNDS)
    expect(readRoundDatesDraft(new Map([["count", "x"]]))).toEqual({ rows: [] })
  })

  it("numbers the rounds in order and records them in the viewer's zone", () => {
    expect(roundDatesOf(draft(["2026-11-23", "2026-11-27"], [" 2026-11-30 ", "2026-12-04"]), "America/Chicago")).toEqual({ dates: DATES, problems: [], invalid: [] })
    expect(roundDatesOf(draft(["2026-12-01", "2026-12-01"]), "UTC").dates).toEqual({ timeZone: "UTC", windows: [{ round: 1, first: "2026-12-01", last: "2026-12-01" }] })
  })

  it("clears the round dates when the form holds no round", () => {
    expect(roundDatesOf({ rows: [] }, "America/Chicago")).toEqual({ dates: { timeZone: "America/Chicago", windows: [] }, problems: [], invalid: [] })
  })

  it("needs a first and a last day the calendar has for each round", () => {
    expect(roundDatesOf(draft(["", "2026-11-27"], ["2026-11-30", "2026-02-30"]), "UTC")).toEqual({
      dates: null, problems: ["Round 1 needs a first day.", "Round 2 needs a last day."], invalid: ["first-0", "last-1"],
    })
  })

  it("needs each round to end on or after its first day and to start after the round before ends", () => {
    expect(roundDatesOf(draft(["2026-11-27", "2026-11-23"]), "UTC")).toEqual({ dates: null, problems: ["Round 1 ends before it starts."], invalid: ["last-0"] })
    expect(roundDatesOf(draft(["2026-11-23", "2026-11-27"], ["2026-11-27", "2026-12-04"]), "UTC")).toEqual({
      dates: null, problems: ["Round 2 starts before round 1 ends."], invalid: ["first-1"],
    })
  })

  const html = roundDatesHtml(roundDatesDraftOf(DATES), ROUNDS_VIEW)

  it("has a row for each round with its first and last day, and a way to remove it", () => {
    expect(html).toContain('data-form="round-dates"')
    expect(html).toContain('<input name="count" type="hidden" value="2">')
    expect(html).toContain('<input name="first-1" type="date" value="2026-11-30"')
    expect(html).toContain('<input name="last-1" type="date" value="2026-12-04"')
    expect(html).toContain("<span>First day<span class=\"po-hidden\"> of round 2</span></span>")
    expect([...html.matchAll(/data-action="remove-round" data-index="(\d+)"/g)].map(m => m[1])).toEqual(["0", "1"])
    expect(html).toContain('data-action="add-round"')
    expect(html).toContain('data-action="round-dates-cancel" aria-keyshortcuts="Escape"')
  })

  it("names the viewer's zone, who may save and that run names come first", () => {
    expect(html).toContain("<h2 id=\"po-editor-title\">Round dates for Checkout release</h2>")
    expect(html).toContain("whole day in America/Chicago, your time zone")
    expect(html).toContain("Only the plan&#39;s owner")
    expect(html).toContain("only while no run name starts with a round, such as &quot;Round 2:&quot; or &quot;UAT round 2&quot;.")
  })

  it("says when run names set the dates aside, and when the record holds them in another zone", () => {
    expect(html).not.toContain("po-default")
    const aside = roundDatesHtml(roundDatesDraftOf(DATES), { ...ROUNDS_VIEW, namesAside: true, recordedZone: "Europe/London" })
    expect(aside).toContain("Run names give this plan&#39;s rounds now, so these dates apply only once no run name carries a round.")
    expect(aside).toContain("The round dates on the record are whole days in Europe/London, and a save records them in America/Chicago.")
  })

  it("marks the fields its problems are about, and stops adding rounds at the most a form may hold", () => {
    const wrong = roundDatesHtml(draft(["2026-11-27", "2026-11-23"]), { ...ROUNDS_VIEW, problems: ["Round 1 ends before it starts."], invalid: ["last-0"] })
    expect(wrong).toContain('role="alert"')
    expect(wrong).toMatch(/<input name="last-0" type="date" value="2026-11-23" aria-invalid="true"/)
    const full = roundDatesHtml({ rows: Array.from({ length: MAX_ROUNDS }, () => ({ first: "", last: "" })) }, ROUNDS_VIEW)
    expect(full).not.toContain('data-action="add-round"')
  })

  it("escapes the plan's name and the days typed", () => {
    const evil = roundDatesHtml(draft(['"><img src=x>', ""]), { ...ROUNDS_VIEW, planName: "<img src=x>" })
    expect(evil).not.toContain("<img")
  })
})
