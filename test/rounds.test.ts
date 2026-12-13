// The rounds of a plan (src/rounds.ts): which round each run belongs to, by its name or by the round
// dates the plan's owner recorded, each round's counts, and each case's outcome in each round and its
// movement. Every case, run and date here is invented.

import { describe, expect, it } from "vitest"

import type { Point, Result } from "../src/model"
import { planRounds, roundOfName, runsByRound, type RoundDates } from "../src/rounds"

const point = (id: number, caseId: number, configuration = "Chrome"): Point => ({
  id, suiteId: 1, caseId, caseTitle: `Case ${caseId}`, configuration, tester: { name: "Tester A" }, outcome: "notRun",
})

let nextId = 1000
const res = (runId: number, runName: string, pointId: number, caseId: number, outcome: Result["outcome"], completed: string, configuration = "Chrome"): Result => ({
  id: nextId++, runId, runName, pointId, caseId, outcome, completed, configuration, build: null, comment: "", bugIds: [],
})

describe("the round a run's name carries", () => {
  it("reads the number between Round and a colon at the start of the name, in any case", () => {
    expect(roundOfName("Round 2: Chrome pass")).toBe(2)
    expect(roundOfName("round 12: retest of three cases")).toBe(12)
    expect(roundOfName("  ROUND 1 : Edge")).toBe(1)
    expect(roundOfName("Round 3:")).toBe(3)
  })

  it("reads the number after UAT round at the start of the name, in any case", () => {
    expect(roundOfName("UAT round 2")).toBe(2)
    expect(roundOfName("  uat ROUND 10 retest")).toBe(10)
    expect(roundOfName("UAT round 3: Chrome")).toBe(3)
    expect(roundOfName("UAT round4")).toBe(4)
  })

  it("reads no round from any other name", () => {
    for (const name of [
      "UAT round 0", "UAT rounds 2", "Pre-UAT round 2", "UAT round 2b", "Round 2", "UAT round", "",
      "Round 0: Chrome", "Rounds 2: Chrome", "Round 2b: Chrome", "Round two: Chrome", "Round 2 Chrome", "Pre-round 2: Chrome", "Chrome, Round 2: retest",
    ]) expect(roundOfName(name)).toBeNull()
  })
})

