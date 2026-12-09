// The project's retest default (src/retestDefault.ts): the entry that sets it, the pointer extension
// storage keeps to that entry, and when the default stands. Every person and work item here is invented.

import { describe, expect, it } from "vitest"

import { criteriaEntry, retestDefaultEntry } from "../src/audit"
import { DEFAULT_SETTINGS, defaultsFor } from "../src/gonogo"
import { entryBlocks, readRecord } from "../src/record"
import {
  defaultOnRecord, readDefaultEntry, readStoredDefault, storedDefaultDoc, unappliedNotice, withRetestDefault, type DefaultSource, type RetestDefault, type StoredDefault,
} from "../src/retestDefault"

const source = (id: number, html: string, extra: Partial<DefaultSource> = {}): DefaultSource =>
  ({ id, at: `2026-12-0${Math.min(id, 9)}T16:00:00.000Z`, by: "Reviewer A", byId: "account-a", html, ...extra })

const STORED: StoredDefault = { readyForRetest: "Ready for test", item: 41, entry: 3 }
const ENTRIES = [source(1, "<p>A comment.</p>"), source(3, retestDefaultEntry("Ready for test"))]

describe("the entry that sets the project's retest default", () => {
  it("reads back the state it names, however the state is spelled", () => {
    for (const state of ["Ready for test", "Fixed & <verified>", "A \"quoted\" state"]) {
      expect(readDefaultEntry(entryBlocks(retestDefaultEntry(state)))).toBe(state)
    }
  })

  it("is not taken for an entry of anything else, and nothing else is taken for it", () => {
    expect(readDefaultEntry(entryBlocks(criteriaEntry(DEFAULT_SETTINGS)))).toBeNull()
    expect(readDefaultEntry(entryBlocks("<p>A comment.</p>"))).toBeNull()
    expect(readRecord([{ rev: 2, at: "2026-12-02T16:00:00.000Z", by: "Reviewer A", html: retestDefaultEntry("Ready for test") }])).toMatchObject({
      criteriaRev: null, criteriaUnread: false, problems: [],
    })
  })

  it("is refused when its words differ in any way from the page's", () => {
    const [opening, rule] = entryBlocks(retestDefaultEntry("Ready for test"))
    expect(readDefaultEntry([opening])).toBeNull()
    expect(readDefaultEntry([opening, rule, "Note: one more line."])).toBeNull()
    expect(readDefaultEntry([opening, rule.replace("Until a plan", "Once a plan")])).toBeNull()
    expect(readDefaultEntry([opening.replace("changed", "set"), rule])).toBeNull()
    expect(readDefaultEntry([opening, rule.replace("Ready for test", " ")])).toBeNull()
  })
})

describe("the pointer extension storage keeps", () => {
  it("is written for the project and read back", () => {
    const doc = storedDefaultDoc("project-id", STORED)
    expect(doc).toEqual({ id: "project-id", version: 1, readyForRetest: "Ready for test", item: 41, entry: 3 })
    expect(readStoredDefault({ ...doc, __etag: 4 })).toEqual({ stored: STORED, problem: null })
  })

  it("is nothing, with nothing to say, when storage holds none", () => {
    expect(readStoredDefault(null)).toEqual({ stored: null, problem: null })
    expect(readStoredDefault(undefined)).toEqual({ stored: null, problem: null })
  })

  it("is ignored, and named, when it cannot be read", () => {
    const unread = { stored: null, problem: "The project's retest default in extension storage cannot be read, so it is ignored." }
    const doc = storedDefaultDoc("project-id", STORED)
    expect(readStoredDefault("Ready for test")).toEqual(unread)
    expect(readStoredDefault({ ...doc, readyForRetest: " " })).toEqual(unread)
    expect(readStoredDefault({ ...doc, readyForRetest: "x".repeat(129) })).toEqual(unread)
    expect(readStoredDefault({ ...doc, item: "41" })).toEqual(unread)
    expect(readStoredDefault({ ...doc, entry: 0 })).toEqual(unread)
    expect(readStoredDefault({ ...doc, entry: 2.5 })).toEqual(unread)
    expect(readStoredDefault({ ...doc, version: undefined })).toEqual(unread)
    expect(readStoredDefault({ ...doc, version: 2 })).toEqual({
      stored: null, problem: "The project's retest default in extension storage is from a newer version of this page, so it is ignored.",
    })
  })
})

