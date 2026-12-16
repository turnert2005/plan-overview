// The exit criteria: which Bugs hold the go-live, each criterion met or not, whether the plan meets them
// all, and the reading of the settings a team saves per plan. Whether the release goes ahead is a
// person's decision, which src/signoff.ts reads. Pure: no SDK, no DOM, no clock.

import { passPercent, type Bug, type Counts } from "./model"
import type { Waiting } from "./review"
import { percentWords } from "./words"

// A Bug criterion holds a Bug with no severity only when it says so. The defaults and every Bug
// criterion added from 2.0 say so, while one saved before 2.0 keeps the meaning it was saved with.
export type Criterion =
  | { kind: "openBugs"; maxSeverity: number; noSeverityHolds?: true }
  | { kind: "passRate"; atLeast: number }
  | { kind: "failed"; atMost: number }
  | { kind: "blocked"; atMost: number }
  | { kind: "notRun"; atMost: number }
  // At most so many outcomes wait for review, as src/review.ts counts them.
  | { kind: "waiting"; atMost: number }

export interface PlanSettings {
  version: 1
  criteria: Criterion[]
  // The Bug state that puts a case in the retest queue.
  readyForRetest: string
}

export interface CriterionResult {
  criterion: Criterion
  met: boolean
  // The criterion, as one sentence.
  rule: string
  // What the plan shows against it, as one sentence.
  actual: string
}

export interface GoNoGo {
  // Whether the plan meets its exit criteria: "go" when it meets every one. The page never shows this as
  // Go or No go, since those words are a person's decision.
  verdict: "go" | "noGo"
  criteria: CriterionResult[]
  // Why the plan cannot be Go whatever its criteria say, because no point of it applies; or null.
  untested: string | null
  // Why the page gives no verdict, when it cannot read the criteria. The verdict is then No go and no
  // criterion is judged, so a reader that leaves this out still finds no Go.
  withheld?: string
}

// The rule every plan must meet before its own criteria count as met.
export const UNTESTED_RULE = "A plan meets its exit criteria only when it has a point that applies."

// How many exit criteria a plan does not meet, of how many. The rule that a point applies counts as one
// more when the plan breaks it, since the page then lists it with the others.
export interface CriteriaCount {
  unmet: number
  of: number
}

export function criteriaCount(g: GoNoGo): CriteriaCount {
  const untested = g.untested ? 1 : 0
  return { unmet: g.criteria.filter(c => !c.met).length + untested, of: g.criteria.length + untested }
}

// Why a plan with no point that applies cannot be Go, or null when a point applies.
function untestedWords(counts: Counts): string | null {
  if (counts.total === 0) return "The plan has no test points yet."
  return counts.total === counts.notApplicable ? "Every point of the plan is not applicable." : null
}

// The defaults fail closed: no Bug of severity 1 or 2, or with no severity, that is not Closed, no
// point not run, failed or blocked, and no outcome waiting for review, so neither an untested plan, a
// failing one nor one whose outcomes nobody has reviewed is Go. Bugs in Resolved wait for a retest, and
// a project's own defaults take the state of its Bug types instead, as defaultsFor says.
export const DEFAULT_SETTINGS: PlanSettings = Object.freeze({
  version: 1,
  criteria: Object.freeze([
    Object.freeze({ kind: "openBugs", maxSeverity: 2, noSeverityHolds: true }),
    Object.freeze({ kind: "notRun", atMost: 0 }),
    Object.freeze({ kind: "failed", atMost: 0 }),
    Object.freeze({ kind: "blocked", atMost: 0 }),
    Object.freeze({ kind: "waiting", atMost: 0 }),
  ]) as Criterion[],
  readyForRetest: "Resolved",
}) as PlanSettings

// The defaults for a project whose Bugs wait for a retest in the given state, or in none when it is "".
export function defaultsFor(readyForRetest: string): PlanSettings {
  if (readyForRetest === DEFAULT_SETTINGS.readyForRetest) return DEFAULT_SETTINGS
  return Object.freeze({ ...DEFAULT_SETTINGS, readyForRetest }) as PlanSettings
}

// The number at the start of a Severity value, so "2 - High" is 2.
export function severityOf(value: unknown): number | null {
  if (typeof value !== "string") return null
  const match = /^\s*(\d+)/.exec(value)
  return match ? Number(match[1]) : null
}

export function isClosed(bug: Bug): boolean {
  return bug.stateCategory === "Completed" || bug.stateCategory === "Removed"
}

// Which open Bugs hold the go-live: those of severity 1 to the level, and those with no severity when
// the rule says so; or null when the plan has no Bug criterion.
export type Holding = { maxSeverity: number; noSeverity: boolean } | null

