// The record of a plan's criteria and sign-offs, read back from the entries in the Discussion of its
// work item (src/record.ts). Azure DevOps sets who made each comment and when, so the page takes both
// from the comment, and reads an edited or deleted one as first written. Extension storage never decides
// anything, and a stored document that no entry backs is named as not on the record. Every person here
// is invented.

import { describe, expect, it } from "vitest"

import { criteriaEntry, roundDatesEntry, signoffEntry, withdrawalEntry } from "../src/audit"
import { DEFAULT_SETTINGS, defaultsFor, type PlanSettings } from "../src/gonogo"
import type { Counts } from "../src/model"
import {
  CRITERIA_UNREAD, entriesOf, entryBlocks, needsVersions, readCriteriaEntry, readRecord, readRoundDatesEntry, readSignoffEntry, readWithdrawalEntry, RECORD_UNREAD, ROUND_DATES_UNREAD, storedNotices,
  verdictWithheld, type RecordEntry,
} from "../src/record"
import type { RoundDates } from "../src/rounds"
import type { DecidedSignoff } from "../src/signoff"

const COUNTS: Counts = { passed: 9, failed: 1, blocked: 0, notRun: 0, notApplicable: 0, total: 10 }

const SIGNOFF: DecidedSignoff = {
  name: "Reviewer A", role: "Test lead", at: "2026-12-04T16:00:00.000Z", verdict: "go", counts: COUNTS, passPercent: 90, note: "Ship after the fix.",
  decision: "go", criteria: { unmet: 0, of: 5 },
}
// The same sign-off with the opposite decision.
const NO_GO = { verdict: "noGo" as const, decision: "noGo" as const, criteria: { unmet: 3, of: 5 } }

const CUSTOM: PlanSettings = {
  version: 1,
  criteria: [
    { kind: "openBugs", maxSeverity: 1 },
    { kind: "passRate", atLeast: 95 },
    { kind: "failed", atMost: 2 },
    { kind: "blocked", atMost: 1 },
    { kind: "notRun", atMost: 3 },
    { kind: "waiting", atMost: 2 },
  ],
  readyForRetest: "Ready & waiting",
}

const blocks = (html: string) => entryBlocks(html)

// An entry by a person Azure DevOps names by an account id.
const entry = (id: number, html: string, by = "Reviewer A", at = `2026-12-0${Math.min(id, 9)}T16:00:30.000Z`): RecordEntry => ({ id, at, by, byId: `id-${by}`, html })

// An entry whose author Azure DevOps names by no account id.
const anonymous = (id: number, html: string): RecordEntry => {
  const { byId: _, ...rest } = entry(id, html)
  return rest
}

describe("the text of an entry", () => {
  it("splits paragraphs, divisions and list items, and keeps a line break inside one", () => {
    expect(blocks("<p><b>One.</b></p><div>Two<br>three</div><ul><li>Four.</li><li>Five.</li></ul>")).toEqual(["One.", "Two\nthree", "Four.", "Five."])
  })

  it("reads each character reference once, so text that looked like markup stays text", () => {
    expect(blocks("<p>A &amp;lt;b&amp;gt; &lt;i&gt; &quot;Q&quot; &#39;s&#x27; &amp; B</p>")).toEqual(["A &lt;b&gt; <i> \"Q\" 's' & B"])
  })

  it("drops empty blocks and the spacing Azure DevOps may add", () => {
    expect(blocks("<div>\n  <p style=\"margin:0\">One&nbsp;two</p>\n<p> </p><p>Three<br/>\n four</p></div>")).toEqual(["One two", "Three\nfour"])
  })
})

describe("an entry for a change to the exit criteria", () => {
  it("reads back the default criteria the page wrote", () => {
    expect(readCriteriaEntry(blocks(criteriaEntry(DEFAULT_SETTINGS)))).toEqual(DEFAULT_SETTINGS)
  })

  it("reads back every kind of criterion and a state that needed escaping", () => {
    expect(readCriteriaEntry(blocks(criteriaEntry(CUSTOM)))).toEqual(CUSTOM)
  })

  it("reads limits of none, one and many in the page's words", () => {
    for (const atMost of [0, 1, 7]) {
      const settings: PlanSettings = {
        version: 1,
        criteria: [
          { kind: "failed", atMost }, { kind: "blocked", atMost }, { kind: "notRun", atMost }, { kind: "waiting", atMost },
          { kind: "openBugs", maxSeverity: 4, noSeverityHolds: true },
        ],
        readyForRetest: "Resolved",
      }
      expect(readCriteriaEntry(blocks(criteriaEntry(settings)))).toEqual(settings)
    }
  })

  it("reads an entry from before 2.0, whose Bug criterion holds only Bugs with a severity", () => {
    const old = "<p><b>Plan Overview exit criteria changed.</b></p><p>The plan is a Go when every criterion is met:</p>" +
      "<ul><li>Every Bug of severity 1 to 2 is Closed.</li><li>At least 90% of the points pass.</li></ul>" +
      "<p>A Bug in Resolved puts its failed or blocked cases in the retest queue.</p>"
    expect(readCriteriaEntry(blocks(old))).toEqual({
      version: 1, criteria: [{ kind: "openBugs", maxSeverity: 2 }, { kind: "passRate", atLeast: 90 }], readyForRetest: "Resolved",
    })
  })

  it("reads the entry after Azure DevOps cleans its markup", () => {
    const cleaned = criteriaEntry(CUSTOM).replace(/<p>/g, "<div>").replace(/<\/p>/g, "</div>").replace(/<\/?b>/g, "").replace(/&amp;/g, "&#38;")
    expect(readCriteriaEntry(blocks(cleaned))).toEqual(CUSTOM)
  })

  it("cannot read an entry with a criterion it does not know, no criterion or no retest state", () => {
    const html = criteriaEntry(CUSTOM)
    expect(readCriteriaEntry(blocks(html.replace("No point is blocked.", "Nothing is blocked.").replace("At most 1 point is blocked.", "Few points are blocked.")))).toBeNull()
    expect(readCriteriaEntry(blocks(html.replace(/<ul>.*<\/ul>/, "")))).toBeNull()
    expect(readCriteriaEntry(blocks(html.replace(/<p>A Bug in .*<\/p>$/, "")))).toBeNull()
    expect(readCriteriaEntry(blocks(signoffEntry(SIGNOFF)))).toBeNull()
  })
})

