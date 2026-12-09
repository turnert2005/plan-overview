// The project's retest default (src/retestDefault.ts): the entry that sets it, and how the newest such
// entry on the plans of the project is found and decides. Every person and work item here is invented.

import { describe, expect, it } from "vitest"

import { criteriaEntry, retestDefaultEntry } from "../src/audit"
import { DEFAULT_SETTINGS, defaultsFor } from "../src/gonogo"
import { entryBlocks, readRecord } from "../src/record"
import {
  defaultOf, projectDefault, readDefaultEntry, sameLatest, withRetestDefault, type DefaultCandidate, type DefaultSource, type RetestDefault,
} from "../src/retestDefault"

const at = (day: number) => `2026-12-${String(day).padStart(2, "0")}T16:00:00.000Z`

const source = (id: number, html: string, extra: Partial<DefaultSource> = {}): DefaultSource =>
  ({ id, at: at(Math.min(id, 28)), by: "Reviewer A", byId: "account-a", html, ...extra })

const setting = (id: number, state: string, extra: Partial<DefaultSource> = {}) => source(id, retestDefaultEntry(state), extra)

describe("the entry that sets the project's retest default", () => {
  it("reads back the state it names, however the state is spelled", () => {
    for (const state of ["Ready for test", "Fixed & <verified>", "A \"quoted\" state"]) {
      expect(readDefaultEntry(entryBlocks(retestDefaultEntry(state)))).toBe(state)
    }
  })

  it("is not taken for an entry of anything else, and nothing else is taken for it", () => {
    expect(readDefaultEntry(entryBlocks(criteriaEntry(DEFAULT_SETTINGS)))).toBeNull()
    expect(readDefaultEntry(entryBlocks("<p>A comment.</p>"))).toBeNull()
    expect(readRecord([setting(2, "Ready for test")])).toMatchObject({ criteriaId: null, criteriaUnread: false, problems: [] })
  })

  it("is refused when its words differ in any way from the page's, or its state is longer than the form allows", () => {
    const [opening, rule] = entryBlocks(retestDefaultEntry("Ready for test"))
    expect(readDefaultEntry([opening])).toBeNull()
    expect(readDefaultEntry([opening, rule, "Note: one more line."])).toBeNull()
    expect(readDefaultEntry([opening, rule.replace("Until a plan", "Once a plan")])).toBeNull()
    expect(readDefaultEntry([opening.replace("changed", "set"), rule])).toBeNull()
    expect(readDefaultEntry([opening, rule.replace("Ready for test", " ")])).toBeNull()
    expect(readDefaultEntry(entryBlocks(retestDefaultEntry("x".repeat(128))))).toBe("x".repeat(128))
    expect(readDefaultEntry(entryBlocks(retestDefaultEntry("x".repeat(129))))).toBeNull()
  })
})

describe("the default the newest entry sets", () => {
  it("is none, with nothing to say, when no entry sets one", () => {
    expect(defaultOf(null)).toEqual({ standing: null, known: true, latest: null, problems: [] })
  })

  it("stands with its state, where it is, and who made it and when", () => {
    expect(defaultOf({ item: 41, e: setting(3, "Ready for test") })).toEqual({
      standing: { readyForRetest: "Ready for test", item: 41, entry: 3, by: "Reviewer A", at: at(3) },
      known: true, latest: { item: 41, entry: 3 }, problems: [],
    })
  })

  it("stands as first written when its entry was edited or deleted since, and the page says so", () => {
    const changed = (deleted: boolean) => defaultOf({ item: 41, e: setting(3, "Ready for test", { changed: { deleted, by: "Tester B", at: at(5) } }) })
    expect(changed(false)).toMatchObject({
      standing: { readyForRetest: "Ready for test" },
      problems: ["The change to the project's retest default that Reviewer A made in the Discussion of work item 41 was edited later by Tester B, so the page reads it as first written."],
    })
    expect(changed(true).problems).toEqual([
      "The change to the project's retest default that Reviewer A made in the Discussion of work item 41 was deleted from the Discussion later by Tester B, so the page reads it as first written.",
    ])
    const nameless = defaultOf({ item: 41, e: setting(3, "Ready for test", { by: "", changed: { deleted: false, by: "", at: at(5) } }) })
    expect(nameless.problems).toEqual([
      "The change to the project's retest default that someone made in the Discussion of work item 41 was edited later by someone, so the page reads it as first written.",
    ])
  })

  it("is none when its entry cannot be read or Azure DevOps names no account for it, and no earlier one stands in", () => {
    const unread = (by: string) => ({
      standing: null, known: true, latest: { item: 41, entry: 3 },
      problems: [`The latest change to the project's retest default, which ${by} made in the Discussion of work item 41, cannot be read, so no default applies until someone saves the default again.`],
    })
    expect(defaultOf({ item: 41, e: source(3, "<p><b>Test Plan Overview project retest default changed.</b></p><p>Something else.</p>") })).toEqual(unread("Reviewer A"))
    expect(defaultOf({ item: 41, e: setting(3, "Ready for test", { byId: undefined, by: "" }) })).toEqual(unread("someone"))
  })
})

// Finds the default from the plan's own entries and the plans a search found, each read from a map, and
// keeps the work items read, in order.
async function find(plan: DefaultSource[], found: DefaultCandidate[], items: Record<number, DefaultSource[] | "unread">, most?: number) {
  const reads: number[] = []
  const result = await projectDefault({ item: 41, entries: plan }, found, async item => {
    reads.push(item)
    const entries = items[item]
    if (entries === "unread" || !entries) throw new Error("unread")
    return entries
  }, most)
  return { ...result, reads }
}

