// The entries the page adds to the Discussion of a plan's work item (src/audit.ts), so Azure DevOps
// keeps who signed off or changed the exit criteria, and when. Every person here is invented.

import { describe, expect, it } from "vitest"

import { criteriaEntry, historyPatch, retestDefaultEntry, roundDatesEntry, signoffEntry, withdrawalEntry } from "../src/audit"
import { DEFAULT_SETTINGS, type PlanSettings } from "../src/gonogo"
import type { Counts } from "../src/model"
import type { DecidedSignoff } from "../src/signoff"

const COUNTS: Counts = { passed: 9, failed: 1, blocked: 0, notRun: 0, notApplicable: 0, total: 10 }

const SIGNOFF: DecidedSignoff = {
  name: "Reviewer A", role: "Test lead", at: "2026-12-04T16:00:00.000Z", verdict: "go", counts: COUNTS, passPercent: 90, note: "Ship after the fix.",
  decision: "go", criteria: { unmet: 2, of: 5 },
}

describe("the entry for a sign-off", () => {
  it("names the decision, the signer and role, the counts, the exit criteria not met and the note", () => {
    expect(signoffEntry(SIGNOFF)).toBe(
      "<p><b>Test Plan Overview sign-off: Go.</b></p>" +
      "<p>Reviewer A signed off as Test lead.</p>" +
      "<p>9 of 10 applicable points pass (90%). Points: 9 passed, 1 failed, 0 blocked, 0 not run.</p>" +
      "<p>Decision: Go, with 2 of 5 exit criteria not met.</p>" +
      "<p>Note: Ship after the fix.</p>",
    )
  })

  it("says how many outcomes were waiting for review, only when some were", () => {
    expect(signoffEntry({ ...SIGNOFF, review: { waiting: 1, of: 10, passed: 0, failed: 1, blocked: 0 } })).toContain(
      "<p>9 of 10 applicable points pass (90%). Points: 9 passed, 1 failed, 0 blocked, 0 not run.</p>" +
      "<p>Decision: Go, with 2 of 5 exit criteria not met.</p>" +
      "<p>1 of 10 outcomes is provisional until someone reviews it: 1 failed.</p>" +
      "<p>Note: Ship after the fix.</p>",
    )
    expect(signoffEntry({ ...SIGNOFF, review: { waiting: 0, of: 10, passed: 0, failed: 0, blocked: 0 } })).not.toContain("provisional")
  })

  it("says No go, and leaves out an empty note", () => {
    const entry = signoffEntry({ ...SIGNOFF, decision: "noGo", note: "" })
    expect(entry).toContain("<b>Test Plan Overview sign-off: No go.</b>")
    expect(entry).not.toContain("Note:")
  })

  it("escapes what a person typed and keeps the note's line breaks", () => {
    const entry = signoffEntry({ ...SIGNOFF, name: "A <b>", role: "Lead & \"QA\"", note: "One\nTwo <script>" })
    expect(entry).toContain("<p>A &lt;b&gt; signed off as Lead &amp; &quot;QA&quot;.</p>")
    expect(entry).toContain("<p>Note: One<br>Two &lt;script&gt;</p>")
    expect(entry).not.toContain("<script>")
  })
})

describe("the entry that withdraws a sign-off", () => {
  it("names who withdrew their sign-off and why", () => {
    expect(withdrawalEntry({ name: "Reviewer A", reason: "Signed the wrong plan." })).toBe(
      "<p><b>Test Plan Overview sign-off withdrawn.</b></p>" +
      "<p>Reviewer A withdrew their sign-off.</p>" +
      "<p>Reason: Signed the wrong plan.</p>",
    )
  })

  it("never reads as a sign-off to a reader that looks for the opening of one", () => {
    const entry = withdrawalEntry({ name: "Go.", reason: "Test Plan Overview sign-off Go. Go." })
    expect(entry).not.toMatch(/Test Plan Overview sign-off:\s*(No go|Go)\./i)
  })

  it("escapes what a person typed and keeps the reason's line breaks", () => {
    const entry = withdrawalEntry({ name: "A <b>", reason: "One\nTwo <script>" })
    expect(entry).toContain("<p>A &lt;b&gt; withdrew their sign-off.</p>")
    expect(entry).toContain("<p>Reason: One<br>Two &lt;script&gt;</p>")
  })
})

