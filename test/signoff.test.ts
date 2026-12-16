// The sign-off record (src/signoff.ts): who signed off, when, at what verdict and on what counts, as
// saved per plan in the extension's data storage. Every person here is invented.

import { describe, expect, it } from "vitest"

import { makeSignoff, makeWithdrawal, planDecision, readSignoffs, type Decision, type Signoff, type Standing } from "../src/signoff"
import type { Counts } from "../src/model"
import type { Waiting } from "../src/review"

const COUNTS: Counts = { passed: 8, failed: 1, blocked: 1, notRun: 0, notApplicable: 0, total: 10 }

const SIGNOFF: Signoff = {
  name: "Reviewer A", role: "Test lead", at: "2026-12-03T16:00:00.000Z", verdict: "noGo", counts: COUNTS, passPercent: 80, note: "",
}

const REVIEW: Waiting = { waiting: 2, of: 10, passed: 1, failed: 1, blocked: 0 }

// A sign-off that recorded how many outcomes were waiting for review, as every sign-off since 1.3.0 does.
const REVIEWED: Signoff = { ...SIGNOFF, review: REVIEW }

describe("withdrawing a sign-off", () => {
  it("records who withdrew it and why", () => {
    expect(makeWithdrawal({ name: " Reviewer A ", reason: " Signed the wrong plan. " })).toEqual({
      withdrawal: { name: "Reviewer A", reason: "Signed the wrong plan." }, problems: [],
    })
  })

  it("needs a reason, kept short, and the name of who withdraws it", () => {
    expect(makeWithdrawal({ name: "Reviewer A", reason: " " })).toEqual({ withdrawal: null, problems: ["Say why you withdraw it."] })
    expect(makeWithdrawal({ name: "Reviewer A", reason: "y".repeat(1001) }).problems).toEqual(["Keep the reason to 1000 characters."])
    expect(makeWithdrawal({ name: "", reason: "Wrong plan." }).problems).toEqual(["The page could not tell who you are, so it cannot withdraw a sign-off."])
  })
})

const MET = { unmet: 0, of: 5 }

describe("what the people who signed off decided", () => {
  const by = (name: string, day: number, decision?: Decision, standing: Standing = {}) => ({ ...SIGNOFF, name, at: `2026-12-0${day}T16:00:00.000Z`, ...(decision ? { decision } : {}), ...standing })

  it("is none until a sign-off records one", () => {
    expect(planDecision([]).decision).toBeNull()
    expect(planDecision([by("Reviewer A", 1)])).toMatchObject({ decision: null, undecided: [{ name: "Reviewer A" }] })
  })

  it("is No go while anyone's No go stands, whoever decided Go and when", () => {
    expect(planDecision([by("Reviewer A", 1, "go"), by("Reviewer B", 2, "go")]).decision).toBe("go")
    expect(planDecision([by("Reviewer A", 1, "noGo"), by("Reviewer B", 2, "go"), by("Reviewer C", 3, "go")]).decision).toBe("noGo")
    expect(planDecision([by("Reviewer B", 2, "go"), by("Reviewer A", 3, "noGo")]).decision).toBe("noGo")
  })

  it("is Go again once the person who decided No go changes or withdraws it", () => {
    const go = by("Reviewer B", 2, "go")
    const at = "2026-12-04T16:00:00.000Z"
    expect(planDecision([by("Reviewer A", 1, "noGo", { replaced: { id: 9, at } }), go, by("Reviewer A", 4, "go")]).decision).toBe("go")
    expect(planDecision([by("Reviewer A", 1, "noGo", { withdrawn: { id: 9, at, reason: "Fixed." } }), go]).decision).toBe("go")
  })

  it("gives each side the latest first", () => {
    expect(planDecision([by("Reviewer A", 1, "go"), by("Reviewer B", 3, "go"), by("Reviewer C", 2, "go")]).go.map(s => s.name)).toEqual(["Reviewer B", "Reviewer C", "Reviewer A"])
  })
})

