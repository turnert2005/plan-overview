// Everything the page shows about one plan, worked out from the facts read from Azure DevOps and the
// plan's settings. Pure: no SDK, no DOM, no clock; the caller says when yesterday began.

import { bugChanges, buildRows, configurationRows, outcomeChanges, runsSince, type BugChange, type BuildRow, type ConfigurationRow, type OutcomeChange } from "./changes"
import { criteriaCount, goNoGo, holdingRule, type CriteriaCount, type GoNoGo, type PlanSettings } from "./gonogo"
import { countOutcomes, passPercent, suiteRows, type Bug, type Counts, type LinkedItem, type OtherItem, type PlanInfo, type Point, type Result, type Suite, type SuiteRow } from "./model"
import { blockedList, linkedToFailing, otherRows, rankBugs, retestProblem, retestQueue, type BlockedRow, type BugRow, type OtherRow, type RetestRow } from "./needs"
import { uncountedMentions, waitingForReview, waitingPoints, type Waiting, type WaitingPoint } from "./review"
import { notRunReasons, type ReasonGroup } from "./reasons"
import { planRounds, roundsCompared, type RoundDates, type Rounds } from "./rounds"
import { planDecision, type PlanDecision, type Signoff, type Standing } from "./signoff"
import { forecast, type Forecast, type TrendDay } from "./trend"

export interface PlanFacts {
  plan: PlanInfo
  suites: Suite[]
  points: Point[]
  results: Result[]
  // The Bugs a result of this plan is associated with.
  bugs: Bug[]
  // The Bugs the plan's cases test or relate to that no result of this plan is associated with.
  underTest: Bug[]
  // Each work item the plan's cases link by Tests or Tested By, with those cases, or left out when the
  // page has no such links to give.
  testLinks?: ReadonlyMap<number, readonly number[]>
  // The reason the tags of each Test Case give for its points not run, by case id, or left out when
  // the page has none to give.
  notRunReasons?: ReadonlyMap<number, string>
  // Each Bug's state when yesterday began, or null when Azure DevOps could not say.
  bugStatesBefore: Map<number, string> | null
  // The plan's outcomes by day, or null when Analytics could not be read.
  trend: TrendDay[] | null
  tasks: LinkedItem[]
  // Every sign-off on the record, oldest first, with whether each stands.
  signoffs: (Signoff & Standing)[]
  // Every state of the project's Bug types, or null or left out when the page could not read them all.
  bugStates?: string[] | null
  // The work items a result of this plan names outside the Bug category, which do not hold the go-live.
  others?: OtherItem[]
  // The work items the page asked for and could not read, in id order: cases, work items linked to the
  // plan and the Bugs they name, any of which may hide a Bug from the verdict.
  unread?: number[]
  // The round dates the plan's owner recorded, or null or left out when there are none.
  roundDates?: RoundDates | null
}

export interface Overview {
  facts: PlanFacts
  settings: PlanSettings
  counts: Counts
  passPercent: number
  // The outcomes whose latest result's comment says they wait for review, counted and one by one.
  review: Waiting
  waiting: WaitingPoint[]
  // The outcomes whose latest result's comment says the phrase in a sentence that does not count.
  uncounted: number
  gonogo: GoNoGo
  // How many exit criteria the plan does not meet, of how many.
  criteria: CriteriaCount
  // What the people who signed off decided.
  decision: PlanDecision
  suites: SuiteRow[]
  // Every Bug the plan found: open, ready for retest, then Closed, each by priority, then by the cases
  // it holds. The retest queue, the blocked list and the Bugs changed since yesterday take this order.
  bugs: BugRow[]
  // The Bugs that hold the go-live, in the same order.
  holding: BugRow[]
  // The Bugs the plan tests, ranked the same way. None holds the go-live.
  underTest: BugRow[]
  // The work items a result names outside the Bug category, those with the most cases first. None
  // holds the go-live.
  others: OtherRow[]
  // The Bugs under test that would hold the go-live and that a case with a failed point tests, in the
  // order of the Bugs under test. The verdict leaves them out, so the band warns of them.
  linkedToFailing: Bug[]
  retest: RetestRow[]
  // Why the retest queue stays empty whatever the Bugs do, or null.
  retestProblem: string | null
  blocked: BlockedRow[]
  forecast: Forecast | null
  // When yesterday began, as an ISO 8601 time.
  since: string
  // The results recorded since then, and those of runs that only record again what other runs
  // recorded, which are left out.
  runsSince: number
  rolledUpSince: number
  outcomeChanges: OutcomeChange[]
  // Null when the Bugs' states of yesterday could not be read.
  bugChanges: BugChange[] | null
  builds: BuildRow[]
  configurations: ConfigurationRow[]
  // The plan's rounds, by its run names or its owner's round dates.
  rounds: Rounds
  // The points not run by the reason on their case, "No reason recorded" first.
  reasons: ReasonGroup[]
  // Each case's results, those of roll-up runs among them, oldest first, by case id.
  caseResults: Map<number, Result[]>
}