describe("when the project's retest default stands", () => {
  it("stands on the entry it points to, with who made that entry and when", () => {
    expect(defaultOnRecord(STORED, ENTRIES, true)).toEqual({
      standing: { ...STORED, by: "Reviewer A", at: "2026-12-03T16:00:00.000Z" }, problem: null,
    })
  })

  it("does not stand when the pointer spells the state otherwise than its entry, even in case alone", () => {
    expect(defaultOnRecord({ ...STORED, readyForRetest: "ready for test" }, ENTRIES, true).standing).toBeNull()
  })

  it("does not stand when no entry backs the pointer", () => {
    const unbacked = { standing: null, problem: "The project's retest default in extension storage is not on the record, so it is ignored." }
    expect(defaultOnRecord({ ...STORED, entry: 2 }, ENTRIES, true)).toEqual(unbacked)
    expect(defaultOnRecord({ ...STORED, entry: 1 }, ENTRIES, true)).toEqual(unbacked)
    expect(defaultOnRecord({ ...STORED, readyForRetest: "Closed" }, ENTRIES, true)).toEqual(unbacked)
    expect(defaultOnRecord(STORED, ENTRIES, false)).toEqual(unbacked)
  })

  it("does not stand when its entry was edited or deleted after it was made", () => {
    const changed = (deleted: boolean) => [source(3, retestDefaultEntry("Ready for test"), { changed: { deleted, by: "Tester B", at: "2026-12-05T10:00:00.000Z" } })]
    expect(defaultOnRecord(STORED, changed(false), true)).toEqual({
      standing: null, problem: "The entry in the Discussion of work item 41 that set the project's retest default was edited after it was made, so the default does not apply.",
    })
    expect(defaultOnRecord(STORED, changed(true), true)).toEqual({
      standing: null, problem: "The entry in the Discussion of work item 41 that set the project's retest default was deleted, so the default does not apply.",
    })
  })

  it("does not stand when its entry cannot be read, or Azure DevOps names no account for it", () => {
    const unread = { standing: null, problem: "The entry in the Discussion of work item 41 that set the project's retest default cannot be read, so the default does not apply." }
    expect(defaultOnRecord(STORED, [source(3, "<p><b>Test Plan Overview project retest default changed.</b></p><p>Something else.</p>")], true)).toEqual(unread)
    expect(defaultOnRecord(STORED, [source(3, retestDefaultEntry("Ready for test"), { byId: undefined })], true)).toEqual(unread)
  })

  it("does not stand when the record that holds its entry could not be read", () => {
    expect(defaultOnRecord(STORED, null, true)).toEqual({
      standing: null, problem: "The record of work item 41, which holds the project's retest default, could not be read, so the default does not apply.",
    })
  })
})

const STANDING: RetestDefault = { ...STORED, by: "Reviewer A", at: "2026-12-03T16:00:00.000Z" }

describe("the settings of a plan with the project's retest default", () => {
  it("take its state only when the plan's record was read and names no criteria", () => {
    const own = defaultsFor("Resolved")
    expect(withRetestDefault(own, true, STANDING)).toEqual({ ...own, readyForRetest: "Ready for test" })
    expect(withRetestDefault(own, false, STANDING)).toBe(own)
    expect(withRetestDefault(own, true, null)).toBe(own)
  })
})

describe("a change to the default that storage does not hold", () => {
  const later = source(5, retestDefaultEntry("Verify"))
  const notice = "The Discussion of this plan's work item records a change to the project's retest default that extension storage does not hold, so that change does not apply. Save the default again to apply it."

  it("is named when this plan's record holds a default entry made after the one that stands", () => {
    expect(unappliedNotice([...ENTRIES, later], 41, STANDING)).toBe(notice)
    expect(unappliedNotice([later], 42, STANDING)).toBe(notice)
    expect(unappliedNotice([later], 42, null)).toBe(notice)
  })

  it("is not named for the entry that stands, an earlier one, or one that cannot back a default", () => {
    expect(unappliedNotice(ENTRIES, 41, STANDING)).toBeNull()
    expect(unappliedNotice([source(2, retestDefaultEntry("Verify"))], 42, STANDING)).toBeNull()
    expect(unappliedNotice([{ ...later, changed: { deleted: false, by: "Tester B", at: "2026-12-06T10:00:00.000Z" } }], 42, STANDING)).toBeNull()
    expect(unappliedNotice([{ ...later, byId: undefined }], 42, STANDING)).toBeNull()
    expect(unappliedNotice(null, 42, STANDING)).toBeNull()
  })
})