// A Bug holds the go-live when it is not Closed and its severity is at or above the level, or it has
// no severity and the rule holds those, since a Bug nobody rated may be the worst. The page says such a
// Bug does not meet the exit criteria, since a person may still decide Go.
export function holdsGoLive(bug: Bug, holding: Holding): boolean {
  if (holding === null || isClosed(bug)) return false
  return bug.severity === null ? holding.noSeverity : bug.severity <= holding.maxSeverity
}

// The rule of one Bug criterion.
export function holdingOf(criterion: Criterion & { kind: "openBugs" }): NonNullable<Holding> {
  return { maxSeverity: criterion.maxSeverity, noSeverity: criterion.noSeverityHolds === true }
}

// The widest rule of the plan's Bug criteria, so a Bug that fails any of them holds.
export function holdingRule(settings: PlanSettings): Holding {
  const rules = settings.criteria.flatMap(c => (c.kind === "openBugs" ? [holdingOf(c)] : []))
  if (!rules.length) return null
  return { maxSeverity: Math.max(...rules.map(r => r.maxSeverity)), noSeverity: rules.some(r => r.noSeverity) }
}

// The verdict: Go when a point applies and every criterion is met. None when the page gives why it
// withholds one.
export function goNoGo(settings: PlanSettings, counts: Counts, bugs: readonly Bug[], review: Waiting, withheld: string | null = null): GoNoGo {
  const untested = untestedWords(counts)
  if (withheld !== null) return { verdict: "noGo", criteria: [], untested, withheld }
  const criteria = settings.criteria.map(c => evaluate(c, counts, bugs, review))
  return { verdict: !untested && criteria.every(c => c.met) ? "go" : "noGo", criteria, untested }
}

const NO_POINTS: Counts = { passed: 0, failed: 0, blocked: 0, notRun: 0, notApplicable: 0, total: 0 }
const NO_REVIEW: Waiting = { waiting: 0, of: 0, passed: 0, failed: 0, blocked: 0 }

// A criterion as one sentence. A rule's words do not depend on the plan, so they are read from an
// empty one.
export const ruleWords = (criterion: Criterion): string => evaluate(criterion, NO_POINTS, [], NO_REVIEW).rule

function evaluate(criterion: Criterion, counts: Counts, bugs: readonly Bug[], review: Waiting): CriterionResult {
  switch (criterion.kind) {
    case "openBugs": {
      const holding = bugs.filter(b => holdsGoLive(b, holdingOf(criterion))).length
      const levels = criterion.maxSeverity === 1 ? "1" : `1 to ${criterion.maxSeverity}`
      return {
        criterion,
        met: holding === 0,
        rule: `Every Bug of severity ${levels}${criterion.noSeverityHolds ? ", or with no severity," : ""} is Closed.`,
        actual: holding === 0 ? "No Bug fails the exit criteria." : `${holding} ${holding === 1 ? "Bug does" : "Bugs do"} not meet the exit criteria.`,
      }
    }
    case "passRate": {
      const percent = passPercent(counts)
      return {
        criterion,
        met: percent >= criterion.atLeast,
        rule: `At least ${criterion.atLeast}% of the points pass.`,
        actual: `${percentWords(percent, counts.passed)} of the points pass.`,
      }
    }
    case "failed":
      return limit(criterion, counts, counts.failed, "No point fails.",
        n => (n === 1 ? "The one point does not fail." : `None of the ${n} points fails.`),
        n => (n === 1 ? "1 point fails." : `${n} points fail.`))
    case "blocked":
      return limit(criterion, counts, counts.blocked, "No point is blocked.",
        n => (n === 1 ? "The one point is not blocked." : `None of the ${n} points is blocked.`),
        n => (n === 1 ? "1 point is blocked." : `${n} points are blocked.`))
    case "notRun": {
      const some = (n: number) => (n === 1 ? "1 point is not run." : `${n} points are not run.`)
      // With no point that applies nothing has run, so the rule is not met, as the pass rate is not.
      if (counts.total === counts.notApplicable) {
        return { criterion, met: false, rule: limitRule(criterion, "Every point has run.", some), actual: "Nothing has run, since no point applies." }
      }
      return limit(criterion, counts, counts.notRun, "Every point has run.",
        n => (n === 1 ? "The one point has run." : `All ${n} points have run.`), some)
    }
    case "waiting": {
      const some = (n: number) => (n === 1 ? "1 outcome waits for review." : `${n} outcomes wait for review.`)
      const none = review.of === 1 ? "The one outcome does not wait for review."
        : review.of > 0 ? `None of the ${review.of} outcomes waits for review.`
        : counts.total > counts.notApplicable ? "No point has an outcome to review." : "No point applies."
      return {
        criterion,
        met: review.waiting <= criterion.atMost,
        rule: criterion.atMost === 0 ? "No outcome waits for review." : `At most ${some(criterion.atMost)}`,
        actual: review.waiting > 0 ? some(review.waiting) : none,
      }
    }
  }
}

