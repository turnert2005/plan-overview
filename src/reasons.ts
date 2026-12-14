// Why each point not run has not run, from a tag "Not run: <reason>" on its Test Case, as decisions
// 69 and 80 to 84 rule. Pure: no SDK, no DOM, no clock.

import { pushTo, type Point } from "./model"

// The points not run for one reason, with their cases.
export interface ReasonGroup {
  // The reason, or null when the case has no such tag, which the page shows as "No reason recorded".
  reason: string | null
  points: number
  // The cases with a point not run for this reason, in the plan's order, each once with the
  // configurations of those points.
  cases: { caseId: number; title: string; configurations: string[] }[]
}

const TAG = /^not run:/i

// "a", "a and b" or "a, b and c".
const joined = (items: readonly string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`)

// The reason a Test Case's tags give, or null when none does. Azure DevOps keeps a work item's tags in
// one field, split by semicolons. A tag counts when it starts "Not run:" in any case, and its reason is
// the text after the colon with the spaces around it trimmed, so one with nothing after the colon counts
// as no tag. Two or more reasons are joined in alphabetical order with "and", so each point counts once
// and no reason hides.
export function reasonOfTags(tags: unknown): string | null {
  if (typeof tags !== "string") return null
  const reasons = [...new Set(tags.split(";").map(tag => tag.trim()).filter(tag => TAG.test(tag)).map(tag => tag.slice(tag.indexOf(":") + 1).trim()).filter(Boolean))]
  return reasons.length ? joined(reasons.sort((a, b) => a.localeCompare(b))) : null
}

// The points not run, grouped by the reason on their case: "No reason recorded" first, since a missing
// reason is the gap to close, then the reason with the most points, then the rest in alphabetical
// order. A point with an outcome, or one not applicable, takes no reason, so it is in no group.
export function notRunReasons(points: readonly Point[], reasons: ReadonlyMap<number, string>): ReasonGroup[] {
  const groups = new Map<string | null, Point[]>()
  for (const p of points) if (p.outcome === "notRun") pushTo(groups, reasons.get(p.caseId) ?? null, p)
  const rows = [...groups].map(([reason, mine]): ReasonGroup => {
    const cases = new Map<number, ReasonGroup["cases"][number]>()
    for (const p of mine) {
      const c = cases.get(p.caseId) ?? { caseId: p.caseId, title: p.caseTitle, configurations: [] }
      if (!c.configurations.includes(p.configuration)) c.configurations.push(p.configuration)
      cases.set(p.caseId, c)
    }
    return { reason, points: mine.length, cases: [...cases.values()] }
  })
  return rows.sort((a, b) => (a.reason === null ? -1 : b.reason === null ? 1 : b.points - a.points || a.reason.localeCompare(b.reason)))
}
