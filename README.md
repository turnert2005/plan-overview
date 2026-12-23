# Test Plan Overview

An Azure DevOps extension that adds a **Test Plan Overview** page to the Test Plans group.
It shows one test plan at a time: whether it meets its exit criteria, and what it still needs before it does.

## Status

Public on the Visual Studio Marketplace since 2026-12-04, after a live check in a sandbox organization.
The version history at the end names each release.
Install it from the Marketplace listing "Test Plan Overview" by Scott Turner.
See `docs/plans/plan-overview-v1.md` for the plan, its decisions and its tasks.

## How it works

| Part | File | What it does |
|---|---|---|
| Facts and counts | `src/model.ts` | Sorts outcomes, counts each suite's points and counts each case's runs. |
| Go/no-go | `src/gonogo.ts` | Finds the Bugs that do not meet the exit criteria, checks each exit criterion, counts those not met and reads a team's saved settings. |
| What is needed | `src/needs.ts` | Ranks the Bugs by state, priority and cases held, counts the Bugs found by state and severity, lists the retest queue and the blocked cases, reads a Bug's cases and what a blocked case waits on from each point's latest result, and gathers each Bug's gap. |
| Review | `src/review.ts` | Finds and counts the outcomes whose latest result's comment says they wait for review, by outcome. |
| Reasons | `src/reasons.ts` | Groups the points not run by the reason a tag on each Test Case gives. |
| Trend | `src/trend.ts` | Reads the Analytics trend and forecasts the points that pass by the end date. |
| Rounds | `src/rounds.ts` | Puts runs in rounds by name or by the owner's round dates, compares each case round to round and counts each case's runs by round. |
| Changes | `src/changes.ts` | Finds what changed since yesterday and counts each point's latest outcome by build and by configuration. |
| Sign-off | `src/signoff.ts` | Makes sign-offs, each with its Go or No go, the exit criteria not met and the outcomes waiting for review when it was made, and works out what the people who signed off decided. |
| Entries | `src/audit.ts` | Writes the entries the page adds to the Discussion of the plan's work item. |
| Record | `src/record.ts` | Reads the criteria, sign-offs and round dates back from those entries, and names any stored document they do not back. |
| Retest default | `src/retestDefault.ts` | Finds the latest entry that set the project's retest default, and applies it to a plan with no exit criteria of its own. |
| Overview | `src/overview.ts` | Gathers every section from the plan's facts. |
| Drawing | `src/render.ts` | Draws the one-page view, the tab view and the print sheet. |
| Charts | `src/chart.ts` | Draws the outcome bar and the trend, with each line named at its end. |
| Chart width | `src/fit.ts` | Draws the trend again at its box's width whenever that width changes. |
| Description | `src/html.ts` | Makes a plan's description safe to show as HTML. |
| Words | `src/words.ts` | Words for days and times in the viewer's time zone with its name, counts and outcomes, and escaping. |
| Criteria editor | `src/editor.ts` | Draws the exit criteria form, the round dates form and the project's retest default form, and checks each before a save. |
| Adapter | `src/adapt.ts` | Turns Azure DevOps answers into the plan's facts. |
| Reads | `src/reads.ts` | Reads every list page by page, a few reads at once, as slowly as Azure DevOps asks, while it keeps answering. |
| Errors | `src/errors.ts` | Tells a document not saved yet from a lost save race and reads a message fit to show. |
| Plan reads | `src/loading.ts` | Lets the read started last win, keeps the page when a read fails and offers Try again when the first read fails. |
| Zip | `src/zip.ts` | Writes the zip archive that a Word report and an Excel workbook share, with every entry stored as is. |
| Office XML | `src/ooxml.ts` | Holds the XML pieces that every Word and Excel file shares. |
| Workbook | `src/xlsx.ts` | Writes an Excel workbook of sheets of rows, with no formula. |
| Sheets | `src/sheets.ts` | Builds the workbook's sheets, one for each table the page shows. |
| Word document | `src/docx.ts` | Writes a Word document of headings, paragraphs, verbatim text and tables sized to fit the page. |
| Report | `src/report.ts` | Builds the Word report's cover and sections from the overview. |
| Export | `src/exportFiles.ts` | Names each file and writes its bytes for the button that asks. |
| Page | `src/hub.ts` | Reads the plan and its record, draws it, records criteria changes and sign-offs on the plan's work item, and downloads the exports. |
| Preview | `src/preview.ts` | Draws the page with an invented plan, for a check on screen. |