describe("an entry for a sign-off", () => {
  it("reads back the verdict, the name and role typed, the counts, the review and the note", () => {
    const signoff: DecidedSignoff = { ...SIGNOFF, role: "Lead & \"QA\"", note: "One\nTwo <script>", review: { waiting: 3, of: 10, passed: 2, failed: 1, blocked: 0 } }
    expect(readSignoffEntry(blocks(signoffEntry(signoff)))).toEqual({
      verdict: "go", decision: "go", criteria: { unmet: 0, of: 5 }, typedName: "Reviewer A", role: "Lead & \"QA\"", counts: COUNTS, passPercent: 90, review: signoff.review, note: "One\nTwo <script>",
    })
  })

  it("reads a No go with no note and no outcome waiting", () => {
    expect(readSignoffEntry(blocks(signoffEntry({ ...SIGNOFF, ...NO_GO, note: "" })))).toEqual({
      ...NO_GO, typedName: "Reviewer A", role: "Test lead", counts: COUNTS, passPercent: 90, note: "",
    })
  })

  it("reads counts with points not applicable, and a plan with no points", () => {
    const some: Counts = { passed: 1, failed: 0, blocked: 0, notRun: 2, notApplicable: 4, total: 7 }
    expect(readSignoffEntry(blocks(signoffEntry({ ...SIGNOFF, counts: some, passPercent: 33 })))?.counts).toEqual(some)
    const none: Counts = { passed: 0, failed: 0, blocked: 0, notRun: 0, notApplicable: 0, total: 0 }
    expect(readSignoffEntry(blocks(signoffEntry({ ...SIGNOFF, ...NO_GO, counts: none, passPercent: 0 })))?.counts).toEqual(none)
  })

  it("reads an entry from before 2.0, with the older opening and the older review words", () => {
    const old = "<p><b>Plan Overview sign-off: No go.</b></p><p>Reviewer A signed off as Test lead.</p>" +
      "<p>9 of 10 applicable points pass (90%). Points: 9 passed, 1 failed, 0 blocked, 0 not run.</p>" +
      "<p>2 of 10 outcomes are waiting for review: 1 passed and 1 failed.</p>"
    expect(readSignoffEntry(blocks(old))).toEqual({
      verdict: "noGo", typedName: "Reviewer A", role: "Test lead", counts: COUNTS, passPercent: 90, review: { waiting: 2, of: 10, passed: 1, failed: 1, blocked: 0 }, note: "",
    })
  })

  it("reads a Go made with exit criteria not met as a Go, beside how many were not met", () => {
    const go: DecidedSignoff = { ...SIGNOFF, ...NO_GO, decision: "go" }
    const html = signoffEntry(go)
    expect(html).toContain("<b>Test Plan Overview sign-off: Go.</b>")
    expect(html).toContain("<p>Decision: Go, with 3 of 5 exit criteria not met.</p>")
    expect(readSignoffEntry(blocks(html))).toMatchObject({ verdict: "noGo", decision: "go", criteria: { unmet: 3, of: 5 } })
    for (const criteria of [{ unmet: 1, of: 1 }, { unmet: 0, of: 1 }, { unmet: 5, of: 5 }]) {
      expect(readSignoffEntry(blocks(signoffEntry({ ...go, criteria })))?.criteria).toEqual(criteria)
    }
  })

  it("gives no decision to an entry made before the page asked for one, whatever its opening says", () => {
    for (const opening of ["Go", "No go"]) {
      const old = `<p><b>Test Plan Overview sign-off: ${opening}.</b></p><p>Reviewer A signed off as Test lead.</p>` +
        "<p>9 of 10 applicable points pass (90%). Points: 9 passed, 1 failed, 0 blocked, 0 not run.</p><p>Note: I approve the release.</p>"
      const read = readSignoffEntry(blocks(old))
      expect(read).toMatchObject({ verdict: opening === "Go" ? "go" : "noGo", note: "I approve the release." })
      expect(read).not.toHaveProperty("decision")
      expect(readRecord([entry(3, old)]).signoffs[0]).not.toHaveProperty("decision")
    }
  })

  it("cannot read an entry whose decision line disagrees with its opening or counts more not met than there are", () => {
    const html = signoffEntry({ ...SIGNOFF, ...NO_GO })
    expect(readSignoffEntry(blocks(html.replace("Decision: No go", "Decision: Go")))).toBeNull()
    expect(readSignoffEntry(blocks(html.replace("3 of 5", "6 of 5")))).toBeNull()
    expect(readSignoffEntry(blocks(html.replace("3 of 5 exit criteria not met", "some exit criteria not met")))).toBeNull()
  })

  it("cannot read an entry whose counts disagree with its pass line, or that has more than it should", () => {
    const html = signoffEntry(SIGNOFF)
    expect(readSignoffEntry(blocks(html.replace("9 passed, 1 failed", "10 passed, 0 failed")))).toBeNull()
    expect(readSignoffEntry(blocks(`${html}<p>Something else.</p>`))).toBeNull()
    expect(readSignoffEntry(blocks(criteriaEntry(DEFAULT_SETTINGS)))).toBeNull()
  })
})