describe("making a sign-off", () => {
  it("needs a decision, and never takes one from the exit criteria", () => {
    for (const criteria of [MET, { unmet: 3, of: 5 }]) {
      expect(makeSignoff({ name: "Reviewer A", role: "Test lead", note: "" }, SIGNOFF.at, criteria, COUNTS, REVIEW)).toEqual({ signoff: null, problems: ["Choose Go or No go."] })
    }
  })

  it("records the signer, the role, the time, the decision, the exit criteria not met, the counts and the outcomes waiting for review it was made on", () => {
    expect(makeSignoff({ name: "Reviewer A", role: "  Test lead ", note: " Ship after the fix. ", decision: "go" }, "2026-12-03T16:00:00.000Z", { unmet: 2, of: 5 }, COUNTS, REVIEW)).toEqual({
      signoff: { name: "Reviewer A", role: "Test lead", at: "2026-12-03T16:00:00.000Z", verdict: "noGo", decision: "go", criteria: { unmet: 2, of: 5 }, counts: COUNTS, passPercent: 80, review: REVIEW, note: "Ship after the fix." },
      problems: [],
    })
  })

  it("needs a role, and keeps the role and the note short", () => {
    expect(makeSignoff({ name: "Reviewer A", role: "  ", note: "", decision: "go" }, SIGNOFF.at, MET, COUNTS, REVIEW)).toEqual({ signoff: null, problems: ["Give your role."] })
    expect(makeSignoff({ name: "Reviewer A", role: "x".repeat(101), note: "y".repeat(1001), decision: "go" }, SIGNOFF.at, MET, COUNTS, REVIEW).problems).toEqual([
      "Keep the role to 100 characters.",
      "Keep the note to 1000 characters.",
    ])
  })

  it("records no sign-off while the page shows no verdict", () => {
    expect(makeSignoff({ name: "Reviewer A", role: "Test lead", note: "", decision: "go" }, SIGNOFF.at, null, COUNTS, REVIEW)).toEqual({
      signoff: null, problems: ["The page shows no verdict, so it cannot record a sign-off."],
    })
  })

  it("needs the signer's name", () => {
    expect(makeSignoff({ name: " ", role: "Test lead", note: "", decision: "go" }, SIGNOFF.at, MET, COUNTS, REVIEW).problems).toEqual(["The page could not tell who you are, so it cannot record a sign-off."])
  })
})

describe("reading the saved sign-offs", () => {
  it("has none when nothing is saved", () => {
    expect(readSignoffs(undefined)).toEqual({ signoffs: [], problems: [] })
    expect(readSignoffs(null)).toEqual({ signoffs: [], problems: [] })
  })

  it("reads a saved record, ignoring the storage's own keys", () => {
    expect(readSignoffs({ id: "41", __etag: 3, version: 1, signoffs: [SIGNOFF] })).toEqual({ signoffs: [SIGNOFF], problems: [] })
  })

  it("reads the outcomes waiting for review, and none for a sign-off saved before they were recorded", () => {
    expect(readSignoffs({ version: 1, signoffs: [REVIEWED, SIGNOFF, { ...SIGNOFF, review: null }] })).toEqual({ signoffs: [REVIEWED, SIGNOFF, SIGNOFF], problems: [] })
    expect(readSignoffs({ version: 1, signoffs: [SIGNOFF] }).signoffs[0]).not.toHaveProperty("review")
  })

  // A save answers with the time turned into a Date, while a read answers with the saved string.
  it("reads a time that the storage handed back as a Date", () => {
    expect(readSignoffs({ version: 1, signoffs: [{ ...SIGNOFF, at: new Date(SIGNOFF.at) }] })).toEqual({ signoffs: [SIGNOFF], problems: [] })
  })

  it("leaves out a sign-off it cannot read and says which", () => {
    const bad = [
      { ...SIGNOFF, verdict: "maybe" }, { ...SIGNOFF, at: "yesterday" }, { ...SIGNOFF, counts: { passed: -1 } }, { ...SIGNOFF, passPercent: 101 }, "x", { ...SIGNOFF, at: new Date(Number.NaN) },
      { ...SIGNOFF, review: "x" }, { ...SIGNOFF, review: { ...REVIEW, failed: -1 } }, { ...SIGNOFF, review: { ...REVIEW, waiting: 3 } }, { ...SIGNOFF, review: { ...REVIEW, of: 1 } },
    ]
    const read = readSignoffs({ version: 1, signoffs: [SIGNOFF, ...bad] })
    expect(read.signoffs).toEqual([SIGNOFF])
    expect(read.problems).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(n => `Sign-off ${n} cannot be read, so it is left out.`))
  })

  it("says so when the record cannot be read or is from a newer version", () => {
    expect(readSignoffs("x")).toEqual({ signoffs: [], problems: ["The saved sign-offs cannot be read."] })
    expect(readSignoffs({ version: 1, signoffs: "x" })).toEqual({ signoffs: [], problems: ["The saved sign-offs cannot be read."] })
    expect(readSignoffs({ version: 2, signoffs: [] })).toEqual({ signoffs: [], problems: ["The saved sign-offs are from a newer version of this page."] })
  })
})
