// The Marketplace listing and the manifest, read from the files the extension ships.
import { describe, expect, it } from "vitest"

// Node reads the files, through a name the type check does not resolve, as the project has no Node
// types.
const { readFileSync } = await import("node:fs" as string)
const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n")
const listing = read("overview.md")
const manifest = JSON.parse(read("vss-extension.json"))

describe("the listing", () => {
  it("says how far the work item scope reaches, and what the extension writes with it", () => {
    expect(manifest.scopes).toContain("vso.work_write")
    expect(listing).toContain("Azure DevOps grants the scope **Work items (read and write)** for every work item you can edit, not only the plan's.")
    expect(listing).toContain("It writes to work items only to add those Discussion entries to the plan's own work item.")
  })

  it("says the extension runs on Azure DevOps Services only, as the manifest targets", () => {
    expect(manifest.targets).toEqual([{ id: "Microsoft.VisualStudio.Services.Cloud" }])
    expect(listing).toContain("It runs on Azure DevOps Services only, not on Azure DevOps Server.")
  })

  // The code writes in three places: the Discussion of the plan's work item, the viewer's choice of view
  // and the page's URL. The statement names each.
  it("links a privacy statement that says what the extension reads, stores and sends", () => {
    const uri = "https://github.com/turnert2005/plan-overview/blob/main/PRIVACY.md"
    expect(manifest.links.privacypolicy).toEqual({ uri })
    expect(listing).toContain(`[privacy statement](${uri})`)
    const privacy = read("PRIVACY.md")
    for (const heading of ["## What it reads", "## What it stores", "## What it sends"]) expect(privacy).toContain(`\n${heading}\n`)
    for (const place of ["Discussion of the plan's work item", "choice of view", "URL"]) expect(privacy).toContain(place)
    // The page reads the work items that the plan's test results link to, of any type, and only the Bugs' earlier states.
    expect(privacy).toContain("It reads the work items the plan names or its test results link to, such as its requirements and Bugs, and the Bugs' states a day earlier.")
    expect(privacy).toContain("It sends no data anywhere else, and it has no telemetry.")
  })

  // A Word report or an Excel workbook leaves Azure DevOps with the names it holds, so the listing and the
  // statement say what it holds and that Azure DevOps permissions stop at the download.
  it("says what an exported file holds and that Azure DevOps permissions no longer guard it", () => {
    const privacy = read("PRIVACY.md")
    expect(privacy).toContain("\n## What you export\n")
    for (const text of [listing, privacy]) {
      expect(text).toContain("holds the names of testers, assignees and those who signed off, and the Word report names you as the one who exported it.")
      expect(text).toContain("Azure DevOps permissions no longer guard it")
      expect(text).toMatch(/keeps no copy/)
    }
  })

  it("says how a team marks a run as a roll-up", () => {
    expect(listing).toContain("To mark a run as a roll-up, give it a name that starts with Roll-up, and the page leaves it out when other runs have each of its points.")
  })

  // Rounds come from run names, or from dates the plan's owner records in the Discussion, so the listing
  // says how to name a run and the statement says what a round dates entry holds.
  it("says how a team puts runs in rounds, and what a round dates entry holds", () => {
    expect(listing).toContain('To put a run in a round, start its name with "Round", the round\'s number and a colon, such as "Round 2: Chrome pass".')
    expect(listing).toContain('A name that starts "UAT round" and a number, such as "UAT round 2", counts as well.')
    expect(listing).toContain("When no run's name carries a round, the plan's owner can set each round's first and last day under **Rounds**.")
    const privacy = read("PRIVACY.md")
    expect(privacy).toContain("A round dates entry holds each round's first and last day and the time zone of the plan's owner.")
    expect(privacy).toContain("It reads how many files are attached to each result of a case when you open that case, and reads none of the files.")
  })

  // 2.4.0 reads three more fields of work items the page already reads: the tags of the Test Cases, and
  // the Priority and Acceptance Criteria of the Bugs. The listing says how a team writes a reason and
  // where the gap comes from, and the statement names the fields.
  it("says how a team tags a reason a point has not run, and where a Bug's gap comes from", () => {
    expect(listing).toContain('To give the points of a case not run their reason, tag its Test Case "Not run:" and the reason, such as "Not run: Waiting on test data".')
    expect(listing).toContain("Only a Scrum project's Bug has Acceptance Criteria by default, so in an Agile, CMMI or Basic project each Bug or Issue shows \"No gap recorded\" until the field is added to its type.")
    expect(listing).toContain("It reads the tags of the plan's Test Cases and the Priority and Acceptance Criteria of its Bugs, which need no new scope.")
    expect(listing).not.toContain("ranked by cases blocked")
    const privacy = read("PRIVACY.md")
    expect(privacy).toContain("It reads the tags of the plan's Test Cases, for the reason a point has not run, and the Priority and Acceptance Criteria of its Bugs.")
  })

  // The built-in Test plans entry draws the Fluent icon TestPlan, so the hub's entry draws another.
  it("gives the hub an icon of its own, apart from the built-in Test plans entry", () => {
    const hub = manifest.contributions.find((c: { type: string }) => c.type === "ms.vss-web.hub")
    expect(hub.targets).toEqual(["ms.vss-test-web.test-hub-group"])
    expect(hub.properties.iconName).not.toBe("TestPlan")
    expect(hub.properties.iconName).toBe("CheckList")
  })
})