describe("how the newest entry on the plans of the project is found", () => {
  it("is the plan's own when the search finds no other plan", async () => {
    const r = await find([source(1, "<p>A comment.</p>"), setting(3, "Ready for test")], [], {})
    expect(r).toMatchObject({ standing: { readyForRetest: "Ready for test", item: 41, entry: 3 }, known: true, reads: [] })
  })

  it("is the one made last, on whichever plan it is", async () => {
    const r = await find([setting(3, "Ready for test")], [{ item: 52, changedAt: at(9) }], { 52: [setting(1, "Older"), setting(7, "Verify", { at: at(8) })] })
    expect(r).toMatchObject({ standing: { readyForRetest: "Verify", item: 52, entry: 7, at: at(8) }, latest: { item: 52, entry: 7 } })
    const older = await find([setting(9, "Ready for test")], [{ item: 52, changedAt: at(9) }], { 52: [setting(7, "Verify")] })
    expect(older.standing).toMatchObject({ readyForRetest: "Ready for test", item: 41 })
  })

  it("takes the later comment of one work item even when Azure DevOps gives both the same time", async () => {
    const r = await find([setting(3, "Ready for test", { at: at(5) }), setting(4, "Verify", { at: at(5) })], [], {})
    expect(r.standing).toMatchObject({ readyForRetest: "Verify", entry: 4 })
  })

  it("reads the plans most recently changed first, and stops at one that changed before the newest entry found", async () => {
    const found = [{ item: 60, changedAt: at(2) }, { item: 52, changedAt: at(9) }, { item: 53, changedAt: at(6) }]
    const r = await find([setting(1, "Ready for test")], found, { 52: [setting(5, "Verify")], 53: [setting(4, "Closed")], 60: [setting(2, "Old")] })
    expect(r.reads).toEqual([52, 53])
    expect(r.standing).toMatchObject({ readyForRetest: "Verify", item: 52 })
  })

  it("reads a plan whose time it cannot read, and never reads the plan's own work item twice", async () => {
    const r = await find([setting(5, "Ready for test")], [{ item: 41, changedAt: at(9) }, { item: 52, changedAt: "" }], { 52: [setting(1, "Old")] })
    expect(r.reads).toEqual([52])
    expect(r.standing).toMatchObject({ readyForRetest: "Ready for test", item: 41 })
  })

  it("lets a newer entry that cannot be read stop an older one from standing", async () => {
    const r = await find([setting(3, "Ready for test")], [{ item: 52, changedAt: at(9) }], { 52: [source(8, "<p><b>Test Plan Overview project retest default changed.</b></p>")] })
    expect(r).toMatchObject({ standing: null, known: true, latest: { item: 52, entry: 8 } })
  })

  it("applies no default when a plan that may hold a newer entry cannot be read", async () => {
    const r = await find([setting(3, "Ready for test")], [{ item: 52, changedAt: at(9) }], { 52: "unread" })
    expect(r).toEqual({
      standing: null, known: false, latest: null, reads: [52],
      problems: ["The Discussion of work item 52, which may hold a later change to the project's retest default, could not be read, so no default applies."],
    })
  })

  it("never reads a plan that changed before the newest entry, so one it could not read changes nothing", async () => {
    const r = await find([setting(5, "Ready for test")], [{ item: 52, changedAt: at(4) }], { 52: "unread" })
    expect(r).toMatchObject({ standing: { readyForRetest: "Ready for test" }, known: true, reads: [] })
  })

  it("applies no default when more plans may hold a newer entry than the page reads", async () => {
    const found = [1, 2, 3].map(n => ({ item: 50 + n, changedAt: at(10 + n) }))
    const items = { 51: [setting(1, "Verify", { at: at(11) })], 52: [source(1, "<p>A comment.</p>")], 53: [source(1, "<p>A comment.</p>")] }
    const r = await find([setting(3, "Ready for test")], found, items, 2)
    expect(r).toMatchObject({ standing: null, known: false, reads: [53, 52] })
    expect(r.problems).toEqual(["More than 2 other plans of the project may hold a later change to its retest default, so the page cannot tell which change is the latest, and no default applies."])
    expect((await find([setting(3, "Ready for test")], found, items, 3)).standing).toMatchObject({ readyForRetest: "Verify", item: 51 })
  })
})

describe("whether two reads found the same newest entry", () => {
  it("compares the work item and the comment", () => {
    expect(sameLatest(null, null)).toBe(true)
    expect(sameLatest({ item: 41, entry: 3 }, { item: 41, entry: 3 })).toBe(true)
    expect(sameLatest({ item: 41, entry: 3 }, { item: 52, entry: 3 })).toBe(false)
    expect(sameLatest({ item: 41, entry: 3 }, { item: 41, entry: 4 })).toBe(false)
    expect(sameLatest({ item: 41, entry: 3 }, null)).toBe(false)
  })
})

const STANDING: RetestDefault = { readyForRetest: "Ready for test", item: 41, entry: 3, by: "Reviewer A", at: at(3) }

describe("the settings of a plan with the project's retest default", () => {
  it("take its state only when the plan's record was read and names no criteria", () => {
    const own = defaultsFor("Resolved")
    expect(withRetestDefault(own, true, STANDING)).toEqual({ ...own, readyForRetest: "Ready for test" })
    expect(withRetestDefault(own, false, STANDING)).toBe(own)
    expect(withRetestDefault(own, true, null)).toBe(own)
  })
})
