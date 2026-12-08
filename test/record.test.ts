// The record of a plan's criteria and sign-offs, read back from the entries in the Discussion of its
// work item (src/record.ts). Azure DevOps sets who made each entry and when, so the page takes both
// from the revision. Extension storage never decides anything, and a stored document that no entry
// backs is named as not on the record. Every person here is invented.

import { describe, expect, it } from "vitest"

import { criteriaEntry, signoffEntry, withdrawalEntry } from "../src/audit"
import { DEFAULT_SETTINGS, defaultsFor, type PlanSettings } from "../src/gonogo"
import type { Counts } from "../src/model"
import {
  CRITERIA_UNREAD, entriesOf, entryBlocks, readCriteriaEntry, readRecord, readSignoffEntry, readWithdrawalEntry, RECORD_UNREAD, storedNotices, verdictWithheld, writtenEntry, type RecordEntry,
} from "../src/record"
import type { Signoff } from "../src/signoff"

const COUNTS: Counts = { passed: 9, failed: 1, blocked: 0, notRun: 0, notApplicable: 0, total: 10 }

const SIGNOFF: Signoff = {
  name: "Reviewer A", role: "Test lead", at: "2026-12-04T16:00:00.000Z", verdict: "go", counts: COUNTS, passPercent: 90, note: "Ship after the fix.",
}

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