A team's exit criteria and sign-offs live on the record of the plan's work item, as entries in its Discussion, so Azure DevOps keeps who made each and when.
The page reads them back from those entries and writes nothing to the extension's data storage for a plan.
Versions before 2.0 kept them in that storage, and the page ignores a stored document that no entry backs and says so.
A project can set one retest state for each plan with no exit criteria of its own, and a plan with criteria of its own keeps its own state.
Each save of that default adds an entry to the Discussion of the plan's work item where it was made, and the latest such entry on any plan of the project decides.
The page finds it by searching the project's plans, and writes nothing to the extension's data storage for it.
A viewer who cannot read the plan that holds the latest entry gets the latest entry on the plans they can read.
An entry edited so that it drops the words "project retest default", or deleted, gives way on other plans to the latest entry the search still finds, while its own plan reads it as first written.
With nothing saved, the plan needs every Bug it found of severity 1 or 2, or with no severity, to be Closed, every point to have run with none failed or blocked, and no outcome waiting for review.
A plan whose criteria were saved before 2.0 keeps them as saved.
A Resolved Bug does not meet the exit criteria until it is Closed.
The plan found a Bug when one of its test results is associated with it, or when its parent is a work item linked to the plan.
A Bug that its cases only test or relate to is listed under test, apart.
When a case that fails tests such a Bug and the Bug would not meet the exit criteria, the band warns of it.
A work item of another type that a test result names, such as a custom defect type, is listed apart too and does not count toward the exit criteria.
The band names each work item the plan names that the page could not read, since it may hide a Bug.

An outcome waits for review when the comment of its point's latest result says so in one of three sentence forms.
Its first sentence names the outcome and its judge, as in "Passed, the verdict of the nightly check, pending my review."
Any sentence says "This outcome is the verdict of the nightly check, pending my review.", with any judge.
Or its first or second sentence opens with "Pending my review".
The phrase in any other sentence marks nothing, so a comment that denies or clears review never counts.
The band, the sign-off form and the printed sheet say how many outcomes have the phrase in a form that does not count, so a person reads those comments.

A run whose name starts with its round, such as "Round 2:" or "UAT round 2", is in that round.
When no run's name carries a round, the plan's owner can record each round's first and last day as an entry in the Discussion of the plan's work item, and a run is in the round whose days hold its earliest result.
The page reads only the latest such entry the owner's account made.

The Rounds section compares each case's last outcome in each round, and a case's row under Outcomes opens to list each of its results.
A Bug counts a failed or blocked case only when the case's latest result links that Bug, or links no Bug at all and the case tests the Bug.
A blocked case waits on the Bugs its latest result links, or, when it links none, on the first sentence of that result's comment.

Each list that is not in date or round order puts what needs action first, and the Orders section of the plan gives each list's order.
Bugs go open first, then ready for retest, then Closed, and within each by the number in their Priority field, 1 first and none last, then by the cases each holds.
A point not run takes its reason from a tag on its Test Case in the form "Not run: <reason>", and a case with no such tag shows "No reason recorded".

A Bug's row opens to show its gap: "Fixed when" from its Acceptance Criteria made safe, "Tests" from the cases its counts hold, and the comment of the newest failed result that links it.
Only a Scrum project's Bug has Acceptance Criteria by default, so a Bug of the other processes shows "No gap recorded" until the field is added to its type.
Tags, Priority and Acceptance Criteria are fields of work items the page already reads, so they need no new scope.

**Word report** and **Excel workbook**, beside Refresh, download the plan as the page last read it.
The page writes both files itself with no library, and the report uses neutral grays so a team can rebuild it in its own brand.
Text from Azure DevOps goes into both exactly as given, so a tool that rebuilds the report from the workbook can check its text against it.
The workbook's Summary sheet carries a layout number that changes whenever a sheet name or a column heading does.

## Local build

```bash
npm install
npm test           # the model, the go/no-go, every section, the drawing, the exports and the adapter
npm run typecheck
npm run preview    # screenshots of static/preview.html in light and dark, to out/preview/
npm run package    # tests, build, then a .vsix in out/
npm run plan-check -- https://dev.azure.com/<organization> <project> <plan id>
```

`npm run plan-check` reads one or more plans by REST, with GET requests only, and prints what the page counts for each: the Bugs found and under test, the work items outside the Bug category, those it could not read, the Bugs under test that a failing case tests, whether the plan meets its exit criteria, the runs it sets aside as roll-ups and the Builds table.
It prints ids and counts, never titles or names.
It reads a bearer token from `ADO_TOKEN`, or a personal access token from `ADO_PAT`, with read access to test plans and work items.

`npm run preview` uses the installed Google Chrome through Playwright, headless.

`npm run publish:dev` publishes a private copy, with any extra tfx arguments after `--`, such as `--share-with <organization>`.
The private copy has its own id, `plan-overview-dev`, and name, Test Plan Overview Dev, so it never reaches an organization that installed the public listing.
`--dev-version <x.y.z>` gives the private copy its own version, so it can be published again to recheck a fix while the listing keeps the version in `vss-extension.json`.
It goes public only with `--public`.
It takes a Microsoft Entra token from Azure CLI, and that token lasts about an hour.
The token must belong to a member of the publisher, such as a service principal with the Contributor role, signed in to its own Azure CLI profile with `az login --service-principal`.
`PLANOVERVIEW_AZURE_CONFIG_DIR` in `.env` names that profile, as `.env.example` shows.
With `--pat` it reads a personal access token from `.env` in its place.
`--check` reads the Marketplace entry of the copy it names with the token in place of a publish, so it proves a token and changes nothing.