// The withheld words say why the page gives no verdict, when it cannot read the criteria.
export function overview(facts: PlanFacts, settings: PlanSettings, since: string, withheld: string | null = null): Overview {
  const counts = countOutcomes(facts.points)
  const holding = holdingRule(settings)
  // The Bugs come from every result; the runs, builds, changes and the cases a Bug holds leave out
  // roll-up runs, each weighed within its round.
  const rounds = planRounds(facts.results, facts.points, facts.roundDates ?? null)
  const ran = facts.results.filter(r => !rounds.aside.has(r.runId))
  const others = new Set((facts.others ?? []).map(item => item.id))
  // A Bug's earlier failures that pass now count only once two rounds have results.
  const compared = rounds.current !== null && roundsCompared(rounds)
  const bugs = rankBugs(facts.bugs, facts.points, holding, facts.results, {
    ran, testLinks: facts.testLinks ?? new Map(), others, ...(compared ? { rounds: { of: rounds.of, current: rounds.current! } } : {}),
  }, settings.readyForRetest)
  const found = bugs.map(r => r.bug)
  const underTest = rankBugs(facts.underTest, facts.points, null, [], undefined, settings.readyForRetest)
  const runs = runsSince(ran, since)
  const review = waitingForReview(facts.points, ran)
  const gonogo = goNoGo(settings, counts, facts.bugs, review, withheld)
  return {
    facts,
    settings,
    counts,
    passPercent: passPercent(counts),
    review,
    waiting: waitingPoints(facts.points, ran),
    uncounted: uncountedMentions(facts.points, ran),
    gonogo,
    criteria: criteriaCount(gonogo),
    decision: planDecision(facts.signoffs),
    suites: suiteRows(facts.suites, facts.points, ran),
    bugs,
    holding: bugs.filter(b => b.holds),
    underTest,
    others: otherRows(facts.others ?? [], facts.points, facts.results),
    linkedToFailing: linkedToFailing(underTest.map(r => r.bug), facts.points, facts.testLinks ?? new Map(), holding),
    retest: retestQueue(facts.points, found, settings.readyForRetest, facts.results),
    retestProblem: retestProblem(settings.readyForRetest, facts.bugStates ?? null),
    blocked: blockedList(facts.points, found, ran),
    forecast: facts.trend ? forecast(facts.trend, facts.plan.endDate) : null,
    since,
    runsSince: runs,
    rolledUpSince: runsSince(facts.results, since) - runs,
    outcomeChanges: outcomeChanges(ran, facts.points, since),
    bugChanges: facts.bugStatesBefore ? bugChanges(found, facts.bugStatesBefore) : null,
    builds: buildRows(ran),
    configurations: configurationRows(facts.points),
    rounds,
    reasons: notRunReasons(facts.points, facts.notRunReasons ?? new Map()),
    caseResults: resultsByCase(facts.results),
  }
}

// Each case's results, oldest first, and by id when two share a time.
function resultsByCase(results: readonly Result[]): Map<number, Result[]> {
  const byCase = new Map<number, Result[]>()
  for (const r of results) {
    const own = byCase.get(r.caseId)
    if (own) own.push(r)
    else byCase.set(r.caseId, [r])
  }
  for (const own of byCase.values()) own.sort((a, b) => (a.completed < b.completed ? -1 : a.completed > b.completed ? 1 : a.id - b.id))
  return byCase
}