const entry = (rev: number, html: string, by = "Reviewer A", at = `2026-12-0${Math.min(rev, 9)}T16:00:30.000Z`): RecordEntry => ({ rev, at, by, html })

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
    const signoff: Signoff = { ...SIGNOFF, role: "Lead & \"QA\"", note: "One\nTwo <script>", review: { waiting: 3, of: 10, passed: 2, failed: 1, blocked: 0 } }
    expect(readSignoffEntry(blocks(signoffEntry(signoff)))).toEqual({
      verdict: "go", typedName: "Reviewer A", role: "Lead & \"QA\"", counts: COUNTS, passPercent: 90, review: signoff.review, note: "One\nTwo <script>",
    })
  })

  it("reads a No go with no note and no outcome waiting", () => {
    expect(readSignoffEntry(blocks(signoffEntry({ ...SIGNOFF, verdict: "noGo", note: "" })))).toEqual({
      verdict: "noGo", typedName: "Reviewer A", role: "Test lead", counts: COUNTS, passPercent: 90, note: "",
    })
  })

  it("reads counts with points not applicable, and a plan with no points", () => {
    const some: Counts = { passed: 1, failed: 0, blocked: 0, notRun: 2, notApplicable: 4, total: 7 }
    expect(readSignoffEntry(blocks(signoffEntry({ ...SIGNOFF, counts: some, passPercent: 33 })))?.counts).toEqual(some)
    const none: Counts = { passed: 0, failed: 0, blocked: 0, notRun: 0, notApplicable: 0, total: 0 }
    expect(readSignoffEntry(blocks(signoffEntry({ ...SIGNOFF, verdict: "noGo", counts: none, passPercent: 0 })))?.counts).toEqual(none)
  })

  it("reads an entry from before 2.0, with the older opening and the older review words", () => {
    const old = "<p><b>Plan Overview sign-off: No go.</b></p><p>Reviewer A signed off as Test lead.</p>" +
      "<p>9 of 10 applicable points pass (90%). Points: 9 passed, 1 failed, 0 blocked, 0 not run.</p>" +
      "<p>2 of 10 outcomes are waiting for review: 1 passed and 1 failed.</p>"
    expect(readSignoffEntry(blocks(old))).toEqual({
      verdict: "noGo", typedName: "Reviewer A", role: "Test lead", counts: COUNTS, passPercent: 90, review: { waiting: 2, of: 10, passed: 1, failed: 1, blocked: 0 }, note: "",
    })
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
    expect(readRecord([])).toEqual({ settings: DEFAULT_SETTINGS, criteriaRev: null, criteriaUnread: false, history: [], signoffs: [], problems: [] })
  })

  it("has the project's own defaults when the page gives them and no change to the criteria is on it", () => {
    const scrum = defaultsFor("")
    expect(readRecord([], scrum).settings).toBe(scrum)
    expect(readRecord([entry(5, "<p>An ordinary comment.</p>")], scrum).settings).toBe(scrum)
  })

  it("takes the criteria of the latest change, and keeps every change it can read", () => {
    const record = readRecord([entry(3, criteriaEntry(DEFAULT_SETTINGS)), entry(5, "<p>An ordinary comment.</p>"), entry(8, criteriaEntry(CUSTOM))])
    expect(record.settings).toEqual(CUSTOM)
    expect(record.criteriaRev).toBe(8)
    expect(record.history).toEqual([DEFAULT_SETTINGS, CUSTOM])
    expect(record.problems).toEqual([])
  })

  it("withholds the verdict, and does not judge by the defaults, when the latest change cannot be read", () => {
    const entries = [entry(3, criteriaEntry(CUSTOM)), entry(4, criteriaEntry(CUSTOM).replace("No point is blocked.", "Nothing is blocked.").replace("At most 1 point is blocked.", "Few."))]
    const record = readRecord(entries)
    expect(record.criteriaUnread).toBe(true)
    expect(record.criteriaRev).toBe(4)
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

  it("takes the signer's name and the time from the revision Azure DevOps made", () => {
    const record = readRecord([entry(6, signoffEntry(SIGNOFF), "Reviewer B", "2026-12-06T09:15:00.000Z")])
    expect(record.signoffs).toEqual([{ ...SIGNOFF, name: "Reviewer B", at: "2026-12-06T09:15:00.000Z", rev: 6, typedName: "Reviewer A" }])
  })

  it("lists the sign-offs oldest first, and leaves out one it cannot read with a problem", () => {
    const broken = signoffEntry(SIGNOFF).replace("Points:", "Tally:")
    const record = readRecord([entry(9, signoffEntry({ ...SIGNOFF, verdict: "noGo" })), entry(2, signoffEntry(SIGNOFF)), entry(4, broken)])
    expect(record.signoffs.map(s => [s.rev, s.verdict])).toEqual([[2, "go"], [9, "noGo"]])
    expect(record.problems).toEqual(["The sign-off in revision 4 of the plan's work item cannot be read, so it is left out."])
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
  const by = (rev: number, html: string, who: string): RecordEntry => ({
    ...entry(rev, html, who), byId: `id-${who}`, byLogin: `${who.toLowerCase().replace(/ /g, ".")}@example.test`,
  })
  const withdrawal = withdrawalEntry({ name: "Reviewer A", reason: "Signed the wrong plan." })
  const nothing = (rev: number) => `The withdrawal in revision ${rev} of the plan's work item is by someone with no sign-off that stands, so it changes nothing.`

  it("lets a later sign-off by the same person replace their earlier one, and keeps both", () => {
    const record = readRecord([
      by(2, signoffEntry(SIGNOFF), "Reviewer A"), by(3, signoffEntry(SIGNOFF), "Reviewer B"), by(5, signoffEntry({ ...SIGNOFF, verdict: "noGo" }), "Reviewer A"),
    ])
    expect(record.signoffs.map(s => [s.rev, s.replaced ?? null])).toEqual([[2, { rev: 5, at: "2026-12-05T16:00:30.000Z" }], [3, null], [5, null]])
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

  it("replaces nothing when Azure DevOps does not say who made a sign-off by id", () => {
    const record = readRecord([entry(2, signoffEntry(SIGNOFF)), entry(4, signoffEntry(SIGNOFF))])
    expect(record.signoffs.map(s => s.replaced ?? null)).toEqual([null, null])
  })

  it("withdraws its author's sign-off that stands, with the reason, and keeps it on the list", () => {
    const record = readRecord([by(2, signoffEntry(SIGNOFF), "Reviewer A"), by(5, signoffEntry(SIGNOFF), "Reviewer A"), by(7, withdrawal, "Reviewer A")])
    expect(record.signoffs.map(s => [s.rev, s.replaced?.rev ?? null, s.withdrawn ?? null])).toEqual([
      [2, 5, null],
      [5, null, { rev: 7, at: "2026-12-07T16:00:30.000Z", reason: "Signed the wrong plan." }],
    ])
    expect(record.problems).toEqual([])
  })

  it("changes only its own author's sign-off, made before it, and says when it changes nothing", () => {
    const record = readRecord([
      by(1, withdrawal, "Reviewer A"), by(2, signoffEntry(SIGNOFF), "Reviewer A"), by(4, withdrawal, "Reviewer B"), by(6, withdrawal, "Reviewer A"), by(8, withdrawal, "Reviewer A"),
    ])
    expect(record.signoffs.map(s => s.withdrawn?.rev)).toEqual([6])
    expect(record.problems).toEqual([nothing(1), nothing(4), nothing(8)])
  })

  it("withdraws nothing when Azure DevOps does not say who made it by id", () => {
    const record = readRecord([entry(2, signoffEntry(SIGNOFF)), entry(4, withdrawal)])
    expect(record.signoffs[0].withdrawn).toBeUndefined()
    expect(record.problems).toEqual([nothing(4)])
  })

  it("leaves out a withdrawal it cannot read, with a problem", () => {
    const record = readRecord([by(2, signoffEntry(SIGNOFF), "Reviewer A"), by(4, withdrawal.replace("Reason:", "Why:"), "Reviewer A")])
    expect(record.signoffs[0].withdrawn).toBeUndefined()
    expect(record.problems).toEqual(["The withdrawal in revision 4 of the plan's work item cannot be read, so it is left out."])
  })
})

describe("the entries of a plan's work item", () => {
  it("keeps each revision that added a comment, with the time it was made and who made it", () => {
    const updates = [
      { id: 1, rev: 1, revisedBy: { displayName: "Owner" }, fields: { "System.ChangedDate": { newValue: "2026-12-01T10:00:00Z" }, "System.Title": { newValue: "Plan" } } },
      {
        id: 2, rev: 2, revisedBy: { displayName: "Reviewer B" }, revisedDate: new Date("9999-01-01T00:00:00Z"),
        fields: { "System.ChangedDate": { oldValue: "2026-12-01T10:00:00Z", newValue: "2026-12-02T15:30:00.123Z" }, "System.History": { newValue: "<p>Hello.</p>" } },
      },
      { id: 3, rev: 3, fields: { "System.ChangedDate": { newValue: new Date("2026-12-03T08:00:00Z") }, "System.ChangedBy": { newValue: "Reviewer C <c@example.com>" }, "System.History": { newValue: "<p>Again.</p>" } } },
      null,
    ]
    expect(entriesOf(updates)).toEqual([
      { rev: 2, at: "2026-12-02T15:30:00.123Z", by: "Reviewer B", html: "<p>Hello.</p>" },
      { rev: 3, at: "2026-12-03T08:00:00.000Z", by: "Reviewer C", byLogin: "c@example.com", html: "<p>Again.</p>" },
    ])
  })

  it("keeps the id and sign-in name Azure DevOps gives for who made each entry", () => {
    const update = { id: 5, rev: 5, revisedBy: { displayName: "Reviewer B", id: "id-b", uniqueName: "b@example.test" }, fields: { "System.History": { newValue: "<p>Mine.</p>" } } }
    expect(entriesOf([update])).toEqual([{ rev: 5, at: "", by: "Reviewer B", byId: "id-b", byLogin: "b@example.test", html: "<p>Mine.</p>" }])
  })

  it("gives no time to a revision with no time of its change, since the time it was replaced is not when it was made", () => {
    const update = { id: 4, rev: 4, revisedBy: { displayName: "Reviewer D" }, revisedDate: "2026-12-05T09:00:00Z", fields: { "System.History": { newValue: "<p>Late.</p>" } } }
    expect(entriesOf([update])).toEqual([{ rev: 4, at: "", by: "Reviewer D", html: "<p>Late.</p>" }])
  })
})

describe("the entry a save just wrote", () => {
  it("takes the revision, time and author from the work item the save returned", () => {
    const item = { id: 79, rev: 14, fields: { "System.ChangedDate": "2026-12-07T18:00:00.5Z", "System.ChangedBy": { displayName: "Reviewer B" }, "System.History": "<div>Cleaned.</div>" } }
    expect(writtenEntry(item, "<p>Sent.</p>")).toEqual({ rev: 14, at: "2026-12-07T18:00:00.500Z", by: "Reviewer B", html: "<div>Cleaned.</div>" })
  })

  it("keeps the entry sent when the work item returned has no comment, and is null with no revision", () => {
    expect(writtenEntry({ rev: 3, fields: { "System.ChangedDate": "2026-12-07T18:00:00Z", "System.ChangedBy": "Reviewer C <c@example.com>" } }, "<p>Sent.</p>"))
      .toEqual({ rev: 3, at: "2026-12-07T18:00:00.000Z", by: "Reviewer C", byLogin: "c@example.com", html: "<p>Sent.</p>" })
    const item = { rev: 4, fields: { "System.ChangedBy": { displayName: "Reviewer B", id: "id-b", uniqueName: "b@example.test" }, "System.History": "<p>Kept.</p>" } }
    expect(writtenEntry(item, "<p>Sent.</p>")).toEqual({ rev: 4, at: "", by: "Reviewer B", byId: "id-b", byLogin: "b@example.test", html: "<p>Kept.</p>" })
    expect(writtenEntry({ fields: {} }, "<p>Sent.</p>")).toBeNull()
    expect(writtenEntry(null, "<p>Sent.</p>")).toBeNull()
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