GitHub runs the type check, the tests, the build and the package on each push to `main` and each pull request, as `.github/workflows/ci.yml` says.
It never publishes.

## Provenance

An independent implementation by Scott Turner, MIT license.

## Upgrading from 1.x

Version 2.1.0 can change a plan's verdict in five cases.

- A plan with no exit criteria of its own uses the stricter defaults, so an open Bug with no severity, a failed or blocked point, or an outcome waiting for review now keeps it from Go.
- Exit criteria held in the extension's data storage with no entry in the Discussion of the plan's work item are ignored, and the page says so.
- When the page cannot read that Discussion, or the latest exit criteria entry in it, it shows no verdict in place of a wrong one.
- A run whose name starts with Roll-up is left out whenever other runs have a result for each of its points, even when the outcomes differ.
- A Bug from another project counts as Closed or open by the state categories of its own project.

A plan whose criteria were saved before 2.0 keeps them as saved, so only the last four cases apply to it.
Sign-offs held in the extension's data storage with no entry in the Discussion are ignored as well, and the page counts them.

## Version History

| Version | Date | Description |
|---------|------|-------------|
| 2.5.0 | 2026-12-23 | Leaves Go or No go to the people who sign off and totals the Bugs: the page says whether the plan meets its exit criteria, each sign-off records its signer's decision, a No go that stands holds the page at No go, a Bug is said not to meet the exit criteria rather than to hold the go-live, a sign-off made before 2.5.0 gives no decision until its signer signs off again, and the Bugs section opens with how many Bugs the plan found, open and Closed, and a count of them by state and severity. |
| 2.4.1 | 2026-12-16 | Retakes the listing's screenshots so they show the 2.4.0 orders, the reasons not run and the gap, with no change to the page. |
| 2.4.0 | 2026-12-15 | Puts what needs action first in each list that is not in date or round order, ranks the Bugs by state and then priority, groups the points not run by the reason tagged on their Test Case, and opens a Bug's row to show its gap: when it counts as fixed, the cases it holds or now passes, and what it does today. |
| 2.3.0 | 2026-12-14 | Adds a Word report and an Excel workbook of the plan beside Refresh, puts runs in rounds by name or by the owner's round dates and compares each case round to round, opens a case's row to list each of its results, counts a Bug's cases by each point's latest result, says what a blocked point waits on from its latest result, and reads a date stored at midnight UTC as the day it names. |
| 2.1.0 | 2026-12-10 | Reads exit criteria and sign-offs only from the Discussion of the plan's work item, holds the go-live to stricter default criteria, checks each sign-off before it is recorded and lets a later entry replace or withdraw it, adds a project's retest default, and shows each day in the viewer's time zone, so some plans change verdict, as Upgrading from 1.x says. |
| 1.5.0 | 2026-12-06 | Shows a plan set Inactive as Closed in place of the verdict, retests a Bug and has a blocked case wait on it only on the configurations where a test found it, names those configurations in the Bugs view, and says how many outcomes are provisional until someone reviews them, listing their cases or, past ten, filtering to them. |
| 1.4.0 | 2026-12-06 | Counts as found a Bug whose parent is a work item linked to the plan and names that work item, counts each point's latest result in each build, and hides Builds and configurations when a plan has one build and one configuration. |
| 1.3.0 | 2026-12-06 | Says above Sign off how many outcomes wait for review, and saves that count with each new sign-off, in its Discussion entry and in the sign-offs table. |
| 1.2.0 | 2026-12-05 | Says under the pass bar and on the sign-off sheet how many outcomes wait for review, by outcome, when a result's comment marks its outcome as pending review. |
| 1.1.1 | 2026-12-05 | Keeps what the viewer typed to find a plan across a new drawing, never repeats a criterion's rule as its result, keeps room for a Bug's title on a narrow page, and tests Try again. |
| 1.1.0 | 2026-12-05 | Leads the Summary with a verdict band and what is needed, links each unmet criterion to its cause, shows the description as safe HTML, finds and sorts the cases, links to Azure DevOps, names every time zone, keeps the page while it reads again, reads a large plan to the end, and passes keyboard, screen reader and narrow width checks. |
| 1.0.1 | 2026-12-05 | Holds the go-live only on Bugs that the plan's tests found, lists apart the Bugs its cases test or relate to, and does not count a sign-off roll-up run again in the Builds table, each case's runs or since yesterday. |
| 1.0.0 | 2026-12-04 | First public release: the go/no-go, what is needed and every section of one test plan, with exit criteria and sign-off. |
| 0.1.3 | 2026-12-04 | Records each sign-off and criteria change on the plan's work item, adds "no point not run" to the default criteria, and installs only in Azure DevOps Services. |
| 0.1.2 | 2026-12-04 | Shows each sign-off straight after a save, instead of saying it cannot be read. |
| 0.1.1 | 2026-12-04 | Reads storage errors correctly. |
| 0.1.0 | 2026-12-04 | Every section in both views, the hub glue and the listing, with tests. |