describe("rounds by run name", () => {
  const points = [
    point(1, 101), point(2, 101, "Edge"), point(3, 102), point(4, 103), point(5, 104),
    point(6, 105), point(7, 106), point(8, 107), point(9, 108), point(10, 109),
  ]
  const R1 = "UAT round 1, Chrome"
  const R1E = "UAT Round 1 Edge"
  const R2 = "UAT round 2"
  const R2B = "uat round 2 retest"
  const results = [
    res(1, R1, 1, 101, "failed", "2026-12-01T10:00:00.000Z"),
    res(2, R1E, 2, 101, "passed", "2026-12-02T10:00:00.000Z", "Edge"),
    res(1, R1, 3, 102, "failed", "2026-12-01T10:00:00.000Z"),
    res(1, R1, 4, 103, "passed", "2026-12-01T10:00:00.000Z"),
    res(1, R1, 5, 104, "passed", "2026-12-01T10:00:00.000Z"),
    res(1, R1, 6, 105, "notRun", "2026-12-01T10:00:00.000Z"),
    res(1, R1, 7, 106, "failed", "2026-12-01T10:00:00.000Z"),
    res(1, R1, 8, 107, "blocked", "2026-12-01T10:00:00.000Z"),
    res(1, R1, 9, 108, "passed", "2026-12-01T10:00:00.000Z"),
    res(3, R2, 1, 101, "passed", "2026-12-08T10:00:00.000Z"),
    res(3, R2, 2, 101, "passed", "2026-12-08T10:00:00.000Z", "Edge"),
    res(3, R2, 3, 102, "failed", "2026-12-08T10:00:00.000Z"),
    res(3, R2, 4, 103, "passed", "2026-12-08T10:00:00.000Z"),
    res(4, R2B, 4, 103, "failed", "2026-12-09T10:00:00.000Z"),
    res(3, R2, 5, 104, "blocked", "2026-12-08T10:00:00.000Z"),
    res(3, R2, 6, 105, "passed", "2026-12-08T10:00:00.000Z"),
    res(3, R2, 8, 107, "blocked", "2026-12-08T10:00:00.000Z"),
    res(3, R2, 9, 108, "passed", "2026-12-08T10:00:00.000Z"),
    // A run with no round in its name, of one point.
    res(5, "Sign-off check", 3, 102, "failed", "2026-12-10T10:00:00.000Z"),
    // A run named as a roll-up that repeats two points.
    { ...res(6, "Roll-up for sign-off", 1, 101, "passed", "2026-12-10T12:00:00.000Z"), namedRollUp: true as const },
    { ...res(6, "Roll-up for sign-off", 3, 102, "failed", "2026-12-10T12:00:00.000Z"), namedRollUp: true as const },
  ]
  const rounds = planRounds(results, points, null)

  it("puts each run whose name carries a round in that round, and sets roll-ups and other runs apart", () => {
    expect(rounds.by).toBe("names")
    expect([...rounds.of].sort((a, b) => a[0] - b[0])).toEqual([[1, 1], [2, 1], [3, 2], [4, 2]])
    expect([...rounds.aside]).toEqual([6])
    expect(rounds.rollUps).toBe(1)
    expect(rounds.outside).toBe(1)
  })

  it("reads the same rounds from names that start Round, a number and a colon, and sets the round dates aside", () => {
    const renamed = results.map(r => ({ ...r, runName: (r.runName ?? "").replace(/^uat round (\d+)[ ,]*/i, "Round $1: ") }))
    expect(renamed.map(r => r.runName)).toContain("Round 1: Chrome")
    const dates: RoundDates = { timeZone: "UTC", windows: [{ round: 1, first: "2026-12-01", last: "2026-12-10" }] }
    const byName = planRounds(renamed, points, dates)
    expect(byName.by).toBe("names")
    expect(byName.datesAside).toBe(true)
    expect([...byName.of].sort((a, b) => a[0] - b[0])).toEqual([[1, 1], [2, 1], [3, 2], [4, 2]])
    expect(byName.outside).toBe(1)
  })

  it("gives each round its first and last result and its cases run, passed, failed and blocked", () => {
    expect(rounds.rows).toEqual([
      { round: 1, first: "2026-12-01T10:00:00.000Z", last: "2026-12-02T10:00:00.000Z", runs: 2, cases: 7, passed: 3, failed: 3, blocked: 1 },
      { round: 2, first: "2026-12-08T10:00:00.000Z", last: "2026-12-09T10:00:00.000Z", runs: 2, cases: 7, passed: 3, failed: 2, blocked: 2 },
    ])
    expect(rounds.current).toBe(2)
  })

  it("takes a case's outcome in a round as the worst of each point's latest passed, failed or blocked result in it", () => {
    const of = (caseId: number) => Object.fromEntries(rounds.cases.find(c => c.caseId === caseId)!.outcomes)
    expect(of(101)).toEqual({ 1: "failed", 2: "passed" })
    expect(of(103)).toEqual({ 1: "passed", 2: "failed" })
    expect(of(105)).toEqual({ 2: "passed" })
  })

  it("gives each case that ran its movement, the cases that need attention first", () => {
    expect(rounds.cases.map(c => [c.caseId, c.movement])).toEqual([
      [103, "newlyFailing"],
      [102, "stillFailing"],
      [104, "newlyBlocked"],
      [107, "stillBlocked"],
      [105, "firstRun"],
      [106, "notRerun"],
      [101, "fixed"],
      [108, "stillPassing"],
    ])
    expect(rounds.cases[0].title).toBe("Case 103")
    expect(rounds.neverRun).toBe(1)
  })

  it("compares the current round with the latest earlier round in which the case ran", () => {
    const three = [
      res(11, "UAT round 1", 1, 101, "failed", "2026-12-01T10:00:00.000Z"),
      res(12, "UAT round 2", 3, 102, "passed", "2026-12-08T10:00:00.000Z"),
      res(13, "UAT round 3", 1, 101, "failed", "2026-12-14T10:00:00.000Z"),
    ]
    const later = planRounds(three, points, null)
    expect(later.current).toBe(3)
    expect(later.cases.map(c => [c.caseId, c.movement])).toEqual([[101, "stillFailing"], [102, "notRerun"]])
  })

  it("sorts the cases of one movement by their outcome, worst first, then by id", () => {
    const first = [
      res(21, "UAT round 1", 4, 103, "passed", "2026-12-01T10:00:00.000Z"),
      res(21, "UAT round 1", 3, 102, "blocked", "2026-12-01T10:00:00.000Z"),
      res(21, "UAT round 1", 5, 104, "failed", "2026-12-01T10:00:00.000Z"),
      res(21, "UAT round 1", 6, 105, "failed", "2026-12-01T10:00:00.000Z"),
    ]
    expect(planRounds(first, points, null).cases.map(c => c.caseId)).toEqual([104, 105, 102, 103])
  })

  it("keeps a full rerun with the outcomes of the round before as its own round, and sets aside a copy within one round", () => {
    const two = [point(1, 101), point(3, 102)]
    const runOf = (runId: number, name: string, day: string) => [
      res(runId, name, 1, 101, "passed", `${day}T10:00:00.000Z`),
      res(runId, name, 3, 102, "failed", `${day}T10:00:00.000Z`),
    ]
    const kept = planRounds([...runOf(31, "UAT round 1", "2026-12-01"), ...runOf(32, "UAT round 2", "2026-12-08")], two, null)
    expect([...kept.aside]).toEqual([])
    expect(kept.rows.map(r => r.round)).toEqual([1, 2])
    const copied = planRounds([...runOf(31, "UAT round 1", "2026-12-01"), ...runOf(32, "UAT round 2", "2026-12-08"), ...runOf(33, "UAT round 2 copy", "2026-12-09")], two, null)
    expect([...copied.aside]).toEqual([33])
    expect([...copied.of.keys()].sort()).toEqual([31, 32])
  })
})