describe("the record of a plan", () => {
  it("has the default criteria and no sign-off when nothing is on it", () => {
    expect(readRecord([])).toEqual({
      settings: DEFAULT_SETTINGS, criteriaId: null, criteriaUnread: false, history: [], signoffs: [], roundDates: null, roundDatesId: null, roundDatesUnread: false, problems: [],
    })
  })

  it("has the project's own defaults when the page gives them and no change to the criteria is on it", () => {
    const scrum = defaultsFor("")
    expect(readRecord([], scrum).settings).toBe(scrum)
    expect(readRecord([entry(5, "<p>An ordinary comment.</p>")], scrum).settings).toBe(scrum)
  })

  it("takes the criteria of the latest change, and keeps every change it can read", () => {
    const record = readRecord([entry(3, criteriaEntry(DEFAULT_SETTINGS)), entry(5, "<p>An ordinary comment.</p>"), entry(8, criteriaEntry(CUSTOM))])
    expect(record.settings).toEqual(CUSTOM)
    expect(record.criteriaId).toBe(8)
    expect(record.history).toEqual([DEFAULT_SETTINGS, CUSTOM])
    expect(record.problems).toEqual([])
  })

  it("withholds the verdict, and does not judge by the defaults, when the latest change cannot be read", () => {
    const entries = [entry(3, criteriaEntry(CUSTOM)), entry(4, criteriaEntry(CUSTOM).replace("No point is blocked.", "Nothing is blocked.").replace("At most 1 point is blocked.", "Few."))]
    const record = readRecord(entries)
    expect(record.criteriaUnread).toBe(true)
    expect(record.criteriaId).toBe(4)
    expect(record.problems).toEqual([])
    expect(verdictWithheld(entries, record)).toBe(CRITERIA_UNREAD)
  })

  it("withholds the verdict when a reply starts with the opening of a change to the criteria", () => {
    const reply = "<div>Test Plan Overview exit criteria changed.</div><div>Why was severity 3 added?</div>"
    const entries = [entry(3, criteriaEntry(CUSTOM)), entry(5, reply)]
    const record = readRecord(entries)
    expect(record.criteriaUnread).toBe(true)
    expect(verdictWithheld(entries, record)).toBe(CRITERIA_UNREAD)
  })

  it("gives a verdict when the latest change can be read or there is none, and none when the record cannot be read", () => {
    const entries = [entry(4, criteriaEntry(CUSTOM))]
    expect(readRecord(entries).criteriaUnread).toBe(false)
    expect(verdictWithheld(entries, readRecord(entries))).toBeNull()
    expect(verdictWithheld([], readRecord([]))).toBeNull()
    expect(verdictWithheld(null, readRecord([]))).toBe(RECORD_UNREAD)
  })

  it("takes the signer's name, account and time from the comment Azure DevOps made", () => {
    const record = readRecord([entry(6, signoffEntry(SIGNOFF), "Reviewer B", "2026-12-06T09:15:00.000Z")])
    const review = { waiting: 0, of: 10, passed: 0, failed: 0, blocked: 0 }
    expect(record.signoffs).toEqual([{ ...SIGNOFF, name: "Reviewer B", at: "2026-12-06T09:15:00.000Z", review, id: 6, byId: "id-Reviewer B", typedName: "Reviewer A" }])
  })

  // From 1.3.0, which went public at 06:25 UTC on 12/6, an entry leaves out its review line only when no
  // outcome waits. Before it, no entry had one.
  it("reads a sign-off with no review line as none waiting when made since 1.3.0 went public, and as not recorded before", () => {
    const html = signoffEntry(SIGNOFF)
    const [before, since] = readRecord([entry(1, html, "Reviewer A", "2026-12-06T06:24:59.999Z"), entry(2, html, "Reviewer B", "2026-12-06T06:25:00.000Z")]).signoffs
    expect(before.review).toBeUndefined()
    expect(since.review).toEqual({ waiting: 0, of: 10, passed: 0, failed: 0, blocked: 0 })
    const waited = { waiting: 2, of: 10, passed: 1, failed: 1, blocked: 0 }
    expect(readRecord([entry(3, signoffEntry({ ...SIGNOFF, review: waited }))]).signoffs[0].review).toEqual(waited)
  })

  it("lists the sign-offs oldest first, and leaves out one it cannot read with a problem", () => {
    const broken = signoffEntry(SIGNOFF).replace("Points:", "Tally:")
    const record = readRecord([entry(9, signoffEntry({ ...SIGNOFF, ...NO_GO })), entry(2, signoffEntry(SIGNOFF)), entry(4, broken, "Reviewer C")])
    expect(record.signoffs.map(s => [s.id, s.verdict])).toEqual([[2, "go"], [9, "noGo"]])
    expect(record.problems).toEqual(["The sign-off that Reviewer C made on the plan's work item cannot be read, so it is left out."])
  })

  it("leaves out a sign-off whose author Azure DevOps names by no account, and cannot read such a change to the criteria, saying why", () => {
    const record = readRecord([entry(2, criteriaEntry(CUSTOM)), anonymous(3, signoffEntry(SIGNOFF)), anonymous(5, criteriaEntry(DEFAULT_SETTINGS))])
    expect(record.signoffs).toEqual([])
    expect(record.criteriaId).toBe(5)
    expect(record.criteriaUnread).toBe(true)
    expect(record.history).toEqual([CUSTOM])
    expect(record.problems).toEqual([
      "Azure DevOps names no account for the sign-off that Reviewer A made on the plan's work item, so it is left out.",
      "Azure DevOps names no account for the change to the exit criteria that Reviewer A made on the plan's work item, so the page cannot read it.",
    ])
  })

  it("calls an author Azure DevOps gives no name someone, so no problem it states has a gap", () => {
    const nameless = (id: number, html: string): RecordEntry => ({ ...anonymous(id, html), by: "" })
    const withdrawal = withdrawalEntry({ name: "Reviewer A", reason: "Wrong plan." })
    const record = readRecord([
      nameless(2, criteriaEntry(CUSTOM)), nameless(3, signoffEntry(SIGNOFF)), nameless(4, signoffEntry(SIGNOFF).replace("Points:", "Tally:")),
      nameless(5, withdrawal), nameless(6, withdrawal.replace("Reason:", "Why:")),
    ])
    expect(record.problems).toEqual([
      "Azure DevOps names no account for the change to the exit criteria that someone made on the plan's work item, so the page cannot read it.",
      "Azure DevOps names no account for the sign-off that someone made on the plan's work item, so it is left out.",
      "The sign-off that someone made on the plan's work item cannot be read, so it is left out.",
      "Azure DevOps names no account for the withdrawal that someone made on the plan's work item, so it is left out.",
      "The withdrawal that someone made on the plan's work item cannot be read, so it is left out.",
    ])
  })

  it("reads an edited or deleted entry as first written, and says who changed it and when", () => {
    const edited = { deleted: false, by: "Reviewer B", at: "2026-12-07T10:00:00.000Z" }
    const deleted = { deleted: true, by: "Reviewer B", at: "2026-12-07T11:00:00.000Z" }
    const record = readRecord([
      { ...entry(3, criteriaEntry(CUSTOM)), changed: edited },
      { ...entry(4, signoffEntry(SIGNOFF), "Reviewer B"), changed: deleted },
    ])
    expect(record.settings).toEqual(CUSTOM)
    expect(record.signoffs.map(s => [s.verdict, s.changed, s.replaced ?? null, s.withdrawn ?? null])).toEqual([["go", deleted, null, null]])
    expect(record.problems).toEqual([
      "The change to the exit criteria that Reviewer A made was edited later by Reviewer B, so the page reads it as first written.",
      "The sign-off that Reviewer B made was deleted from the Discussion later by Reviewer B, so the page reads it as first written.",
    ])
  })
})