const limitRule = (criterion: { atMost: number }, rule: string, some: (n: number) => string) =>
  criterion.atMost === 0 ? rule : `At most ${some(criterion.atMost)}`

// A criterion that allows at most so many points: the rule and the count read in the same words. A
// count of none says how many points apply, so it never repeats a rule of none.
function limit(
  criterion: Criterion & { atMost: number }, counts: Counts, count: number,
  rule: string, none: (applicable: number) => string, some: (n: number) => string,
): CriterionResult {
  const applicable = counts.total - counts.notApplicable
  return {
    criterion,
    met: count <= criterion.atMost,
    rule: limitRule(criterion, rule, some),
    actual: count > 0 ? some(count) : applicable > 0 ? none(applicable) : "No point applies.",
  }
}

export interface ReadSettings {
  settings: PlanSettings
  // Each thing wrong with the saved document, as one sentence.
  problems: string[]
}

// Reads a saved settings document, which may be old or edited by hand. Each part it cannot use falls
// back to the default, and each problem is named so the page can show it above the go/no-go.
export function readPlanSettings(raw: unknown): ReadSettings {
  if (raw === undefined || raw === null) return { settings: DEFAULT_SETTINGS, problems: [] }
  if (!isRecord(raw)) return { settings: DEFAULT_SETTINGS, problems: ["The saved settings cannot be read, so the defaults apply."] }
  if (typeof raw.version === "number" && raw.version > 1) {
    return { settings: DEFAULT_SETTINGS, problems: ["The saved settings are from a newer version of this page, so the defaults apply."] }
  }

  const problems: string[] = []
  let criteria: Criterion[] = []
  if (Array.isArray(raw.criteria)) {
    raw.criteria.forEach((item, i) => {
      const read = readCriterion(item)
      if (typeof read === "string") problems.push(`Criterion ${i + 1} ${read}, so it is left out.`)
      else criteria.push(read)
    })
  } else if (raw.criteria !== undefined) {
    problems.push("The saved criteria are not a list, so the default criteria apply.")
  }
  if (criteria.length === 0) criteria = DEFAULT_SETTINGS.criteria

  let readyForRetest = DEFAULT_SETTINGS.readyForRetest
  if (typeof raw.readyForRetest === "string" && raw.readyForRetest.trim()) readyForRetest = raw.readyForRetest.trim()
  else if (typeof raw.readyForRetest === "string") problems.push(`The saved ready-for-retest state is empty, so ${readyForRetest} applies.`)
  else if (raw.readyForRetest !== undefined) problems.push(`The saved ready-for-retest state is not a state name, so ${readyForRetest} applies.`)

  const unchanged = criteria === DEFAULT_SETTINGS.criteria && readyForRetest === DEFAULT_SETTINGS.readyForRetest
  return { settings: unchanged ? DEFAULT_SETTINGS : { version: 1, criteria, readyForRetest }, problems }
}

// A criterion, or the reason it cannot be used, finishing the sentence "Criterion 2 ...".
export function readCriterion(item: unknown): Criterion | string {
  if (!isRecord(item)) return "is not a criterion"
  switch (item.kind) {
    case "openBugs":
      return isWhole(item.maxSeverity) && item.maxSeverity >= 1 && item.maxSeverity <= 4
        ? { kind: "openBugs", maxSeverity: item.maxSeverity, ...(item.noSeverityHolds === true ? { noSeverityHolds: true as const } : {}) }
        : "needs a severity level from 1 to 4"
    case "passRate":
      return typeof item.atLeast === "number" && item.atLeast >= 0 && item.atLeast <= 100
        ? { kind: "passRate", atLeast: item.atLeast }
        : "needs a percent from 0 to 100"
    case "failed":
    case "blocked":
    case "notRun":
      return isWhole(item.atMost) && item.atMost >= 0 ? { kind: item.kind, atMost: item.atMost } : "needs a whole number of points, 0 or more"
    case "waiting":
      return isWhole(item.atMost) && item.atMost >= 0 ? { kind: "waiting", atMost: item.atMost } : "needs a whole number of outcomes, 0 or more"
    default:
      return "has a kind this page does not know"
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isWhole(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value)
}
