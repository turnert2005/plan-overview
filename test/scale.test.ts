// A plan the size of a large release: 400 cases on 3 configurations in 40 suites, run 60 times on 60
// builds, with a roll-up run of the last results. The page must work it out and draw it in well under
// a second, so no rule may walk every result for every point. Every name here is invented.

import { describe, expect, it } from "vitest"

import { DEFAULT_SETTINGS } from "../src/gonogo"
import type { Outcome, Point, Result, Suite } from "../src/model"
import { overview, type PlanFacts } from "../src/overview"
import { pageHtml } from "../src/render"

const CONFIGURATIONS = ["Chrome", "Edge", "Safari"]
const OUTCOMES: Outcome[] = ["passed", "passed", "passed", "failed", "blocked", "notRun"]

function bigPlan(): PlanFacts {
  const suites: Suite[] = [{ id: 1, name: "Release", parentId: null, requirementId: null }]
  for (let s = 2; s <= 40; s++) suites.push({ id: s, name: `Area ${s}`, parentId: 1, requirementId: null })
  const points: Point[] = []
  for (let c = 0; c < 400; c++) {
    for (const [k, configuration] of CONFIGURATIONS.entries()) {
      points.push({ id: c * 3 + k + 1, suiteId: 2 + (c % 39), caseId: 10_000 + c, caseTitle: `Case ${c}`, configuration, tester: { name: `Tester ${c % 7}` }, outcome: OUTCOMES[(c + k) % OUTCOMES.length] })
    }
  }
  const results: Result[] = []
  let id = 1
  for (let run = 1; run <= 60; run++) {
    const day = String(1 + Math.floor(run / 3)).padStart(2, "0")
    for (const p of points) {
      results.push({
        id: id++, runId: run, pointId: p.id, caseId: p.caseId, outcome: OUTCOMES[(p.id + run) % OUTCOMES.length], completed: `2026-11-${day}T1${run % 10}:00:00.000Z`,
        configuration: p.configuration, build: { id: 900 + run, number: `1.0.${run}` }, comment: "", bugIds: [],
      })
    }
  }
  const last = new Map<number, Result>()
  for (const r of results) last.set(r.pointId!, r)
  for (const r of last.values()) results.push({ ...r, id: id++, runId: 61, build: null, completed: "2026-11-30T09:00:00.000Z" })
  return {
    plan: { id: 7, name: "Large release", description: "", startDate: "2026-11-01", endDate: "2026-12-11", iteration: "", owner: null, active: true },
    suites, points, results, bugs: [], underTest: [], bugStatesBefore: new Map(), trend: null, tasks: [], signoffs: [],
  }
}

// Work out and draw a fresh copy of the plan, and say how long that took in milliseconds.
function timedRun(): { took: number; total: number; nullBuild: boolean; htmlLength: number } {
  const facts = bigPlan()
  expect(facts.results.length).toBe(73_200)
  const started = performance.now()
  const o = overview(facts, DEFAULT_SETTINGS, "2026-11-20T00:00:00.000Z")
  const html = pageHtml(o, {
    layout: "page", tab: "summary", plans: [], notes: [], workItemUrl: n => `https://example.test/items/${n}`, viewer: "", today: "2026-11-30", locale: "en-US", timeZone: "UTC",
  })
  const took = performance.now() - started
  return { took, total: o.counts.total, nullBuild: o.builds.some(b => b.build === null), htmlLength: html.length }
}

describe("a large plan", () => {
  // The fastest of three runs is held to the limit, so a machine busy with other work does not fail
  // the test, while code that walks every result for every point still fails all three.
  it("is worked out and drawn in under a second", () => {
    const runs = [timedRun(), timedRun(), timedRun()]
    for (const r of runs) {
      expect(r.total).toBe(1_200)
      expect(r.nullBuild).toBe(false)
      expect(r.htmlLength).toBeGreaterThan(0)
    }
    expect(Math.min(...runs.map(r => r.took))).toBeLessThan(1_000)
  })
})