describe("an entry that withdraws a sign-off", () => {
  it("reads back the name typed and the reason, with its line breaks", () => {
    expect(readWithdrawalEntry(blocks(withdrawalEntry({ name: "Reviewer A", reason: "Wrong plan.\nSee the other one." })))).toEqual({
      typedName: "Reviewer A", reason: "Wrong plan.\nSee the other one.",
    })
  })

  it("cannot read an entry that is not worded as the page words one", () => {
    const entry = withdrawalEntry({ name: "Reviewer A", reason: "Wrong plan." })
    expect(readWithdrawalEntry(blocks(entry.replace("withdrew their sign-off", "took back the sign-off")))).toBeNull()
    expect(readWithdrawalEntry(blocks(entry + "<p>More.</p>"))).toBeNull()
    expect(readWithdrawalEntry(blocks(signoffEntry(SIGNOFF)))).toBeNull()
  })
})

describe("a sign-off replaced or withdrawn", () => {
  // An entry by a person Azure DevOps names by an id and a sign-in name.
  const by = (id: number, html: string, who: string): RecordEntry => ({
    ...entry(id, html, who), byLogin: `${who.toLowerCase().replace(/ /g, ".")}@example.test`,
  })
  const withdrawal = withdrawalEntry({ name: "Reviewer A", reason: "Signed the wrong plan." })
  const nothing = (who: string) => `The withdrawal that ${who} made on the plan's work item changes nothing, since they have no sign-off that stands.`

  it("lets a later sign-off by the same person replace their earlier one, and keeps both", () => {
    const record = readRecord([
      by(2, signoffEntry(SIGNOFF), "Reviewer A"), by(3, signoffEntry(SIGNOFF), "Reviewer B"), by(5, signoffEntry({ ...SIGNOFF, ...NO_GO }), "Reviewer A"),
    ])
    expect(record.signoffs.map(s => [s.id, s.replaced ?? null])).toEqual([[2, { id: 5, at: "2026-12-05T16:00:30.000Z" }], [3, null], [5, null]])
    expect(record.problems).toEqual([])
  })

  it("keeps who made each sign-off as Azure DevOps names them, so two people with one name each keep their own", () => {
    const twin: RecordEntry = { ...by(4, signoffEntry(SIGNOFF), "Reviewer A"), byId: "id-other", byLogin: "other@example.test" }
    const record = readRecord([by(2, signoffEntry(SIGNOFF), "Reviewer A"), twin])
    expect(record.signoffs.map(s => [s.byId, s.byLogin, s.replaced ?? null])).toEqual([
      ["id-Reviewer A", "reviewer.a@example.test", null],
      ["id-other", "other@example.test", null],
    ])
  })

  it("lets a sign-off that Azure DevOps names by no account neither stand nor replace one", () => {
    const record = readRecord([entry(2, signoffEntry(SIGNOFF)), anonymous(4, signoffEntry(SIGNOFF))])
    expect(record.signoffs.map(s => [s.id, s.replaced ?? null])).toEqual([[2, null]])
  })

  it("withdraws its author's sign-off that stands, with the reason, and keeps it on the list", () => {
    const record = readRecord([by(2, signoffEntry(SIGNOFF), "Reviewer A"), by(5, signoffEntry(SIGNOFF), "Reviewer A"), by(7, withdrawal, "Reviewer A")])
    expect(record.signoffs.map(s => [s.id, s.replaced?.id ?? null, s.withdrawn ?? null])).toEqual([
      [2, 5, null],
      [5, null, { id: 7, at: "2026-12-07T16:00:30.000Z", reason: "Signed the wrong plan." }],
    ])
    expect(record.problems).toEqual([])
  })

  it("changes only its own author's sign-off, made before it, and says when it changes nothing", () => {
    const record = readRecord([
      by(1, withdrawal, "Reviewer A"), by(2, signoffEntry(SIGNOFF), "Reviewer A"), by(4, withdrawal, "Reviewer B"), by(6, withdrawal, "Reviewer A"), by(8, withdrawal, "Reviewer A"),
    ])
    expect(record.signoffs.map(s => s.withdrawn?.id)).toEqual([6])
    expect(record.problems).toEqual([nothing("Reviewer A"), nothing("Reviewer B"), nothing("Reviewer A")])
  })

  it("withdraws nothing when Azure DevOps names no account for who made it", () => {
    const record = readRecord([entry(2, signoffEntry(SIGNOFF)), anonymous(4, withdrawal)])
    expect(record.signoffs[0].withdrawn).toBeUndefined()
    expect(record.problems).toEqual(["Azure DevOps names no account for the withdrawal that Reviewer A made on the plan's work item, so it is left out."])
  })

  it("leaves out a withdrawal it cannot read, with a problem", () => {
    const record = readRecord([by(2, signoffEntry(SIGNOFF), "Reviewer A"), by(4, withdrawal.replace("Reason:", "Why:"), "Reviewer A")])
    expect(record.signoffs[0].withdrawn).toBeUndefined()
    expect(record.problems).toEqual(["The withdrawal that Reviewer A made on the plan's work item cannot be read, so it is left out."])
  })

  it("withdraws by an edited or deleted withdrawal as first written, and says so", () => {
    const record = readRecord([
      by(2, signoffEntry(SIGNOFF), "Reviewer A"), { ...by(4, withdrawal, "Reviewer A"), changed: { deleted: false, by: "Reviewer A", at: "2026-12-05T09:00:00.000Z" } },
    ])
    expect(record.signoffs[0].withdrawn?.id).toBe(4)
    expect(record.problems).toEqual(["The withdrawal that Reviewer A made was edited later by Reviewer A, so the page reads it as first written."])
  })
})