describe("rounds by the owner's round dates", () => {
  const points = [point(1, 101), point(3, 102)]
  const dates: RoundDates = {
    timeZone: "America/Chicago",
    windows: [{ round: 1, first: "2026-12-01", last: "2026-12-05" }, { round: 2, first: "2026-12-07", last: "2026-12-11" }, { round: 3, first: "2026-12-14", last: "2026-12-18" }],
  }
  const results = [
    // 9 PM on Saturday 12/5 in Chicago, still round 1.
    res(41, "Chrome pass", 1, 101, "failed", "2026-12-06T03:00:00.000Z"),
    // 11 PM on Sunday 12/6 in Chicago, between rounds.
    res(42, "Weekend check", 3, 102, "passed", "2026-12-07T05:00:00.000Z"),
    // 1 AM on Monday 12/7 in Chicago, round 2, though its later result falls after the round.
    res(43, "Second pass", 1, 101, "passed", "2026-12-07T07:00:00.000Z"),
    res(43, "Second pass", 3, 102, "passed", "2026-12-13T07:00:00.000Z"),
  ]
  const rounds = planRounds(results, points, dates)

  it("puts each run in the round whose days in the owner's time zone hold its earliest result", () => {
    expect(rounds.by).toBe("dates")
    expect(rounds.timeZone).toBe("America/Chicago")
    expect([...rounds.of].sort((a, b) => a[0] - b[0])).toEqual([[41, 1], [43, 2]])
    expect(rounds.outside).toBe(1)
  })

  it("gives each recorded round a row with its first and last moment, run or not, and the highest round with a result is current", () => {
    expect(rounds.rows.map(r => [r.round, r.first, r.last, r.runs, r.cases])).toEqual([
      [1, "2026-12-01T06:00:00.000Z", "2026-12-06T05:59:59.999Z", 1, 1],
      [2, "2026-12-07T06:00:00.000Z", "2026-12-12T05:59:59.999Z", 1, 2],
      [3, "2026-12-14T06:00:00.000Z", "2026-12-19T05:59:59.999Z", 0, 0],
    ])
    expect(rounds.current).toBe(2)
    expect(rounds.cases.map(c => [c.caseId, c.movement])).toEqual([[102, "firstRun"], [101, "fixed"]])
  })

  it("sets the round dates aside when a run's name carries a round", () => {
    const named = planRounds([...results, res(44, "UAT round 1", 1, 101, "failed", "2026-12-02T10:00:00.000Z")], points, dates)
    expect(named.by).toBe("names")
    expect(named.datesAside).toBe(true)
    expect(named.timeZone).toBeNull()
    expect([...named.of]).toEqual([[44, 1]])
    expect(named.outside).toBe(3)
  })
})

describe("a plan with no rounds", () => {
  it("has no round, no current round and no case movement, and counts no run outside a round", () => {
    const rounds = planRounds([res(51, "Chrome pass", 1, 101, "failed", "2026-12-01T10:00:00.000Z")], [point(1, 101)], null)
    expect(rounds).toMatchObject({ by: "none", datesAside: false, rows: [], current: null, cases: [], outside: 0, rollUps: 0 })
    expect(rounds.of.size).toBe(0)
  })

  it("sets aside a roll-up as the page always has", () => {
    const points = [point(1, 101), point(3, 102)]
    const full = (runId: number, day: string) => [res(runId, `Pass ${runId}`, 1, 101, "passed", `${day}T10:00:00.000Z`), res(runId, `Pass ${runId}`, 3, 102, "failed", `${day}T10:00:00.000Z`)]
    expect([...planRounds([...full(61, "2026-12-01"), ...full(62, "2026-12-02")], points, null).aside]).toEqual([62])
  })
})

describe("a case's runs in each round", () => {
  const rounds = { of: new Map([[1, 1], [2, 2]]), aside: new Set([9]) }

  it("counts the runs that passed in each round, in round order, then those in no round", () => {
    const results = [
      res(2, "UAT round 2", 1, 101, "passed", "2026-12-08T10:00:00.000Z"),
      res(1, "UAT round 1", 1, 101, "failed", "2026-12-01T10:00:00.000Z"),
      res(1, "UAT round 1", 2, 101, "passed", "2026-12-01T11:00:00.000Z"),
      res(5, "Chrome pass", 1, 101, "blocked", "2026-12-03T10:00:00.000Z"),
    ]
    expect(runsByRound(results, rounds)).toEqual([{ round: 1, passed: 1, of: 2 }, { round: 2, passed: 1, of: 1 }, { round: null, passed: 0, of: 1 }])
  })

  it("leaves out roll-up runs, and a round in which the case has no run that passed, failed or was blocked", () => {
    const results = [res(9, "Sign-off copy", 1, 101, "passed", "2026-12-09T10:00:00.000Z"), res(2, "UAT round 2", 1, 101, "notRun", "2026-12-08T10:00:00.000Z")]
    expect(runsByRound(results, rounds)).toEqual([])
  })
})