describe("the entry for a change to the exit criteria", () => {
  it("lists each criterion in the page's words and the ready-for-retest state", () => {
    expect(criteriaEntry(DEFAULT_SETTINGS)).toBe(
      "<p><b>Test Plan Overview exit criteria changed.</b></p>" +
      "<p>The plan is a Go when every criterion is met:</p>" +
      "<ul><li>Every Bug of severity 1 to 2, or with no severity, is Closed.</li><li>Every point has run.</li>" +
      "<li>No point fails.</li><li>No point is blocked.</li><li>No outcome waits for review.</li></ul>" +
      "<p>A Bug in Resolved puts its failed or blocked cases in the retest queue.</p>",
    )
  })

  it("escapes the state a team typed", () => {
    const settings: PlanSettings = { version: 1, criteria: [{ kind: "passRate", atLeast: 95 }], readyForRetest: "Ready <now>" }
    const entry = criteriaEntry(settings)
    expect(entry).toContain("<li>At least 95% of the points pass.</li>")
    expect(entry).toContain("<p>A Bug in Ready &lt;now&gt; puts its failed or blocked cases in the retest queue.</p>")
  })
})

describe("the entry for a change to the project's retest default", () => {
  it("names the state that plans with no exit criteria of their own retest by", () => {
    expect(retestDefaultEntry("Ready for test")).toBe(
      "<p><b>Test Plan Overview project retest default changed.</b></p>" +
      "<p>Until a plan of this project has exit criteria on its record, a Bug in Ready for test puts its failed or blocked cases in the retest queue.</p>",
    )
  })

  it("escapes the state a team typed", () => {
    expect(retestDefaultEntry("Ready <now> & then")).toContain("a Bug in Ready &lt;now&gt; &amp; then puts")
  })
})

describe("the change to the work item", () => {
  it("adds the entry to the Discussion as one patch operation", () => {
    // 0 is the REST client's Operation.Add, which the service took live in place of "add".
    expect(historyPatch("<p>x</p>")).toEqual([{ op: 0, path: "/fields/System.History", value: "<p>x</p>" }])
  })

  it("first tests the revision it read, so a change made meanwhile stops it", () => {
    // 5 is the REST client's Operation.Test.
    expect(historyPatch("<p>x</p>", 12)).toEqual([
      { op: 5, path: "/rev", value: 12 },
      { op: 0, path: "/fields/System.History", value: "<p>x</p>" },
    ])
  })
})

describe("the entry for a change to the round dates", () => {
  it("names the owner's time zone and each round's first and last day", () => {
    expect(roundDatesEntry({
      timeZone: "America/Chicago",
      windows: [{ round: 1, first: "2026-11-23", last: "2026-11-27" }, { round: 2, first: "2026-11-30", last: "2026-12-04" }],
    })).toBe(
      "<p><b>Test Plan Overview round dates changed.</b></p>" +
      "<p>Each round runs from its first to its last whole day in America/Chicago.</p>" +
      "<ul><li>Round 1: 2026-11-23 to 2026-11-27.</li><li>Round 2: 2026-11-30 to 2026-12-04.</li></ul>",
    )
  })

  it("says the rounds have no dates when the owner clears them", () => {
    expect(roundDatesEntry({ timeZone: "America/Chicago", windows: [] })).toBe(
      "<p><b>Test Plan Overview round dates changed.</b></p><p>The plan's rounds have no dates.</p>",
    )
  })
})