describe("the entries of a plan's work item", () => {
  // A comment as the comments API gives it: dates as Date objects and the format as a number through the
  // SDK, or as strings from a plain REST read.
  const B = { displayName: "Reviewer B", id: "id-b", uniqueName: "b@example.test" }
  const comment = (id: number, text: string, more: Record<string, unknown> = {}) => ({
    id, version: 1, isDeleted: false, text, format: 1, createdBy: B, createdDate: new Date(`2026-12-0${id % 10}T16:00:00Z`), modifiedBy: B, modifiedDate: new Date(`2026-12-0${id % 10}T16:00:00Z`), ...more,
  })

  it("keeps each comment oldest first by its id, with when it was made and the account that made it", () => {
    const comments = [
      comment(7, "<p>Later.</p>", { createdBy: { displayName: "Reviewer C" }, createdDate: "2026-12-07T08:00:00Z", format: "html" }),
      comment(3, "<p>Hello.</p>"),
      null,
    ]
    expect(entriesOf(comments, new Map())).toEqual([
      { id: 3, at: "2026-12-03T16:00:00.000Z", by: "Reviewer B", byId: "id-b", byLogin: "b@example.test", html: "<p>Hello.</p>" },
      { id: 7, at: "2026-12-07T08:00:00.000Z", by: "Reviewer C", html: "<p>Later.</p>" },
    ])
  })

  it("takes the author from the account that made the comment, never from whom it claims to be made for", () => {
    const made = comment(4, "<p>Mine.</p>", { createdOnBehalfOf: { displayName: "Someone Else" }, createdOnBehalfDate: new Date("2026-11-01T00:00:00Z") })
    expect(entriesOf([made], new Map())).toEqual([{ id: 4, at: "2026-12-04T16:00:00.000Z", by: "Reviewer B", byId: "id-b", byLogin: "b@example.test", html: "<p>Mine.</p>" }])
  })

  it("reads a comment written in Markdown by the text its author wrote, never by the markup Azure DevOps renders from it", () => {
    const source = "Test Plan Overview sign-off: Go.\n\nReviewer B signed off as QA."
    const markdown = [
      comment(5, source, { format: 0, renderedText: signoffEntry(SIGNOFF) }),
      comment(6, source, { format: "markdown", renderedText: "" }),
      comment(7, source, { format: "Markdown", version: 2, renderedText: "" }),
    ]
    const entries = entriesOf(markdown, new Map([[7, [{ version: 1, text: source, renderedText: "" }]]]))
    expect(entries.map(e => [e.id, e.html])).toEqual([[5, source], [6, source], [7, source]])
    expect(readRecord(entries)).toMatchObject({ signoffs: [], problems: [] })
  })

  it("reads an entry whose comment was switched to Markdown since as first written, so its author cannot quietly undo it", () => {
    const switched = { format: "markdown", version: 2, renderedText: "" }
    const comments = [
      comment(2, criteriaEntry(DEFAULT_SETTINGS)), comment(3, signoffEntry(SIGNOFF)),
      comment(4, "Changed.", switched), comment(5, "Changed.", switched), comment(6, "Changed.", switched),
    ]
    const versions = new Map<number, unknown>([
      [4, [{ version: 1, text: criteriaEntry(CUSTOM) }]],
      [5, [{ version: 1, text: signoffEntry({ ...SIGNOFF, ...NO_GO }) }]],
      [6, [{ version: 1, text: withdrawalEntry({ name: "Reviewer B", reason: "Wrong plan." }) }]],
    ])
    expect(comments.filter(needsVersions).map(c => c.id)).toEqual([4, 5, 6])
    const record = readRecord(entriesOf(comments, versions))
    expect(record.settings).toEqual(CUSTOM)
    expect(record.signoffs.map(s => [s.id, s.verdict, s.replaced?.id ?? null, s.withdrawn?.id ?? null])).toEqual([[3, "go", 5, null], [5, "noGo", null, 6]])
    expect(record.problems).toHaveLength(3)
    expect(readRecord(entriesOf([comment(3, signoffEntry(SIGNOFF), { format: "markdown" })], new Map())).signoffs).toHaveLength(1)
  })

  it("leaves out an edited comment that was first written empty, since it was no entry", () => {
    const edited = comment(9, signoffEntry(SIGNOFF), { version: 2 })
    expect(entriesOf([edited], new Map([[9, [{ version: 1, text: " " }, { version: 2, text: signoffEntry(SIGNOFF) }]]]))).toEqual([])
  })

  it("asks for the versions of each comment edited or deleted since it was made, and no other", () => {
    const comments: unknown[] = [comment(1, "a"), comment(2, "b", { version: 2 }), comment(3, "", { isDeleted: true }), null, { version: 3 }]
    expect(comments.filter(needsVersions).map(c => (c as { id: number }).id)).toEqual([2, 3])
  })

  it("reads an edited or deleted comment as first written, with who changed it last and when", () => {
    const C = { displayName: "Reviewer C", id: "id-c" }
    const deleted = comment(6, "", { version: 3, isDeleted: true, modifiedBy: C, modifiedDate: new Date("2026-12-08T09:30:00Z") })
    const edited = comment(8, "<p>Now.</p>", { version: 2, modifiedDate: "2026-12-08T17:00:00Z" })
    const versions = new Map<number, unknown[]>([
      [6, [{ id: 6, version: 3, isDeleted: true, text: "" }, { id: 6, version: 1, text: "<p>First.</p>" }, { id: 6, version: 2, text: "<p>Second.</p>" }]],
      [8, { count: 2, value: [{ version: 1, text: "<p>Then.</p>" }, { version: 2, text: "<p>Now.</p>" }] } as unknown as unknown[]],
    ])
    expect(entriesOf([deleted, edited], versions)).toEqual([
      { id: 6, at: "2026-12-06T16:00:00.000Z", by: "Reviewer B", byId: "id-b", byLogin: "b@example.test", html: "<p>First.</p>", changed: { deleted: true, by: "Reviewer C", at: "2026-12-08T09:30:00.000Z" } },
      { id: 8, at: "2026-12-08T16:00:00.000Z", by: "Reviewer B", byId: "id-b", byLogin: "b@example.test", html: "<p>Then.</p>", changed: { deleted: false, by: "Reviewer B", at: "2026-12-08T17:00:00.000Z" } },
    ])
  })

  it("cannot read the record when it cannot tell what an edited or deleted comment first said", () => {
    const deleted = comment(6, "", { version: 2, isDeleted: true })
    expect(() => entriesOf([deleted], new Map())).toThrow(/first written/)
    expect(() => entriesOf([deleted], new Map([[6, [{ version: 2, isDeleted: true, text: "" }]]]))).toThrow(/first written/)
    expect(() => entriesOf([deleted], new Map([[6, [{ version: 1 }, { version: 2, isDeleted: true, text: "" }]]]))).toThrow(/first written/)
    expect(() => entriesOf([{ text: "<p>No id.</p>" }], new Map())).toThrow(/cannot be read/)
  })
})

describe("what extension storage holds", () => {
  const record = readRecord([entry(3, criteriaEntry(CUSTOM)), entry(4, signoffEntry(SIGNOFF)), entry(8, criteriaEntry(DEFAULT_SETTINGS))])
  const stored = (signoffs: unknown[]) => ({ version: 1, signoffs })

  it("says nothing when storage holds nothing", () => {
    expect(storedNotices(record, null, null)).toEqual({ settings: [], signoffs: [] })
  })

  it("says nothing of stored criteria or a sign-off that an entry backs, even an older one", () => {
    const signoff = { ...SIGNOFF, at: "2026-12-04T15:59:58.000Z" }
    expect(storedNotices(record, { id: "79", __etag: 2, ...CUSTOM }, stored([signoff]))).toEqual({ settings: [], signoffs: [] })
  })

  it("names stored criteria that no entry backs", () => {
    const loose = { version: 1, criteria: [{ kind: "passRate", atLeast: 10 }], readyForRetest: "Resolved" }
    expect(storedNotices(record, loose, null).settings).toEqual([
      "The exit criteria in extension storage are not on the record of the plan's work item, so they are ignored.",
    ])
  })

  it("counts the stored sign-offs that no entry backs", () => {
    const other = { ...SIGNOFF, role: "Someone else" }
    const late = { ...SIGNOFF, at: "2026-12-04T18:00:00.000Z" }
    expect(storedNotices(record, null, stored([SIGNOFF, other])).signoffs).toEqual([
      "1 sign-off in extension storage is not on the record of the plan's work item, so it is ignored.",
    ])
    expect(storedNotices(record, null, stored([other, late, { name: "" }])).signoffs).toEqual([
      "3 sign-offs in extension storage are not on the record of the plan's work item, so they are ignored.",
    ])
    expect(storedNotices(record, null, "not a record").signoffs).toEqual([
      "The sign-offs in extension storage are not on the record of the plan's work item, so they are ignored.",
    ])
  })
})

describe("an entry for round dates", () => {
  const DATES: RoundDates = {
    timeZone: "America/Chicago",
    windows: [{ round: 1, first: "2026-11-23", last: "2026-11-27" }, { round: 2, first: "2026-11-30", last: "2026-12-04" }],
  }
  const read = (dates: RoundDates) => readRoundDatesEntry(blocks(roundDatesEntry(dates)))
  const edited = (from: string, to: string) => readRoundDatesEntry(blocks(roundDatesEntry(DATES).replace(from, to)))

  it("reads back the zone and each round the page wrote", () => {
    expect(read(DATES)).toEqual(DATES)
    expect(read({ timeZone: "UTC", windows: [{ round: 1, first: "2026-12-01", last: "2026-12-01" }] })).toEqual({ timeZone: "UTC", windows: [{ round: 1, first: "2026-12-01", last: "2026-12-01" }] })
  })

  it("reads an entry that clears the dates as no rounds", () => {
    expect(read({ timeZone: "America/Chicago", windows: [] })).toEqual({ timeZone: "", windows: [] })
  })

  it("reads nothing from a zone the browser does not know or a day the calendar does not have", () => {
    expect(edited("America/Chicago", "Mars/Olympus")).toBeNull()
    expect(edited("2026-11-27", "2026-11-31")).toBeNull()
    expect(edited("2026-11-23", "2026-1-23")).toBeNull()
    expect(edited("2026-11-23", "2026-13-23")).toBeNull()
  })

  it("reads nothing from rounds out of order, a round that ends before it starts, or rounds whose days meet", () => {
    expect(edited("Round 2:", "Round 3:")).toBeNull()
    expect(edited("Round 1:", "Round 0:")).toBeNull()
    expect(edited("2026-11-23 to", "2026-11-28 to")).toBeNull()
    expect(edited("2026-11-30 to", "2026-11-27 to")).toBeNull()
  })

  it("reads nothing from an entry with a line the page did not write or none of its rounds", () => {
    expect(edited("</ul>", "<li>Round 3 is next week.</li></ul>")).toBeNull()
    expect(readRoundDatesEntry(["Test Plan Overview round dates changed.", "Each round runs from its first to its last whole day in UTC."])).toBeNull()
    expect(readRoundDatesEntry(["Test Plan Overview round dates changed."])).toBeNull()
    expect(readRoundDatesEntry(["Test Plan Overview exit criteria changed.", "The plan's rounds have no dates."])).toBeNull()
  })
})

describe("the round dates on the record", () => {
  const OWNER = "id-Owner A"
  const FIRST: RoundDates = { timeZone: "America/Chicago", windows: [{ round: 1, first: "2026-11-23", last: "2026-11-27" }] }
  const SECOND: RoundDates = { timeZone: "America/Chicago", windows: [...FIRST.windows, { round: 2, first: "2026-11-30", last: "2026-12-04" }] }

  it("takes the latest round dates the plan's owner recorded", () => {
    const record = readRecord([entry(3, roundDatesEntry(FIRST), "Owner A"), entry(5, criteriaEntry(CUSTOM)), entry(7, roundDatesEntry(SECOND), "Owner A")], DEFAULT_SETTINGS, OWNER)
    expect(record.roundDates).toEqual(SECOND)
    expect(record.roundDatesId).toBe(7)
    expect(record.roundDatesUnread).toBe(false)
    expect(record.settings).toEqual(CUSTOM)
    expect(record.problems).toEqual([])
  })

  it("leaves out round dates someone other than the owner recorded, and says so", () => {
    const record = readRecord([entry(3, roundDatesEntry(FIRST), "Owner A"), entry(5, roundDatesEntry(SECOND), "Tester B")], DEFAULT_SETTINGS, OWNER)
    expect(record.roundDates).toEqual(FIRST)
    expect(record.roundDatesId).toBe(3)
    expect(record.problems).toEqual(["The round dates that Tester B recorded on the plan's work item are left out, since only the plan's owner records them."])
  })

  it("leaves out round dates with no account, and every round date when the page does not know the owner", () => {
    expect(readRecord([anonymous(4, roundDatesEntry(FIRST))], DEFAULT_SETTINGS, OWNER)).toMatchObject({
      roundDates: null, roundDatesId: null,
      problems: ["Azure DevOps names no account for the round dates that Reviewer A recorded on the plan's work item, so they are left out."],
    })
    expect(readRecord([entry(4, roundDatesEntry(FIRST), "Owner A")])).toMatchObject({
      roundDates: null, roundDatesId: null,
      problems: ["The page does not know the plan's owner, so the round dates that Owner A recorded on the plan's work item are left out."],
    })
  })

  it("has no round dates when the owner cleared them", () => {
    const record = readRecord([entry(3, roundDatesEntry(FIRST), "Owner A"), entry(6, roundDatesEntry({ timeZone: "UTC", windows: [] }), "Owner A")], DEFAULT_SETTINGS, OWNER)
    expect(record).toMatchObject({ roundDates: null, roundDatesId: 6, roundDatesUnread: false, problems: [] })
  })

  it("puts no run in a round by date when the owner's latest round dates cannot be read, and no earlier dates stand in", () => {
    const unreadable = roundDatesEntry(SECOND).replace("Round 2:", "Round 5:")
    const record = readRecord([entry(3, roundDatesEntry(FIRST), "Owner A"), entry(6, unreadable, "Owner A")], DEFAULT_SETTINGS, OWNER)
    expect(record).toMatchObject({ roundDates: null, roundDatesId: 6, roundDatesUnread: true, problems: [ROUND_DATES_UNREAD] })
    const later = readRecord([entry(3, unreadable, "Owner A"), entry(6, roundDatesEntry(FIRST), "Owner A")], DEFAULT_SETTINGS, OWNER)
    expect(later).toMatchObject({ roundDates: FIRST, roundDatesId: 6, roundDatesUnread: false, problems: [] })
  })

  it("reads edited round dates as first written, and says so", () => {
    const changed = { ...entry(4, roundDatesEntry(FIRST), "Owner A"), changed: { deleted: false, by: "Tester B", at: "2026-12-05T10:00:00.000Z" } }
    expect(readRecord([changed], DEFAULT_SETTINGS, OWNER)).toMatchObject({
      roundDates: FIRST,
      problems: ["The round dates entry that Owner A made was edited later by Tester B, so the page reads it as first written."],
    })
  })
})
