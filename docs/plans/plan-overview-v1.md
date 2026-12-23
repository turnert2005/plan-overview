---
status: active
type: plan
scope: L
created: 2026-12-03
lastUpdated: 2026-12-23
owner: Scott Turner
---

# Plan: Test Plan Overview v1

## Summary

I asked on 2026-12-03 for a page in Azure DevOps that shows the reality of one test plan and what it still needs. The built-in Progress report shows a pass rate, but not whether the plan can go live, which Bugs hold it, or who owes the next step. Test Plan Overview is a public extension that adds a hub to the Test Plans group for any plan in any organization.

The page reads Azure DevOps live with the viewer's own access, through the REST clients of the extension SDK and through Analytics. It needs no outside service. A team's exit criteria and sign-offs are entries in the Discussion of the plan's work item, which keeps who made each and when.

## Decisions

| # | Decision | Ruling |
| --- | --- | --- |
| 1 | Name and place | My ruling, 2026-12-04: a hub named Plan Overview in the Test Plans group, with no promise of its place in that group. Decision 27 renames it Test Plan Overview. |
| 2 | Who can install it | My ruling, 2026-12-03: a public listing under the publisher `scott-turner`, as Sprint Timeline and Tall Text are. |
| 3 | Views | My ruling, 2026-12-03: a toggle between one scrolling page and tabs, opening in the one-page view. |
| 4 | Where the view choice lives | My ruling, 2026-12-03: in extension data storage, scoped to the user. |
| 5 | The default exit criteria | My ruling, 2026-12-04: no linked Bug of Severity `1 - Critical` or `2 - High` that is not Closed, and no point not run. Decision 39 replaces it once built. |
| 6 | Scopes | My ruling, 2026-12-03: every scope is set in the first version, because a scope change forces a new install consent. |
| 7 | Data | My ruling, 2026-12-03: the page reads Azure DevOps live with the viewer's own access and calls no outside service. |
| 8 | Hub target | Verified 2026-12-03 in Microsoft's extensibility points reference: the Test Plans hub group is `ms.vss-test-web.test-hub-group`. |
| 9 | Scope for extension data | Default: none, because Microsoft's manifest reference says an extension with no scopes still has access to "user profile and extension data". |
| 10 | Scope for builds | Default: none, because test read already gives each result's build id and build number. |
| 11 | Which Bugs a case fails | Default, from 1.0.1: a Bug that one of the plan's results is associated with, while a Bug the case links by Tests, Tested By or Related is listed under test. Decision 40 changes it once built. |
| 12 | When a Bug is Closed | Default: its state is in the Completed or Removed category of its work item type, so the rule fits any process. |
| 13 | Who can change criteria and settings | Default, after decision 20: anyone who can open the hub and edit the plan's work item, saved once per plan. Decision 40 replaces it once built. |
| 14 | What "since yesterday" means | Default: the 24 hours before the page loaded. |
| 15 | Sample data in tests | Default: unit tests use invented sample data, and every fixture of an Azure DevOps response is captured from the sandbox organization. |
| 16 | Private by default | Default: `npm run publish:dev` publishes a private copy, and only `--public` publishes the listing, because the manifest carries the Public flag. |
| 17 | Analytics version | Default: `v4.0-preview`, then `v3.0-preview` when it is refused, because Microsoft's sample query needs `v3.0-preview` or later. |
| 18 | How far back the trend reaches | Default: the plan's start, or at most 60 days, to keep the query small. |
| 19 | Products | My ruling, 2026-12-04: Azure DevOps Services only, through the target `Microsoft.VisualStudio.Services.Cloud`, which Microsoft's manifest reference says installs into Azure DevOps Services. |
| 20 | Who did what, and when | My ruling, 2026-12-04: each sign-off and each change to the exit criteria is recorded in the Discussion of the plan's work item, so Azure DevOps keeps who made it and when, at the cost of the scope Work items (read and write). Decision 38 replaces it once built. |
| 21 | Features for 1.0.0 | My ruling, 2026-12-04: none from the review, so real teams' use decides which come first. |
| 22 | Roll-up runs | My ruling, 2026-12-05: fixed before 1.0.1 ships, so the Builds table, each case's runs and since yesterday leave out a run that only records again what other runs recorded. |
| 23 | Enterprise readiness | My ruling, 2026-12-05, relayed by the Claude session that asked for the page: all 32 items of its two reviews of 1.0.1 stand, and they ship as 1.1.0. |
| 24 | The plan's description | My ruling, 2026-12-05, relayed the same way: a description holds only context that does not change from day to day, so the page shows it whole and collapsed under "About this plan". |
| 25 | A case left out by decision | My ruling, 2026-12-05, relayed the same way: the team marks its points Not applicable in Azure DevOps, which counts toward no criterion and no pass rate. |
| 26 | The private copy's id | My ruling, 2026-12-05: a private copy is the extension `plan-overview-dev`, named Plan Overview Dev, since a private publish under the public id would update every organization that installed it. Decision 27 renames it Test Plan Overview Dev. |
| 27 | The name | My ruling, 2026-12-05: the extension and its hub are named Test Plan Overview, since Plan Overview reads as generic for a page about one test plan. The id stays `plan-overview`, so the new name reaches every organization that installed it as an update. |
| 28 | Outcomes that wait for review | My ruling, 2026-12-05, relayed by the Claude session that asked for the page: the pass line and its rate stay as Azure DevOps counts them, and under the pass bar one line says how many outcomes wait for review, by outcome, with no line when none does. The mark lives only in the comment of each point's latest result, and the words stay generic. |
| 29 | Outcomes waiting for review at sign-off | My ruling, 2026-12-06: the sign-off form shows the line above Sign off, each new sign-off saves the count, and its Discussion entry and the sign-offs table say it. Sign-offs saved before stay readable and show no count. |
| 30 | Results by build | My ruling, 2026-12-06, relayed by another Claude session: each build's row counts each point's latest result in that build, so a point run twice in one build counts once. |
| 31 | The Builds tab | My ruling, 2026-12-06, relayed by another Claude session: Builds and configurations is hidden when a plan has one build and one configuration. |
| 32 | Bugs under the plan's linked work items | My ruling, 2026-12-06, relayed by the Claude session that asked for the page: a Bug whose parent is a work item linked to the plan counts as found, so the exit criteria decide whether it holds. The page names the work item it sits under, and a Bug that also links a case or result counts once. A No go on a plan already released, a waiver per Bug and which sign-off is the one of record stay undecided, and none is built. |
| 33 | Retest by result | My ruling, 2026-12-06: the retest queue matches a Bug a test found only to the points whose results found it, and a Bug only linked to a case to every point of that case. |
| 34 | Configurations in the Bugs view | My ruling, 2026-12-06: when a plan has more than one configuration, the Bugs view names, case by case, the configurations where a test found each Bug. |
| 35 | The review line | My ruling, 2026-12-06: the band says "N of M outcomes are provisional until someone reviews them", by outcome, then that a result leaves this count when its comment says who decided it, and lists the waiting cases, linked, when there are ten or fewer, or past ten links to them under a new Waiting for review filter. |
| 36 | Blocked by configuration | My ruling, 2026-12-06: the blocked list takes decision 33's rule, so a blocked point waits only on the open Bugs a result of that point found, or on an open Bug only linked to its case. |
| 37 | A closed plan | My ruling, 2026-12-06: when a plan's state is Inactive, the band says "Closed" and the end date in place of Go or No go, with the criteria still listed as they stood. This settles the No go on a plan already released that decision 32 left open, while a waiver per Bug and which sign-off is the one of record stay undecided and unbuilt. Decision 40 rules on the waiver per Bug, and decision 38 rules on the record. |
| 38 | The record | My ruling, 2026-12-07, choosing "Discussion is the record": the Discussion entries on the plan's work item are the record of its criteria and sign-offs, and extension storage becomes a cache, which replaces decision 20 and the Storage section. |
| 39 | The default exit criteria | My ruling, 2026-12-07, choosing "Fail-closed defaults": a plan with no saved criteria needs every Bug of severity 1 to 2 Closed, with a Bug of no severity holding, no point not run, failed or blocked, and no outcome waiting for review, which replaces decision 5 and rule 113. |
| 40 | Locks, waivers and linked Bugs | My ruling, 2026-12-07, choosing all three of "Org defaults with a lock", "Waiver for unfixed Bugs" and "Warn on linked Bugs", which replaces decision 13 and decision 11 and settles the waiver that decision 37 and rule 110 left open. |
| 41 | A second sandbox account | My ruling, 2026-12-07, choosing "Add a second account": I add one more Microsoft account to the sandbox at the lowest access level each check needs, for the checks that one account cannot run. |
| 42 | The project's retest default | My ruling, 2026-12-08, choosing "Recorded, no new scope": a project sets one ready-for-retest state for each plan with no exit criteria of its own, recorded as an entry in the Discussion of a plan's work item, where the latest such entry on any plan of the project decides, with no lock and no new scope. |
| 43 | Report export | My ruling, 2026-12-10, choosing route A: a Word report and an Excel workbook that the page writes with no library, the report laid out by the mechanics of my authoring standard in neutral colors, and my document toolkit rebuilding it from the workbook in my organization's brand and running my gate, while the button that prints the sign-off sheet stays. |
| 44 | Text from Azure DevOps in a report | My ruling, 2026-12-10: every title, name, state and note that Azure DevOps gives counts as verbatim, so no writing rule rewords it and the gate's rules on stranded words and broken tokens pass over it. |
| 45 | Rounds | My brief of 2026-12-12: a plan's runs group into rounds, by a run name that starts "UAT round N" or else by round dates the plan's owner records, and a Rounds section and the Summary show them. |
| 46 | Each case's results | My brief of 2026-12-12: "Show each case and its runs" splits each case's runs by round, and a case's row opens to list each of its results. |
| 47 | A Bug's cases | My brief of 2026-12-12: a case counts under a Bug's "Cases failed or blocked" by the latest result of its failed or blocked point, with the cases the Bug failed in an earlier round that pass now. |
| 48 | What a blocked point waits on | My brief of 2026-12-12: a blocked point waits on what its latest result says and never on its case's links, which replaces decision 36. |
| 49 | Dates | My brief of 2026-12-12: every day and time stays in the viewer's own time zone, as the Rules section says, and this work changes no date display. |
| 50 | A round's runs | Default: a roll-up counts in no round, nor does a run whose name carries no round when another's does, nor a run outside every round's dates, and the section counts each such run. |
| 51 | Names or dates | Default: round dates on the record apply only while no run name carries a round, and the section says when names set them aside. |
| 52 | Who records round dates | Default: only an entry by the plan's current owner counts, matched by its comment's account id, and only the owner sees the form. |
| 53 | Round days | Default: each round is a first and a last whole day in the owner's time zone, which the entry names, so each run falls in the same round for every viewer. |
| 54 | A run's round by date | Default: a run joins the round whose days hold its earliest result. |
| 55 | A case's outcome in a round | Default: the worst of each point's latest passed, failed or blocked result in that round, where failed is worse than blocked. |
| 56 | The current round | Default: the highest round with a result. |
| 57 | Movement | Default: the brief's six words, plus "still passing" and "still blocked", so every case that ran in a round has one. |
| 58 | Roll-ups and rounds | Default: a run in a round is a roll-up by its outcomes only of runs in the same round, so a full rerun with the same outcomes stays its own round. |
| 59 | Who decided a result | Default: the judge its comment names while the outcome waits for review, else the account that last updated the result, else the tester who ran it. |
| 60 | Attached files | Default: counted when a case's row opens, with one read for each of its results, so the first read of the plan stays as fast as before. |
| 61 | Earlier failures now passing | Default: a case counts when every point that failed in an earlier round with a result linking the Bug now passes, and the count shows only when two rounds have results. |
| 62 | The case link a Bug's cases fall back to | Default: a link by Tests or Tested By, and never Related. |
| 63 | A Closed Bug a blocked point waits on | Default: listed, and owned by the point's tester, since only a rerun clears it. |
| 64 | The export in 2.3.0 | Default: the report and the workbook keep their layout and layout number, so the Rounds section and the new count wait until the toolkit asks for them. |
| 65 | Dates stored at midnight UTC | My ruling, 2026-12-12, choosing option A: a Bug or plan date stored at exactly midnight UTC is a date written with no time of day, so the page reads it as the calendar day it names in every zone, which narrows my 2026-12-08 ruling that kept every date in the viewer's zone. |
| 66 | Round names | Correction of 2026-12-12 from the session that keeps the live plan's records: live runs now start "Round N: ", so that form names a round, and "UAT round N" still does. |
| 67 | The next public release | My ruling, 2026-12-13: one public release, 2.3.0, from main carries the export, the rounds work and task 78, and it lifts my 2026-12-10 hold on the export, since the workbook's layout number lets the toolkit's later facts come in a later version. |
| 68 | Priority and one order | My brief of 2026-12-13: each Bug shows its Priority beside its Severity, and every list on every tab and in the one-page view puts what needs action first. |
| 69 | A reason for each point not run | My brief of 2026-12-13: a point with no outcome shows the reason that a tag `Not run: <reason>` on its Test Case gives, and the page groups such points by reason. |
| 70 | The gap on each Bug | My brief of 2026-12-13: each Bug shows when it counts as fixed, from its Acceptance Criteria, and which tests pass once it is, and never a proposed fix. |
| 71 | A blocked point with no linked Bug | My ruling, 2026-12-13, choosing "Comment, else none": it waits on the first sentence of its latest result's comment, as decision 48 rules, and shows "No reason recorded" only when that result has no comment. |
| 72 | Where a reason lives | My ruling, 2026-12-13, choosing "One reason per case": one tag on a Test Case gives the reason for every point of that case not run, in every suite and configuration. |
| 73 | Lists that keep their order | Default: the Trend, the outcomes of Since yesterday, Builds, Sign-off, the Rounds table and each case's results keep their order by date or by round, and each case by round keeps its order by movement, as my brief says. |
| 74 | Rows of counts | Default: suites and configurations sort by failed points, most first, then blocked, then not run, then their order today, and each suite stays under its parent. |
| 75 | Lists with no state category | Default: the work items linked to the plan keep their order by id, and the work items outside the Bug category sort by their cases, most first, then by id, since the page knows no state category for their types. |
| 76 | A Bug ready for retest | Default: a Bug whose state is the plan's ready-for-retest state and that is not Closed is ready for retest, and every other Bug that is not Closed is open. |
| 77 | The count that ranks Bugs | Default: inside each state group a Bug ranks by priority, then by the cases it holds failed or blocked as decision 47 counts them, then by id, so the order follows the count its row shows. |
| 78 | Priority | Default: the number in Microsoft.VSTS.Common.Priority, with 1 first, and "No priority" when the field is empty or the Bug's type has none. |
| 79 | Cases and points | Default: failed, blocked, not run, passed, then not applicable, each in the plan's order, in every list of cases or points that decision 73 does not keep. |
| 80 | The tag's form | Default: a tag counts when it starts "Not run:" in any case, its reason is the text after the colon with spaces trimmed, and a tag with nothing after the colon counts as no tag. |
| 81 | Two tags on one case | Default: a case with two or more such tags gives its points one reason, the reasons joined in alphabetical order with "and", so each point counts once and no reason hides. |
| 82 | A point not applicable | Default: it is not a point not run, so it takes no reason from a tag and stays out of the groups, as it counts toward no criterion. |
| 83 | Where reasons show | Default: the Summary splits its count of points not run by reason, Outcomes adds a table of the reasons with their cases, and a case whose worst outcome is not run shows its reason under its title. |
| 84 | The order of reasons | Default: "No reason recorded" first, then the reason with the most points, then the rest in alphabetical order, with each reason's cases in the plan's order. |
| 85 | What a Bug does today | Default: the comment of the newest failed result that links the Bug, word for word, with its case and day, and nothing when no failed result links it. |
| 86 | Where the gap shows | Default: a Bug's row opens to show "Fixed when", "Tests" and what it does today, and "Tests" lists the cases decision 47 counts for it, so the list agrees with the count. |
| 87 | The printed sheet | Default: its criteria go unmet first, then in the order of the settings, as the page shows them, and its Bugs take the new order. |
| 88 | The export in 2.4.0 | Default: the report and the workbook take the new orders but no new column or wording, and keep their layout number, so my document toolkit needs no change until it asks for them. |
| 89 | A table wider than the page | My ruling, 2026-12-13: a long title from Azure DevOps wraps before a heading does, since my standard counts a wrapped heading as a fault, which reverses the order the Export section first set. |
| 90 | Digits in sentences | My ruling, 2026-12-13: a sentence keeps its digits even when one starts it, as in "4 Bugs hold the go-live.", since each is a count in a data report. |
| 91 | Layout 2 | My ruling, 2026-12-13: both files write "ID" for "id", "As of" for "Read", "Changes since" for "Since" and "Parent ID" for "Under", so the workbook's layout number goes to 2 in 2.3.0, which narrows decision 64, since the Rounds section and the new count still wait for the toolkit. |
| 92 | The workbook's look | My ruling, 2026-12-13: the workbook sets its headings as the report does, sets the Summary's values at the left and prints each sheet landscape, one page wide, with no name or heading changed. |
| 93 | The report's type | My ruling, 2026-12-13: text from Azure DevOps in a table or the cover's block is 9 point Consolas, like the table text beside it, and a time, day or count in the report's own words holds together with no-break spaces. |
| 94 | The lines that open tables | Default: each line that opens a table in the report is a complete sentence, and the page keeps its own lines, since the fixes I approved cover only the report's copy. |
| 95 | The gap as built | My ruling, 2026-12-14: what a Bug does today comes from the newest failed result that has a comment, a Closed Bug shows none, and "Tests" also lists the earlier failures now passing, which settles how task 82 reads decisions 85 and 86. |
| 96 | The Entra route | My ruling, 2026-12-15: each publish under `--entra` takes a Microsoft Entra token for a service principal in my own tenant, a Contributor on the publisher, from its own Azure CLI profile, and the personal token stays until a publish proves that route. |
| 97 | The sign-off under the verdict | My ruling, 2026-12-15: the band names the latest sign-off that stands, with the verdict it recorded and when, since a team can release at No go, and the verdict itself still reads only the criteria. Default: it counts the others that stand, links to the Sign-off section, and shows on a closed plan and on one with no verdict. Decision 98 replaces it before any release. |
| 98 | Go and No go are a person's decision | My ruling, 2026-12-15: anyone who reads No go takes it as do not deploy, so the page reports the exit criteria and whoever signs off decides. Until then the headline says whether the exit criteria are met, a Go says how many are not met, and one person's No go holds the page at No go until they change or withdraw it. |
| 99 | How a decision is recorded | Default: the entry keeps its opening, which now gives the person's decision, so a reader that looks for "sign-off: Go." finds one, and a line that opens "Decision:" marks it. An entry without that line gives no decision, and the page never guesses one. |
| 100 | Layout 3 | Default: the workbook's Summary gives Decision, Exit criteria and Exit criteria not met in place of Verdict, the Sign-offs sheet does the same, and the layout number goes to 3, so the document toolkit must read it before the release. |
| 101 | Bugs and the exit criteria | My ruling, 2026-12-16: a Bug does not hold the go-live, since a person decides that, so the page says "6 Bugs do not meet the exit criteria". Default: the Bugs table's Go-live column becomes Exit criteria, which reads Not met or Met, and Not counted in the workbook for a Bug under test or an item outside the Bug category. Layout 3 takes the new column, since it is not yet released. |
| 102 | Totals of the Bugs | My ask of 2026-12-23, with the layout as a default: the Bugs section opens with how many Bugs the plan found, open and Closed, how many of the open are ready for retest, how many do not meet the exit criteria and how many more are under test, then a table of the Bugs found by state, in the order of the workflow, and by severity from Severity 1 to the highest found, with totals, while the tab's badge, the report and the workbook stay as they are. |

Decisions 38 to 41 hold these parts, as I chose them on 2026-12-07.

Decision 38, the record:

- Azure DevOps sets the author and date of each Discussion entry, and project security guards it.
- Storage never decides the verdict or which sign-off shows.
- A stored document that no entry backs shows as "not on the record" and is ignored.
- Saved documents are matched against the entries the page already wrote, and no work item is written to migrate them.
- Names, roles and notes stop going into extension storage.

Decision 39, the default exit criteria:

- Every Bug of severity 1 to 2 is Closed, and a Bug with no severity holds, so in a Basic project every open Issue holds.
- No point is not run, no point fails and no point is blocked.
- A new kind of criterion requires that no outcome waits for review.
- A plan with saved criteria keeps its own, and a Bug criterion saved before 2.0 keeps holding only Bugs with a severity.
- A plan with no saved criteria can turn from Go to No go on upgrade, and the release notes say so.

Decision 40, locks, waivers and linked Bugs:

- An organization and a project can set default criteria, with an option to lock them so a team cannot loosen them.
- Before the lock is built, I approve where an organization default lives so that only an administrator can change it.
- A Bug closed without a fix, such as Deferred, keeps holding the go-live until someone records a waiver on the record.
- The verdict band warns when an open Bug at a criterion's level is linked by Tested By to a failing case.

Decision 41, a second sandbox account:

- It checks a Bug the viewer cannot read, a member who cannot edit the plan's work item, a Stakeholder's view and two saves at once.
- I sign it in to its own Chrome profile and say when to switch browsers.
- Any paid access level waits on my word.

Decision 42, the project's retest default, as I chose it on 2026-12-08:

- A plan whose record names no exit criteria uses the project's retest default, and a project with none keeps the first state in the Resolved category.
- A plan with exit criteria of its own keeps its own state, so no saved plan changes.
- Each save adds an entry to the Discussion of the plan's work item where it was made, with the author and time Azure DevOps gives it.
- The latest such entry on any plan of the project decides, and extension storage plays no part.
- The option I chose named a pointer in extension storage, which gave way to the latest entry on 2026-12-08, because an audit found that anyone could set a stored pointer back to an older entry and leave no entry behind.
- It has no lock, so anyone who can edit a plan's work item can change it, and the entry names who did.
- It adds no scope, so an organization takes the update with no administrator step.
- The page names no state of its own, since each project picks from its own Bug states.

Decisions 45 to 49 hold these parts, as my brief of 2026-12-12 gave them.

Decision 45, rounds:

- A run whose name starts "Round", a number and a colon, or "UAT round" and a number, belongs to that round, as decision 66 corrects.
- When no run name carries a round, the plan's owner records round dates as an entry in the Discussion of the plan's work item, as the criteria are.
- The Rounds section has one row per round, with its dates and its cases run, passed, failed and blocked.
- Under it, one row per case gives its last outcome in each round and its movement.
- The movements are fixed, still failing, newly failing, newly blocked, first run and not rerun.
- The Summary names the current round and its dates.

Decision 46, each case's results:

- The Runs count of each case is split by round.
- A case's row opens to list each of its results.
- Each result shows its round, its run's name linked to the result, its date, its outcome, who decided it, its linked Bugs and how many files it holds.

Decision 47, a Bug's cases:

- A case counts under a Bug when the latest result of its failed or blocked point links that Bug.
- When that latest result links no Bug at all, the case counts under each Bug it links by Tested By.
- Beside the count, the page says how many cases the Bug failed in an earlier round that pass now.
- The retest queue keeps decision 33's rule.

Decision 48, what a blocked point waits on:

- A blocked point waits on the Bugs its latest result links.
- When that result links none, the point waits on the first sentence of that result's comment.
- It never waits on its case's links, since they hold the Bugs of earlier rounds.

Decisions 68 to 70 hold these parts, as my brief of 2026-12-13 gave them.

Decision 68, priority and one order:

- Each Bug shows its Priority beside its Severity, and a Bug with none shows "No priority".
- Bugs go open first, then ready for retest, then Closed.
- Inside each group a Bug ranks by priority, 1 first and none last, then by its cases, most first, then by id.
- Cases and points go failed, blocked, not run, then passed, each in the plan's order.
- The order of the Rounds section by movement already follows this rule and stays.
- A list ordered by date or by round keeps that order, as decision 73 names them.
- The Orders section lists each list with its order today and its order from 2.4.0, so the change shows what moved.

Decision 69, a reason for each point not run:

- A point with no outcome shows why it has not run, from a tag on its Test Case in the form `Not run: <reason>`.
- The page groups the points not run by their reason.
- A point not run whose case has no such tag shows "No reason recorded", and that group sorts first, since a missing reason is the gap to close.
- The Summary splits the count of points not run by reason, as in "12 not run: 9 waiting on test data, 3 no reason recorded".
- A point with an outcome ignores its case's tag.
- The session that keeps the live plan's records writes these tags in this form, and writes none until I say so in its chat.

Decision 70, the gap on each Bug:

- "Fixed when" is the Bug's Acceptance Criteria, made safe as the plan's description is.
- A Bug with empty Acceptance Criteria shows "No gap recorded".
- "Tests" lists the cases whose latest result links the Bug, which decision 47 already finds.
- What the system does today shows only where a record says it, as decision 85 rules, and the page never composes it.
- The page never shows a proposed fix.

## Layout

The viewer picks a plan, and the URL keeps it as the query value `planId`, so a link opens the same plan. A toggle switches between two views of the same sections. The page opens in the one-page view and remembers each viewer's choice.

| View | What it shows |
| --- | --- |
| One page | One scrolling page, with the verdict band, the exit criteria and a "What is needed" band at its top. |
| Tabs | A Summary tab with the verdict band, the exit criteria and "What is needed", and one tab for each other section. |

The "What is needed" band lists three things, each with its owner.

- The Bugs that do not meet the exit criteria, each owned by its assignee.
- The blocked cases, each owned by whoever owns what it waits on.
- The retest queue, each case owned by its tester.

Under it a collapsed "About this plan" shows the plan's description, made safe, with its headings, lists, tables and links.

## Sections

| # | Section | What it shows |
| --- | --- | --- |
| 1 | Go/no-go | The headline, who decided Go or No go, the plan's dates, the pass line, the bar and the points not run by reason, then each exit criterion with its result, the unmet first and each linked to its cause. |
| 2 | Outcomes | Each suite or requirement with passed, failed, blocked and not run, the points not run by reason, and each case with its worst outcome, its reason when it has not run, its pass rate across its runs, its runs by round and each of its results, to find, filter and sort. |
| 3 | Rounds | Each round with its dates and its cases run, passed, failed and blocked, then each case's last outcome in each round and its movement. |
| 4 | Trend | Outcomes by day toward the end date, with a forecast. |
| 5 | Bugs | How many Bugs the plan found, open and Closed, with a count of them by state and severity, then each Bug's severity, priority, state, target date, whether it meets the exit criteria, the cases it fails, with the configurations where a test found it when the plan has more than one, and its gap when its row opens, in the order the Orders section gives. |
| 6 | Retest queue | The cases whose Bug is in the state the team sets as ready for retest, on the configurations where a test found it. |
| 7 | Blocked | Each blocked case, what it waits on and who owns that. |
| 8 | Linked work items | The work items linked to the plan, of any type, with how many of each type. |
| 9 | Since yesterday | The outcomes and Bug states that changed since the day before. |
| 10 | Builds and configurations | Each point's latest outcome in each build and on each configuration, when the plan has more than one build or configuration. |
| 11 | Sign-off | Who signed off, when and on what counts, with a print view. |

| # | Section | Source |
| --- | --- | --- |
| 1 | Go/no-go | The test plan, its points, the tags of its test cases and its Bugs, with the criteria from the record of the plan's work item. |
| 2 | Outcomes | The plan's suites and test points, the tags of its test cases, the results of the plan's test runs and, when a case's row opens, the attachments of its results. |
| 3 | Rounds | The names of the plan's test runs, or the round dates on the record of the plan's work item, and the results of those runs. |
| 4 | Trend | The Analytics entity set `TestPointHistorySnapshot`, filtered by plan and date and grouped by day and outcome. |
| 5 | Bugs | The links of the plan's test cases, the Bugs associated with the plan's results, the children of the work items linked to the plan, and each Bug's Acceptance Criteria with the comments of the failed results that link it. |
| 6 | Retest queue | The Bugs of section 5 and the setting for the ready-for-retest state. |
| 7 | Blocked | The blocked points and their latest results, with the Bugs those results link. |
| 8 | Linked work items | The links of the test plan's own work item. |
| 9 | Since yesterday | The plan's results by completed date, and each Bug's state as of 24 hours ago. |
| 10 | Builds and configurations | The build of each result and the configuration of each point. |
| 11 | Sign-off | The sign-off entries on the record of the plan's work item. |

## Orders

My brief of 2026-12-13 asks for each list on each tab with its order today, read before any change, so the change shows what moved. The one-page view and the tabs draw the same lists in the same order, so each table below serves both. Each order today is read from the code at commit 54f3a52.

### Summary

| List | Order today | Order from 2.4.0 |
| --- | --- | --- |
| Exit criteria | Unmet first, then the order of the settings. | No change, since unmet criteria already come first. |
| Bugs that hold the go-live | Most cases held first, then open before Closed, then severity, then id. | Open, then ready for retest, each by priority, then cases held, then id. |
| Blocked cases | The plan's order. | No change, since every point in it is blocked. |
| Retest queue | The plan's order. | Failed, then blocked, each in the plan's order. |
| Outcomes waiting for review | The plan's order. | Failed, blocked, then passed, each in the plan's order. |
| Bugs under test linked to failing cases | Id order. | Open, then ready for retest, each by priority, then cases held, then id. |
| Points not run, by reason | Not shown today. | "No reason recorded" first, then most points, then alphabetical order. |

### Outcomes

| List | Order today | Order from 2.4.0 |
| --- | --- | --- |
| Suites | The plan's tree. | The suites under each suite by failed, blocked, then not run, most first, then the plan's tree. |
| Cases | Failed, blocked, not run, passed, then not applicable, each in the plan's order, with Suite order and Title to choose. | No change, since it already follows my brief, and it keeps the plan's tree while the Suites list ranks the suites. |
| A case's results | Oldest first. | No change, since it is ordered by date. |
| Points not run, by reason | Not shown today. | "No reason recorded" first, then most points, then alphabetical order. |

### Rounds and Trend

| List | Order today | Order from 2.4.0 |
| --- | --- | --- |
| Rounds | Round 1 first. | No change, since it is ordered by round. |
| Each case by round | Movement, then outcome, then case id. | No change, as my brief says. |
| Days of the Trend | Oldest first. | No change, since it is ordered by date. |

### Bugs

| List | Order today | Order from 2.4.0 |
| --- | --- | --- |
| Found by this plan | Most cases held first, then open before Closed, then severity, then id. | Open, ready for retest, then Closed, each by priority, then cases held, then id. |
| Under test | Most linked cases failed or blocked first, then open before Closed, then severity, then id. | Open, ready for retest, then Closed, each by priority, then linked cases failed or blocked, then id. |
| Outside the Bug category | Id order. | Most cases first, then id. |
| The cases of a Bug | Case id order. | Failed, blocked, not run, then passed, each in the plan's order. |
| The tests in a Bug's gap | Not shown today. | Failed, blocked, then those that pass now, each in the plan's order. |

### Retest queue and Blocked

| List | Order today | Order from 2.4.0 |
| --- | --- | --- |
| Retest queue | The plan's order. | Failed, then blocked, each in the plan's order. |
| Blocked | The plan's order. | No change, since every point in it is blocked. |
| What a blocked point waits on | The order its latest result links its Bugs. | The order of the Bugs tab. |

### Linked work items, Since yesterday and Builds

| List | Order today | Order from 2.4.0 |
| --- | --- | --- |
| Linked work items | Id order. | No change, as decision 75 rules. |
| Outcomes changed since yesterday | Latest change first. | No change, since it is ordered by date. |
| Bug states changed since yesterday | New Bugs first, then id. | New Bugs first, then the order of the Bugs tab. |
| Builds | Latest first, with no build last. | No change, since it is ordered by date. |
| Configurations | The order a test first used them. | Failed, blocked, then not run, most first, then the order a test first used them. |

### Sign-off and the exports

| List | Order today | Order from 2.4.0 |
| --- | --- | --- |
| Sign-offs | Oldest first. | No change, since it is ordered by date. |
| Criteria on the printed sheet | The order of the settings. | Unmet first, then the order of the settings. |
| Bugs on the printed sheet | Most cases held first, then open before Closed, then severity, then id. | The order of the Bugs tab. |
| Cases not yet passed, in the Word report | The plan's order. | Failed, blocked, then not run inside each suite, each in the plan's order, under the suites in the order of the Suites list. |
| Cases sheet of the workbook | The plan's order. | Failed, blocked, not run, passed, then not applicable, each in the plan's order. |
| Every other list of both files | The page's order today. | The page's order from 2.4.0, as decision 88 rules. |

## Export

Decision 43 adds two buttons beside Refresh, and each exports the plan as the page last read it.

| Button | What it makes |
| --- | --- |
| Word report | One .docx file downloads at once, with every section the plan shows, laid out by the rules below. |
| Excel workbook | One .xlsx file downloads at once, with one sheet for each table the page shows. |

Each file is named for the plan and the day the page read it on the viewer's clock, as `test-plan-41-report-2026-12-03.docx` and `test-plan-41-workbook-2026-12-03.xlsx`.
A file the page cannot write is said in the page's alert, which stays until a read or an export succeeds.
The viewer saves the Word report as PDF from Word, and the button that prints the sign-off sheet stays as it is.
Neither file holds the Rounds section or a Bug's earlier failures now passing in 2.3.0, as decision 64 rules.
My document toolkit rebuilds the report from the workbook in my organization's own brand and runs my document gate on it, so the workbook is the hand-off between the two.

### The Word report

- The page writes the file itself with no library, with the same zip writer as the workbook.
- The layout follows the mechanics of my authoring standard in neutral colors, with no organization's logo, palette or copyright line.
- Each page is US Letter with 0.6 inch margins, in Arial, with 10 point body text and 9 point table text.
- The cover holds the plan's name, a rule and a block that names the plan, its project and organization, its iteration and owner, who exported it, when the page read it and the extension's version.
- The cover has no running header and no page number.
- Each later page has the report's title in its running header and its page number in the footer.
- The report opens with the headline and who decided it, each exit criterion and what is needed, then gives the sections in the page's order.
- Each heading keeps with the text after it, and Heading 1 to 3 give Word's navigation pane and the PDF's bookmarks.
- Each table has horizontal rules only, a header row that repeats, right aligned numbers and columns sized to their content.
- A table wider than the page first wraps its widest text onto two lines, never inside a word, before any heading goes onto two lines, as decision 89 rules.
- When that is still too wide, the headings that need it go onto two lines, then text wraps down to its longest word, and a number wraps only when every column must shrink.
- A part from one Heading 1 to the next turns the page landscape when a line of its table would still wrap onto three lines upright, as my standard says.
- The next part that fits upright turns the page back, and the running header, page number and margins carry through each turn.
- No table should cross a page, so each table holds together, and a list too tall for one page splits into sub-tables of about even height, by suite where it can, each with its own header.
- Text from Azure DevOps, such as a title, a name, a state or a note, is verbatim by decision 44.
- Each piece of it sits in its own paragraph or cell in Consolas, exactly as Azure DevOps gives it.
- A paragraph sets it in the Verbatim style, and a table or the cover's block sets it in the Table Verbatim style at 9 point, as decision 93 rules.
- Where a sentence on the page holds such text, the report ends its own sentence with a colon and gives the text below it, as in "A Bug is ready for a retest in this state:".
- The page's own words follow this repository's writing rules, with no em or en dash, one sentence per table cell and no contraction.
- Each line that opens a table in the report is a complete sentence, as decision 94 rules, and a sentence keeps its digits, as decision 90 rules.
- A time, a day or a count in the report's own words holds together with no-break spaces, so "Wed 12/2, 5:05 PM CST" breaks only after its comma.
- Text from Azure DevOps never takes a no-break space, so it stays exactly as Azure DevOps gives it.
- The trend shows as a table of days, with no chart.
- The report lists every row of each list where the page shows the first few, except the cases, where it lists those not yet passed and the workbook lists them all.
- The plan's description stays out of both files, since it can hold any formatting.
- The page cannot measure Word's layout, so the gate on my desktop checks what the page cannot, such as a table that crosses a page or a stranded word.

### The Excel workbook

| Sheet | What each row holds |
| --- | --- |
| Summary | The plan, its project and organization, when the page read it, the decision, whether it meets its exit criteria, the pass rate, the counts, each exit criterion with its result, the extension's version and the workbook's layout number. |
| Suites | A suite or requirement with its passed, failed, blocked, not run and not applicable points and its pass rate. |
| Cases | A case with its suite, its counts and its pass rate across its runs. |
| Bugs | A Bug with its severity, state, target date, assignee, whether it meets the exit criteria and the cases it fails. |
| Retest queue | A point that waits for a retest, with its configuration, its Bugs and its owner. |
| Blocked | A blocked point, with its configuration, what it waits on and who owns that. |
| Linked work items | A work item linked to the plan, with its type, title and state. |
| Since yesterday | An outcome or a Bug state that changed since the day before. |
| Builds | A build with the counts of its latest results, when the plan has more than one build. |
| Configurations | A configuration with its counts, when the plan has more than one configuration. |
| Trend | A day's counts by outcome, when Analytics could be read. |
| Sign-offs | A sign-off with its role, decision, exit criteria not met, pass rate and time, and whether it stands. |

- Each cell holds text, a number or a date and never a formula, so a title that starts with an equals sign stays text.
- Text from Azure DevOps goes in exactly as Azure DevOps gives it, with each run of carriage returns made one line break, so the toolkit can prove the report's verbatim text against it.
- Each work item's title links to the item in Azure DevOps, and its ID stays a number.
- A Bug's Parent ID is a number that links to its parent in Azure DevOps.
- Each sheet has a frozen header row, each sheet but Summary has a filter, and the workbook leaves out the sheet of a section the plan does not show.
- Each header row is bold on a light gray fill over a dark gray rule, as the report sets its headings, as decision 92 rules.
- The Summary sets each value at the left and shows no gridlines, and each sheet prints landscape, one page wide, with its header row on each page.
- Each date is an Excel date in the viewer's time zone, as rule 136 says, except that a Bug or plan date stored at exactly midnight UTC is the day it names, as decision 65 rules.
- A date Excel cannot hold stays as the text Azure DevOps gave, so a bad date cannot stop the export.
- The toolkit reads the sheet names and column headings, so the layout number on the Summary sheet changes whenever they do.
- Layout 2, from 2.3.0, carries the names decision 91 gives.
- Layout 3, not yet released, carries the names decisions 100 and 101 give.
- The page writes the file itself with no library, and neither download needs a new scope.
- A file that leaves Azure DevOps holds the names of testers and of those who signed off, and the listing says that its permissions no longer guard it.

## Rules

- A Bug is a work item of a type in the Bug category of its project, so the rule fits any process.
- A Bug is one the plan found when one of the plan's results is associated with it, or when its parent is a work item linked to the plan, and only such a Bug counts toward the exit criteria.
- A Bug that a case links by Tests, Tested By or Related, with no result of the plan associated with it and no parent among the work items linked to the plan, is listed under test and does not count toward the exit criteria.
- The verdict band, the check before a sign-off and the printed sheet warn of each Bug under test that would not meet the exit criteria and that a case with a failed point links by Tests or Tested By, as decision 40 rules.
- A Bug is Closed when its state is in the Completed or Removed category of its type, so a Resolved Bug does not meet the exit criteria until it is Closed.
- Decision 40 keeps a Bug closed without a fix holding until a waiver is on the record, once built.
- A Bug's severity is the number at the start of its Severity value, so `2 - High` is 2.
- A Bug does not meet the exit criteria when it is not Closed and its severity is at or above the criterion's level.
- A Bug with no Severity value does not meet the exit criteria at any level until it is Closed, and neither does an open Issue in a Basic project, under the default criteria and under any Bug criterion added from 2.0.
- A Bug criterion saved before 2.0 counts only Bugs with a severity, and the editor keeps that meaning on its row.
- Of several Bug criteria, the widest level decides which Bugs do not meet them, and with no Bug criterion every Bug does.
- A test point's outcome sorts into passed, failed, blocked, not run or not applicable.
- A case's pass rate counts its results that passed out of its results that passed, failed or were blocked.
- A point not applicable counts toward no criterion and no pass rate.
- A point not run takes its reason from a tag on its Test Case that starts "Not run:" in any case, and the reason is the text after the colon with spaces trimmed.
- A tag with nothing after its colon counts as no tag, and a point not run whose case has no such tag shows "No reason recorded".
- A case with two or more such tags gives its points one reason, the reasons in alphabetical order joined with "and", and the same reason written twice shows once.
- Only a point not run takes a reason, so a point with an outcome, or one not applicable, ignores its case's tag.
- Reasons go "No reason recorded" first, then most points, then alphabetical order, with each reason's cases in the plan's order.
- The Summary line lowers a reason's first letter only when its second letter is lower case, so "API down" keeps its capitals.
- The Summary line and the table of reasons show only when a point has not run.
- A plan with no test point, or with every point not applicable, does not meet its exit criteria, with a criterion row that says why.
- A point whose suite was deleted while the page read the plan counts under the top suite, so the suite rows add up to the plan.
- A run is a roll-up when it has a result for every point the other runs ran, each with an outcome another run has for that point, on the same build or with no build.
- A roll-up run is left out of the Builds table, each case's runs and since yesterday, while the Bugs found still come from every result.
- Each build's row counts each point's latest result in that build.
- Builds and configurations shows only when a plan has more than one build or configuration.
- Runs are weighed from the newest, so of two runs that record the same the older stays.
- A run of only some of the points is never a roll-up, so a retest keeps its place in each case's runs.
- A run whose name starts with Roll-up, in any case, is a roll-up when another run has a result for each of its points, whatever the outcomes.
- A run named Roll-up that holds a point's only result is not a roll-up, so the name never hides a result.
- A run in a round is a roll-up by its outcomes only when it repeats runs of its own round, so a full rerun in a later round with the same outcomes is never set aside.
- A run belongs to round N when its name starts "Round", the number N and a colon, or "UAT round" and the number N, in any case, with N at least 1.
- When no run name carries a round, a run belongs to the round whose days hold its earliest result, by the latest round dates entry of the plan's owner.
- When a run name carries a round, round dates on the record are set aside, and the Rounds section says so.
- A roll-up counts in no round, and the Rounds section counts each other run that falls in none.
- A case's outcome in a round is the worst of each point's latest passed, failed or blocked result in that round, where failed is worse than blocked.
- The current round is the highest round with a result.
- A case's movement compares its outcome in the current round with its outcome in the latest earlier round where it ran.
- A round's dates are its first and last result days, or its recorded days when dates set the rounds, each in the viewer's own time zone.
- The Rounds section lists the cases that need attention first and shows its first 100 cases until the viewer asks for every case.
- Bugs go open first, then ready for retest, then Closed, as decision 76 rules.
- Inside each group a Bug ranks by priority, 1 first and none last, then by the cases its row counts, most first, then by id.
- A Bug's priority is the whole number in its Priority field, and a Bug whose field is empty, or whose type has none, shows "No priority".
- Every other list takes the order the Orders section gives, and a list of cases keeps the plan's tree inside each outcome while the Suites list ranks the suites.
- An open Bug holds a case when the latest result of one of the case's failed or blocked points links the Bug.
- When that latest result links no Bug, or the point has no result, the open Bug holds the case when the case links it by Tests or Tested By.
- A Bug's earlier failures now passing are the cases whose every point that failed in an earlier round, with a result that links the Bug, now passes.
- A Bug's row opens to show its gap, as decision 86 rules, and stays open until the viewer closes it or picks another plan.
- Acceptance Criteria that hold no text, such as an empty line, show "No gap recorded", as does a Bug whose type has no such field.
- "Tests" lists the cases the Bug holds, then its earlier failures now passing, so the list agrees with the counts on its row.
- When the plan has more than one configuration, each case in "Tests" names the configurations where it is held or now passes.
- A Closed Bug holds no case, so its gap lists only its earlier failures now passing and shows nothing of what it does today.
- What a Bug does today is the comment of the newest failed result outside roll-up runs that links the Bug and has a comment, trimmed and otherwise word for word.
- Under that comment the page names the result's case, the configuration of its point when the plan has more than one, and its day in the viewer's own time zone.
- The retest queue holds each failed or blocked point whose Bug is in the ready-for-retest state: a Bug a test found matches only the points whose results found it, and a Bug linked to a case matches every point of that case.
- Until the record names criteria, the ready-for-retest state is the project's retest default when one stands.
- With no default standing, it is the first state in the Resolved category of the project's Bug types, its default Bug type first, and a project with no such state has none until the criteria or a default name one.
- The project's retest default is the state in the latest default entry on any test plan of the project, which the page finds by searching the plans' Discussions for the words "project retest default".
- Entries on one plan are ordered by comment id, and entries on different plans by the time Azure DevOps gave each.
- An edited or deleted default entry counts as first written, as a criteria entry does, on its own plan and wherever the search still finds it, and a plan that uses the default notes the change.
- When the latest default entry cannot be read or has no account id, no default applies, and no older entry stands in.
- When a plan that may hold a later entry cannot be read, or more than 20 other plans may hold one, no default applies, since the page cannot tell which entry is latest.
- When the record cannot be read, the project's retest default does not apply, since the page cannot tell whether the plan has criteria of its own.
- The band lists the outcomes waiting for review when there are ten or fewer, and past ten a button shows their cases under the Waiting for review filter.
- Each list of What is needed shows its first 10 items and its whole count, and past 10 a button opens the section that lists them all.
- Each table of Since yesterday shows its first 100 rows until the viewer asks for every change, so the outcomes shown are the latest.
- The printed sheet lists the first 20 Bugs that do not meet the exit criteria and counts the rest.
- A blocked point waits on each Bug its latest result links, an open one owned by the Bug's assignee and a Closed one by the point's tester.
- A blocked point whose latest result links no Bug waits on the first sentence of that result's comment, owned by its tester.
- A blocked point never waits on its case's links, since they hold the Bugs of earlier rounds.
- The forecast carries the average daily change in passed points over the last 7 days of the trend forward to the plan's end date.
- The forecast is rounded down and held between none and the points that apply.
- Every text from Azure DevOps or from a team is escaped before it is drawn.
- A plan's description passes through `src/html.ts`, which keeps only plain structure and links to the web or to mail.
  A script or a style that never closes loses only its tag, so the text after it still shows, as text.
  The page reads the description from the plan's work item, which keeps typed angle brackets escaped, so a tag someone typed shows as text.
- Every day and time on the page is in the viewer's own time zone, as the browser gives it, and names that zone.
- A Bug or plan date stored at exactly midnight UTC is the exception, read as the calendar day it names in every zone, as decision 65 rules.
- The trend's days are the days Analytics counts in the organization's time zone, and the trend says so.
- A read of the whole plan stops only when Azure DevOps has not answered for 60 seconds.
- Every request waits as long as Azure DevOps asks, and a request it refuses for now goes again up to five times.
- Every line of the page avoids em dashes and en dashes, and a test checks it.

## Exit criteria

A team sets its exit criteria once per plan, and everyone who opens the plan sees the same criteria. The plan meets its exit criteria when it meets every one, and Go or No go is the decision of whoever signs off, as decision 98 rules. A plan with no criteria saved, or with an empty list, gets the default criteria.

| Kind | Met when |
| --- | --- |
| `openBugs` | Every Bug of the plan at `maxSeverity` or above is Closed, and every one with no severity when `noSeverityHolds` is true. |
| `passRate` | At least `atLeast` percent of the plan's applicable points passed. |
| `failed` | At most `atMost` points failed. |
| `blocked` | At most `atMost` points are blocked. |
| `notRun` | At most `atMost` points are not run. |
| `waiting` | At most `atMost` outcomes wait for review, counted as the review line counts them. |

The default criteria are `{ kind: "openBugs", maxSeverity: 2, noSeverityHolds: true }`, `{ kind: "notRun", atMost: 0 }`, `{ kind: "failed", atMost: 0 }`, `{ kind: "blocked", atMost: 0 }` and `{ kind: "waiting", atMost: 0 }`, so a plan that fails or blocks any point, or has an outcome waiting for review, does not meet them.

## Storage

| What | Where | Shape |
| --- | --- | --- |
| Exit criteria, the ready-for-retest state and sign-offs | The Discussion of the plan's work item, written through its field `System.History` | An HTML entry from `src/audit.ts`, in a comment on that work item, which `src/record.ts` reads back from its comments |
| The project's retest default | The Discussion of the work item of the plan where it was saved | The entry from `src/audit.ts`, which the page finds with a work item query on `System.History` |
| Round dates | The Discussion of the plan's work item, written through its field `System.History` | An HTML entry from `src/audit.ts` that opens "Test Plan Overview round dates changed." and names each round's first and last day and the owner's time zone |
| Each viewer's view | A value scoped to the user | `"page"` or `"tabs"` |
| Exit criteria and sign-offs saved before 2.0 | Collections `plan-settings` and `plan-signoffs`, one document per plan, keyed by the plan id, which the page only reads | `{ version: 1, criteria: [...], readyForRetest: "Resolved" }` and `{ version: 1, signoffs: [...] }` |

The latest criteria entry on the record decides the plan's criteria, and each sign-off entry shows with the account that made it and the time Azure DevOps gave it. An entry the page cannot read is left out with a note. When the latest criteria entry is one, or the record cannot be read, the page shows no verdict and records no sign-off until the criteria are saved again or the record can be read. A person who cannot edit the plan's work item can therefore neither sign off nor change the criteria.

The page reads each entry from the comments of the plan's work item, by the account Azure DevOps names for each comment. A sign-off or withdrawal with no account id counts for nothing. A change to the criteria with none cannot be read, so the page says why and shows no verdict until the criteria are saved again.

An entry whose comment was edited or deleted since counts as first written, with a note of who changed it and when. Each comment is read by the text its author wrote, whatever its format, so an edit that changes only its format changes nothing, and a comment first written empty is never an entry.

Sign off shows what the entry will record and waits for Record the sign-off. A later sign-off entry replaces the earlier one of the same account that stands, and a withdrawal entry, which opens "Test Plan Overview sign-off withdrawn.", withdraws it with a reason. Both go by the account id Azure DevOps writes on the comment, never by the name typed in the entry, and each sign-off stays on the list with whether it stands. The printed sheet lists only the sign-offs that stand and counts the rest.

A criteria save reads the record again first, and stops when someone else changed the criteria meanwhile. It sends the revision it read, so Azure DevOps refuses the entry when the work item changed after that read. The page writes nothing to extension storage for a plan, and names a stored document that no entry backs as not on the record and ignores it.

A save of the project's retest default reads the plan's record and finds the latest default entry first, and stops when someone else changed the default meanwhile, unless the same state already stands. It sends the revision it read, as a criteria save does, so Azure DevOps refuses the entry when the plan's work item changed after that read. A save made meanwhile on another plan is not refused that way, so the later of the two entries decides, and each stays on its plan's record.

A round dates entry counts only when its comment's account id is the account id of the plan's current owner, and the latest such entry decides. An entry by anyone else, or with no account, is named among the page's notes and set aside. When the owner's latest entry cannot be read, the page names it and no earlier entry stands in, so no run falls in a round by date until the owner saves again. A save reads the record again first, stops when the owner's round dates changed meanwhile, and sends the revision it read, as a criteria save does.

The search for the latest default entry has four known limits:

- A viewer who cannot read the plan that holds the latest entry gets the latest entry on the plans they can read, with no note, since the search returns only the work items that viewer can read.
- Azure DevOps may add a new entry to its search a short time after the save, so another plan can show the earlier default until then, while the plan where it was saved reads its own record and shows it at once.
- Deleting the plan that holds the latest entry brings back the latest entry on the plans that remain.
- Editing the latest entry so that it drops the words "project retest default", or deleting it, hides it from the search, so every other plan gets the latest entry the search still finds, with no note, while the plan that holds it reads it as first written.

## Scopes

| Scope | Why |
| --- | --- |
| `vso.test` | Plans, suites, points, runs and results, with each result's build. |
| `vso.work_write` | Bugs, their states and links, the work items linked to the plan, and the Discussion entries the page adds to the plan's work item. |
| `vso.analytics` | The daily outcome history of the trend. |

Microsoft's manifest reference says an organization that installed an earlier version must authorize new scopes before it can upgrade. So every scope ships in 1.0.0.
Microsoft's OAuth scopes table names Work items (read and write) `vso.work_write`, verified 2026-12-04.
Decision 42 adds no scope, since its entry is written as a criteria entry is, and its search is a work item query, which `vso.work_write` already allows.
Decisions 45 and 46 add no scope, since a round dates entry is written as a criteria entry is, and `vso.test` already reads a result's attachments.
Decisions 68 to 70 add no scope and no read, since Tags, Priority and Acceptance Criteria are fields of the Test Cases and Bugs the page already reads with every field.

## Toolchain

The toolchain is Sprint Timeline's. It is TypeScript strict, azure-devops-extension-sdk 4.2, azure-devops-extension-api, esbuild, Vitest, tfx-cli and Playwright for the preview screenshots.

| Script | What it does |
| --- | --- |
| `build` | Bundles the hub and the preview with source maps. |
| `build:ship` | Bundles the hub minified, with no source map. |
| `typecheck` | Runs the TypeScript check. |
| `test` | Runs the Vitest tests. |
| `preview` | Builds, then screenshots the preview in light and dark, in both views. |
| `package` | Checks, tests and builds, then writes a .vsix to `out/`. |
| `publish:dev` | Checks, tests and builds, then publishes through tfx with a Microsoft Entra token from Azure CLI, or under `--pat` with the PAT from `.env`. |

## Hard rules

- This repository is public.
- No customer name, organization name, project name, work item id, person's name or data from a real organization goes into code, tests, docs, the listing or screenshots.
- Screenshots and captured fixtures come only from my sandbox organization.
- Creating the GitHub repository needs my word in the chat first.
- Publishing a private copy shared with the sandbox needs my word in the chat first, every time.
- Publishing the public listing needs my word in the chat first.
- A live check needs a browser signed in as the sandbox owner, because the sandbox takes only a personal Microsoft account.
- This work messages no one, and the Claude session that asked for the page asks the organization admin to install the public listing.

## Tasks

| # | Task | State |
| --- | --- | --- |
| 1 | This plan. | Done 2026-12-03. |
| 2 | The repository: git init, the toolchain and scripts of Sprint Timeline, the manifest and the license. | Done 2026-12-03. |
| 3 | The data model: outcomes, counts per suite and pass rates across runs, test-first. | Done 2026-12-03. |
| 4 | The go/no-go: Bugs that hold, each criterion, the verdict and reading saved settings, test-first. | Done 2026-12-03. |
| 5 | Tell the Claude session that asked for the page that the repository builds, tests and holds its plan. | Done 2026-12-03. |
| 6 | Bugs ranked by cases held, the retest queue, the blocked list and the "What is needed" band, test-first. | Done 2026-12-03. |
| 7 | The trend from Analytics and its forecast, test-first. | Done 2026-12-03. |
| 8 | Since yesterday, and builds and configurations, test-first. | Done 2026-12-03. |
| 9 | The sign-off record and its print view, test-first. | Done 2026-12-03, with the print view drawn in task 10. |
| 10 | The drawing of every section in both views, with escaping, test-first. | Done 2026-12-03. |
| 11 | The hub glue: the plan picker and its URL, the REST and Analytics reads, and storage. | Done 2026-12-03. |
| 12 | A local preview in light and dark in both views, and the listing assets. | Done 2026-12-03, with the listing's screenshots to come from the sandbox in task 16. |
| 13 | Package the .vsix. | Done 2026-12-03. |
| 14 | A test plan in the sandbox with every section filled. | Done 2026-12-04: the plan, its suites, cases, Bugs, Tasks and one run, since I dropped the second day to ship 1.0.0 the same day. |
| 15 | Publish a private copy shared with the sandbox, on my word. | Done: version 0.1.3 is private and shared only with the sandbox. |
| 16 | A live check in a browser signed in as the sandbox owner, with every section filled. | Done 2026-12-04 on version 0.1.3 as Basic + Test Plans, and on version 1.0.0 as Basic. |
| 17 | Create the public GitHub repository, on my word. | Done 2026-12-04: `turnert2005/plan-overview` is public on GitHub. |
| 18 | Publish the public listing, on my word. | Done 2026-12-04: version 1.0.0 is public and validated, with its four screenshots. |
| 19 | Tell me the public listing is live. | Done 2026-12-04. |
| 20 | Act on the review of 2026-12-04: the default criteria, Azure DevOps Services only, and the record on the plan's work item, test-first. | Done 2026-12-04, and checked live on version 0.1.3. |
| 21 | Act on the two enterprise-readiness reviews of 1.0.1, items 1 to 32, test-first. | Done 2026-12-05 in code, with the live check in task 23. |
| 22 | Publish a private copy of 1.1.0 shared with the sandbox, on my word. | Done 2026-12-05: the dev copy `plan-overview-dev` as 1.1.0, as 1.1.1 with the fixes and as 1.1.2 with the new name, shared only with the sandbox. |
| 23 | A live check of 1.1.0 as the sandbox owner: the frame in a narrowed window, Escape, the find box, Try again, Refresh, the tab keys and the links. | Done 2026-12-05, with three defects fixed and checked again on 1.1.1, and the narrowed window, the find box and Try again left to the tests. |
| 24 | Retake the listing's screenshots from the sandbox, since the Summary now leads with the verdict band. | Done 2026-12-05: the Summary and the Bugs retaken from the dev copy 1.1.2 at 1,180 px, with the sign-off and criteria screenshots kept, since neither shows the name. |
| 25 | Publish the public 1.1.0, on my word. | Done 2026-12-05: version 1.1.0 is public and validated as Test Plan Overview, and the dev copy is uninstalled from the sandbox. |
| 26 | Send the Claude session that asked for the page the version and the commit. | Done 2026-12-05: sent version 1.1.0 and commit `befe9af`, the commit it was built from. |
| 27 | Act on the four findings of the review of 1.1.0: a test of Try again, a met criterion that repeats its rule, the Bug title on a narrow page and the find box losing its text, test-first. | Done 2026-12-05 in code, as version 1.1.1. |
| 28 | A live check of 1.1.1 on the dev copy shared with the sandbox, on my word. | Done 2026-12-05 on the dev copy 1.1.3: the first read, Refresh and the Bugs tables passed, while a plan switch, the find box and Try again were not checked live. |
| 29 | Publish the public 1.1.1, on my word. | Done 2026-12-05: version 1.1.1 is public and validated, and the dev copy is uninstalled from the sandbox. |
| 30 | Send the Claude session that asked for the page the version and the commit. | Done 2026-12-05: sent version 1.1.1 and commit `9e01352`, the commit it was built from. |
| 31 | Count the outcomes that wait for review, as decision 28 rules, test-first. | Done 2026-12-05 in code, as version 1.2.0. |
| 32 | Publish 1.2.0, on my word. | Done 2026-12-05: version 1.2.0 is public and validated, with no dev copy first, since the sandbox's plan has no comment that marks an outcome. |
| 33 | Send the Claude session that asked for the page the version and the commit. | Done 2026-12-05: sent version 1.2.0 and commit `e9741d2`, the commit it was built from. |
| 34 | Show and record the outcomes waiting for review at sign-off, as decision 29 rules, test-first. | Done 2026-12-06 in code, as version 1.3.0. |
| 35 | Publish 1.3.0, on my word. | Done 2026-12-06: version 1.3.0 is public and validated, with no dev copy first, since no sandbox outcome waits for review. |
| 36 | Send the Claude session that asked for the page the version and the commit. | Done 2026-12-06: sent version 1.3.0 and commit `96fa733`, the commit it was built from. |
| 37 | Count each point's latest result in each build, hide Builds and configurations when a plan has one of each, and count a Bug under a work item linked to the plan as found, as decisions 30 to 32 rule. | Done 2026-12-06 in code, as version 1.4.0. |
| 38 | Publish 1.4.0, on my word. | Done 2026-12-06: version 1.4.0 is public and validated, with no dev copy first, since the sandbox has no Bug under a linked work item. |
| 39 | Send the Claude sessions that asked for the change the version and the commit. | Done 2026-12-06: sent version 1.4.0 and commit `2472268`, the commit it was built from. |
| 40 | Retest by result, name the configurations in the Bugs view and list the outcomes waiting for review, as decisions 33 to 35 rule. | Done 2026-12-06 in code, as version 1.5.0. |
| 41 | Publish 1.5.0, on my word. | Done 2026-12-06: the public 1.5.0 was built from commit `81cbd60`. |
| 42 | Send the Claude sessions that asked for the change the version and the commit. | Done 2026-12-06 for the session that asked for the page, since the other session that asked was no longer running. |
| 43 | Apply the retest rule to the blocked list and show a plan set Inactive as Closed, as decisions 36 and 37 rule. | Done 2026-12-06 in code, as version 1.5.0. |
| 44 | Publish a dev copy of 1.5.0 to the sandbox and retake the Bugs listing screenshot from it. | Done 2026-12-06 in commit `81cbd60`. |
| 45 | Make the default exit criteria fail closed and let a Bug with no severity hold, as decision 39 rules, for P3-1. | Done 2026-12-07 in code, and checked live on plans 45, 66 and 95 on dev copy 2.1.1 on 2026-12-09. |
| 46 | Keep each change to the criteria and each sign-off on the record of the plan's work item, with storage as a cache that never decides the verdict, as decision 38 rules, for P5-1, P5-2, P5-5 and P5-8. | Done 2026-12-07 in code, and checked live for P5-1 and P5-2 on dev copy 2.1.1 on 2026-12-09. |
| 47 | Prove live that no stored document holds a name, a role or a note, by one read of each collection with the sandbox owner account, for P5-2. | Done 2026-12-09 for dev copy 2.1.1, which stores nothing, while what 1.5.0 and earlier stored waits on my choice. |
| 48 | Add a criterion that no outcome waits for review and put it in the defaults, as decision 39 rules, for P3-2. | Done 2026-12-08 in code, and checked live on plans 45 and 95 on dev copy 2.1.1 on 2026-12-09. |
| 49 | Mark an outcome that waits for review with a fixed marker in place of a match on free text, for P3-3. | In progress: since 2026-12-08 the phrase counts only in its exact sentence forms, and the fixed marker waits on my choice and the answer of both sessions that write it. |
| 50 | Ask for confirmation before a sign-off, and let a later entry on the record supersede or withdraw a sign-off, for P5-3. | Done 2026-12-08 in code, with the withdrawal form to reach both sessions that read entries before any publish, and checked live on plan 79 on dev copy 2.1.1 on 2026-12-09. |
| 51 | Release 1, with tasks 45 to 50: a dev copy, each repro of the review run again on the same sandbox items, release notes that name which plans may change verdict, then the public version, each publish on my word. | Done 2026-12-10: on my word public 2.1.0 was published from commit e028031, read back Valid, passed checkpoints 3 and 4, and was tagged v2.1.0. |
| 52 | Show each date in the viewer's own time zone, as rule 136 says, for P3-4. | Done 2026-12-08 in code, with Bug 83 and plan 119 checked live on dev copy 2.1.1 on 2026-12-09, and a plan whose dates were picked in its form still to check. |
| 53 | Retry a read that Azure DevOps throttles, as its Retry-After header asks, and bound the reads of results with a notice, for P4-1. | Done 2026-12-08 in code, with no bound by my ruling, and no read was throttled in the live check of plan 119 on dev copy 2.1.1, so the retry rests on its tests. |
| 54 | Cap each long list on the page, with a link to the rest, for P4-2. | Done 2026-12-08 in code, and checked live on plan 119 on dev copy 2.1.1 on 2026-12-09. |
| 55 | Pick the ready-for-retest state from the project's Bug states, default it from the Resolved category, and warn when a saved state matches none, for P2-1 and P3-7. | Done 2026-12-08 in code, and checked live on plans 66, 95 and 72 on dev copy 2.1.1 on 2026-12-09. |
| 56 | Name each Bug a read asked for and did not get, and list associated work items outside the Bug category with a note, for P3-9 and P3-5. | Done 2026-12-09 in code, after the live check on dev copy 2.1.1 missed Defect 76 on plan 72, and checked live there on dev copy 2.1.2 the same day, with the second account's check waiting on me. |
| 57 | Build the defaults with a lock, the waiver for a Bug closed without a fix and the warning for linked Bugs, as decision 40 rules, for P3-6, P3-8 and P5-4. | In progress: the warning for linked Bugs is done 2026-12-08 in code, and checked live on Bug B4 of plan 45 on dev copy 2.1.1 on 2026-12-09, while the lock waits on where an organization default lives and the waiver waits on me. |
| 58 | Type check, test and build every commit on GitHub, and tag each version with a release, for P8-1. | In progress: the workflow that type checks, tests, builds and packages each push to main and each pull request is done 2026-12-08 in code and first runs when I let the commits go up, while each version gets its tag at its release and branch protection waits on me. |
| 59 | Propose to me how to publish without the personal token, before it expires on 2027-01-03, for P8-2. | Chosen by me on 2026-12-08 as a Microsoft Entra token for my own account from Azure CLI, and changed by me on 2026-12-15 to a service principal in my own tenant, as decision 96 rules. |
| 60 | Fix each Low finding of the review of 2026-12-07, or put it to me. | In progress: since 2026-12-08, 22 of the 23 Lows it fixes are done in code, as the notes say, with the live checks on dev copy 2.1.1 in the notes of 2026-12-09 and the rest waiting on the next dev copy. |
| 61 | Release 2, with tasks 52 to 60, in the same steps as release 1, and then a brief for a fresh session to recheck both releases, which I run. | Open. |
| 62 | Let a project set one ready-for-retest state for each plan with no exit criteria of its own, as decision 42 rules. | Done 2026-12-08 in code and checked live on dev copy 2.1.0, while its release follows release 2. |
| 63 | Plan the report export, as decisions 43 and 44 rule. | Done 2026-12-10. |
| 64 | Write a zip file in the page, and from it an .xlsx workbook of sheets of rows, with no library and no formula, test-first. | Done 2026-12-10 in commit c7d64d4. |
| 65 | Build the workbook's sheets from the overview, as the Export section lists them, test-first. | Done 2026-12-10 in commit a20f045. |
| 66 | Write the Word report of every section from the overview, as the Export section rules, with no library, test-first. | Done 2026-12-10 in commits 6a4edc6, a33333d and 1d29d4e. |
| 67 | Add the two buttons beside Refresh, with the downloads and their file names, test-first. | Done 2026-12-10 in commit 635023e. |
| 68 | Describe the export in the listing and the README, with a screenshot from the sandbox. | Done 2026-12-10 in commits 2b9be38 and 512a77e. |
| 69 | Give me a prompt for the session that keeps my document toolkit, to rebuild the report from the workbook in my organization's brand and run my gate. | Done 2026-12-10 in chat. |
| 70 | Release 2.2.0 with tasks 64 to 68: a dev copy, a live check of both downloads in Chrome, Edge and Firefox, my check of the report in Word and of the workbook in Excel, then the public version, each publish on my word. | Done 2026-12-14 in public 2.3.0 with task 77, as decision 67 rules, after both files passed my check in Word and Excel. |
| 71 | Plan rounds, each case's results, a Bug's cases and the blocked list, as decisions 45 to 64 rule. | Done 2026-12-12. |
| 72 | Group runs into rounds by name or by the owner's round dates, and draw the Rounds section and the current round in the Summary, test-first. | Done 2026-12-12, and task 73 records the round dates it reads. |
| 73 | Record round dates as an entry in the Discussion of the plan's work item, with a form only the plan's owner sees, test-first. | Done 2026-12-12. |
| 74 | Split each case's runs by round, and open a case's row to list each of its results, test-first. | Done 2026-12-12. |
| 75 | Count a Bug's cases by each point's latest result, with its earlier failures now passing, test-first. | Done 2026-12-12. |
| 76 | Read what a blocked point waits on from its latest result, test-first. | Done 2026-12-12. |
| 77 | Release 2.3.0 with tasks 72 to 76: a dev copy on my word, a live check on a sandbox plan with two rounds, then the public version on my word. | Done 2026-12-14: on my word public 2.3.0 was published from commit 4ab630c, read back Valid, passed checkpoints 3 and 4, and was tagged v2.3.0. |
| 78 | Read a Bug or plan date stored at exactly midnight UTC as the calendar day it names, as decision 65 rules, test-first. | Done 2026-12-13, with Bug 53 on plan 45 checked live on dev copy 2.3.1. |
| 79 | Plan priority and one order, a reason for each point not run and the gap on each Bug, as decisions 68 to 88 rule. | Done 2026-12-13 on branch feature/2.4.0. |
| 80 | Read each Bug's priority, and order every list as the Orders section says, test-first, with the Rules and Sections it changes. | Done 2026-12-13 on branch feature/2.4.0. |
| 81 | Read the `Not run:` tags of each Test Case, and show the reasons in the Summary, in Outcomes and under each case not run, test-first. | Done 2026-12-14 on branch feature/2.4.0. |
| 82 | Read each Bug's Acceptance Criteria, and open a Bug's row to show its gap, test-first. | Done 2026-12-14 on branch feature/2.4.0. |
| 83 | Say in the privacy statement, the listing and the README that the page reads Tags, Priority and Acceptance Criteria. | Done 2026-12-14 on branch feature/2.4.0. |
| 84 | Release 2.4.0 with tasks 80 to 83: a dev copy above 2.3.1 on my word, a live check that the top row of each tab is the first thing to act on, on a sandbox plan whose cases carry tags and whose Bugs carry priorities and Acceptance Criteria written on my word, then the public version on my word. | Done 2026-12-15: on my word public 2.4.0 was published from commit bad3c5e under `--entra`, read back Valid, passed checkpoints 3 and 4, and was tagged v2.4.0. |
| 85 | Polish the words and layout of the report and the workbook for 2.3.0, as decisions 89 to 94 rule, test-first. | Done 2026-12-13 in commits 14d0e51, 37d3933, 9d540a3, d037be9 and ce40e2a, and both files passed my check in Word and Excel. |
| 86 | Let the publish script take a Microsoft Entra token from Azure CLI, as task 59 chose and decision 96 rules, test-first, for P8-2. | Done 2026-12-15 in commits bc44d77 and 4feee4a, and proved when dev copy 2.4.2 went out under `--entra` with the service principal's token and read back Valid. |
| 87 | Name the latest sign-off that stands under the verdict, as decision 97 rules, test-first. | Done 2026-12-15 in commit c072d92, and task 88 replaced it before any release. |
| 88 | Ask each sign-off for Go or No go, and show that decision in place of the page's own verdict, as decisions 98 to 100 rule, for the page, the printed sheet, the report and the workbook. | Done 2026-12-15 in code, passed a live check on dev copy 2.4.3 on 2026-12-20, and released in public 2.5.0 on 2026-12-23. |
| 89 | Say that a Bug does not meet the exit criteria, not that it holds the go-live, as decision 101 rules, on the page, the printed sheet, the report, the workbook and the listing, test-first. | Done 2026-12-16 in code, and released in public 2.5.0 on 2026-12-23. |
| 90 | Open the Bugs section with the totals of the Bugs, as decision 102 rules, in both views of the page and in the listing, test-first. | Done 2026-12-23 in code, and released in public 2.5.0 on 2026-12-23. |

## After 1.0.0

The review of 2026-12-04 suggested these, and decision 21 keeps them out of 1.0.0.

- A waiver per Bug, with its approver, reason and expiry, printed on the sign-off sheet.
- A sign-off marked void when the criteria or the counts change after it.
- Criteria per suite and per configuration, and "every Priority 1 case passes".
- A criterion for failed points with no linked Bug.
- Settings for the Bug type, the severity field and the link types.
- A dashboard widget, and one view across several plans.
- A pipeline check that refuses to deploy on No go.
- A forecast against the exit threshold, shown as a range, with the age of the Analytics data.
- "Since your last visit" in place of "since yesterday".
- A mark on each outcome that waits for review in the Outcomes tab, which decision 28 leaves to this work, while decision 35 adds only a filter for their cases.

## Open questions that only a live test answers

- How long a plan with many runs takes to load, since each run's results are a separate read.
- Who may write the extension's data storage in an organization, which Microsoft does not document.
- Whether printing from inside the hub's frame prints only the page, or the Azure DevOps frame around it as well.
- Whether the read of a run's results gives each result's tester and last updater.

## Progress notes

| Date | Note |
| --- | --- |
| 2026-12-03 | I asked for the extension after the Progress report did not show what the plan still needs. |
| 2026-12-03 | The hub target `ms.vss-test-web.test-hub-group` and the scopes `vso.test`, `vso.work` and `vso.analytics` were checked against Microsoft's docs before use. |
| 2026-12-03 | The repository builds, its type check passes and its 28 tests pass, for the data model and the go/no-go, each written before its code. |
| 2026-12-03 | The installed tfx adds a `galleryFlags` override to the manifest's list, while the key `public: false` removes the Public flag, so the publish script uses that key. |
| 2026-12-03 | The SDK's REST client asks for enums as numbers, so a test point's outcome arrives as a number and is read as one. |
| 2026-12-03 | Tasks 6 and 7 add the ranked Bugs, the retest queue, the blocked list, the trend and its forecast, and 51 tests pass. |
| 2026-12-03 | Tasks 8 and 9 add since yesterday, builds and configurations and the sign-off record, and 73 tests pass. |
| 2026-12-03 | An invented sample plan fills every section, for the preview and the drawing tests. |
| 2026-12-03 | Task 10 draws every section in both views, with the criteria editor and the sign-off sheet, and 137 tests pass. |
| 2026-12-03 | The preview showed that the page's colors must resolve where the theme variables are set, so a container that sets its own carries `po-theme`. |
| 2026-12-03 | Task 11 adds the adapter from Azure DevOps answers to the model and the hub glue, and 166 tests pass. |
| 2026-12-03 | A read the page can do without, such as the trend or yesterday's states, leaves a note on the page when it fails instead of stopping the page. |
| 2026-12-03 | The listing has its icon and overview, and its screenshots wait for the sandbox, because the rules allow no other source. |
| 2026-12-03 | The packaged .vsix holds only the page's files and carries the Public flag, and the private override removes it, checked in each manifest. |
| 2026-12-04 | A Chrome profile that also holds a work account loses the sandbox sign-in, so the live check runs in a profile signed in only as the sandbox owner. |
| 2026-12-04 | Creating a test plan needs Basic + Test Plans, while a Basic user still sees the Test Plans group and reads plans through REST. |
| 2026-12-04 | The sandbox owner holds Basic + Test Plans on a trial while the seed goes in, and goes back to Basic before the live check, so the check runs as a Basic viewer. |
| 2026-12-04 | A Bug of the Agile process has neither Target Date nor Due Date, so the sandbox project uses an inherited process whose Bug adds Target Date. |
| 2026-12-04 | An agentless pipeline in the sandbox gives the test runs two real builds. |
| 2026-12-04 | A test run made through REST with point ids, a build and associated Bugs sets the points' outcomes, so the seed needs no manual runner. |
| 2026-12-04 | The plan's own work item links only the work items linked to it, and none of its suites, so its Tasks come from those links alone. |
| 2026-12-04 | The plan's dates arrive at UTC midnight, and its form shows them in the user's Azure DevOps time zone rather than the browser's, so rounding to the nearest day holds. |
| 2026-12-04 | The publish token is a Marketplace Publish token for all accessible organizations that expires on 2027-01-03, and Microsoft stops such tokens on 2027-01-27. |
| 2026-12-04 | The Marketplace validated the first upload after tfx stopped waiting, so the share went out afterward with `tfx extension share`. |
| 2026-12-04 | The new navigation draws every extension's hub after the built-in pages of its group, whatever its `order`, so the page cannot sit beside Progress report. |
| 2026-12-04 | I dropped "beside Progress report" from decision 1 for that reason, and the README, the listing and this plan now say "in the Test Plans group". |
| 2026-12-04 | The Fluent icon name `TestPlan` draws an icon beside the hub's name. |
| 2026-12-04 | The hub's query value `planId` stays in the URL, and that URL opens the same plan. |
| 2026-12-04 | A data storage error reaches the page as a plain object that keeps its status and type key, so the page reads those rather than checking for an Error. |
| 2026-12-04 | A save over a stale etag fails with status 400 and `InvalidDocumentVersionException`, and a create over a saved document fails with 400 and `DocumentExistsException`. |
| 2026-12-04 | A save answers with each ISO time in the document turned into a Date, while a read answers with the saved string, so the sign-off reader takes both. |
| 2026-12-04 | The sandbox ran a new private version within minutes of its upload, with no reinstall. |
| 2026-12-04 | Version 0.1.2 shows each sign-off straight after a save, checked live, and the test sign-offs were then deleted from the sandbox. |
| 2026-12-04 | A review found that the default read Go on a plan with no point run, so I added "no point not run" to the default criteria. |
| 2026-12-04 | The page is tested only in Azure DevOps Services, so I limited the install target to it. |
| 2026-12-04 | I chose to record each sign-off and criteria change on the plan's work item, since extension data storage keeps no history and no per-document permission. |
| 2026-12-04 | A validate-only update showed that the plan's work item, of type Test Plan, takes a `System.History` entry with `op` as "add" or as the client's number 0, and its revision stayed at 1. |
| 2026-12-04 | The installed API client has no call that adds a work item comment, so the entry goes through `updateWorkItem` and `System.History`. |
| 2026-12-04 | I asked for 1.0.0 the same day, so the sandbox plan keeps one day of runs and its trend shows one day. |
| 2026-12-04 | I said yes to the private copy 0.1.3, its new scope, the public GitHub repository and the public listing once the live check passes. |
| 2026-12-04 | The sandbox listed version 0.1.3 as Pending review until its admin authorized the new scope, Work items (read and write). |
| 2026-12-04 | Saving the default criteria and signing off each added an entry to the Discussion of the plan's work item, by the signed-in user, worded as the tests expect. |
| 2026-12-04 | The Analytics read works from inside the hub, since the trend drew its one-day message rather than its failure note. |
| 2026-12-04 | The sandbox owner stayed on Basic + Test Plans for the live check, so a Basic user's sign-off is still unchecked. |
| 2026-12-04 | The print dialog was left untried, since it would stop the browser automation. |
| 2026-12-04 | The listing's screenshots come from the sandbox in the dark theme, with the owner's display name set to Sandbox Owner while they were taken and restored after. |
| 2026-12-04 | The Marketplace validated version 1.0.0 at 16:45:56 UTC, and the extension's flags read Public and Validated. |
| 2026-12-04 | I said yes to moving the sandbox owner back to Basic, and Organization settings then listed the owner as Basic. |
| 2026-12-04 | As a Basic user on version 1.0.0, the page drew every section and saved the exit criteria and a sign-off. |
| 2026-12-04 | Each of those saves added its entry to the Discussion of the plan's work item, so a Basic user needs no Test Plans access to sign off. |
| 2026-12-05 | A team's sprint plan showed fixes delivered as Bugs, which its cases test, holding the go-live as defects. |
| 2026-12-05 | A regression plan showed that a defect found in production, which its cases retest, has no result of any plan associated with it. |
| 2026-12-05 | So in 1.0.1 a Bug holds the go-live only when a result of this plan is associated with it, and the Bugs the cases test or relate to are listed apart as under test. |
| 2026-12-05 | Under that rule a Bug that a failed case only links does not hold the go-live, which the "no point fails" criterion covers. |
| 2026-12-05 | A roll-up run counts its results again in the Builds table and in each case's runs, but not in the outcomes or the go/no-go, which come from each point's latest outcome. |
| 2026-12-05 | A sign-off roll-up on a real plan held one result for every point the other runs ran, each with the latest real outcome. |
| 2026-12-05 | Its results carried earlier completed times than the real results on many points, and its run id was lower than some real runs. |
| 2026-12-05 | So neither time nor run id tells a roll-up apart, and the rule goes by what a run holds rather than when it ran. |
| 2026-12-05 | I chose to fix the roll-up before 1.0.1 ships, and the rule under Rules leaves it out. |
| 2026-12-05 | 198 tests pass, and breaking any one clause of the rule fails at least one of them. |
| 2026-12-05 | `npm run plan-check` reads a plan by REST and prints what the page counts, as ids and counts only, so a plan elsewhere can be checked without the page installed. |
| 2026-12-05 | The plan check prints each run's test, and on the sandbox plan, which has one run, it sets nothing aside. |
| 2026-12-05 | On the real plan, the plan check of the fix set the roll-up aside, counted every other run and left the Bugs and the verdict as they were. |
| 2026-12-05 | A separate recount of that plan's results, less the roll-up, matched the new Builds table exactly. |
| 2026-12-05 | Every run on that plan has no build, so the build clause of the rule is checked only by the tests. |
| 2026-12-05 | I said yes to the public 1.0.1, and the Marketplace validated it at 23:10:36 UTC with the extension's flags Public and Validated. |
| 2026-12-05 | The Claude session that asked for the page reviewed 1.0.1 on two real plans and sent 32 items on presentation, usability and robustness. |
| 2026-12-05 | Every number on both plans matched the plan check, so no item changes a count. |
| 2026-12-05 | I ruled that all 32 items stand, that a description holds only fixed context, and that a case left out by decision is marked Not applicable. |
| 2026-12-05 | A plan of 1,200 points and 73,200 results took 11.7 seconds to work out and draw, and indexing the results by point brought it to about 135 ms. |
| 2026-12-05 | The SDK's resize sends the page's scroll width, which never falls below the frame's own, so the page no longer calls it and fills the frame the host gives it. |
| 2026-12-05 | Whether the frame keeps a fit height without resize, in a wide and a narrowed window, waits on the live check of task 23. |
| 2026-12-05 | A read of the whole plan stopped at 120 seconds even while answers kept coming, so it now stops only after 60 seconds with no answer. |
| 2026-12-05 | A plan with no point that applies read Go, because every criterion was met by nothing, and it now reads No go. |
| 2026-12-05 | The page now draws in three type sizes, 24, 16 and 13 px, set once as tokens. |
| 2026-12-05 | The trend chart names each line at its end, and the Bugs badge shows a warning sign as well as red, so no outcome is told by color alone. |
| 2026-12-05 | Audits of the preview in Chrome from 1,280 to 768 px found every control named and every text at its contrast ratio. |
| 2026-12-05 | Audits from 1,280 to 512 px found every control reached by Tab with a visible focus ring, and no sideways scroll on the page. |
| 2026-12-05 | The listing's screenshots still show the layout of 1.0.1, so new ones wait on the sandbox copy. |
| 2026-12-05 | The live check of the dev copy 1.1.0 passed the verdict band, the criteria, What is needed, About this plan, the tab keys, the Bugs badge, the trend's line names, the links, Refresh and Since yesterday. |
| 2026-12-05 | It found three defects: the legend rounded a share up while the pass line rounded down, Escape did nothing on a form just opened, and As of and Since yesterday each took their own time. |
| 2026-12-05 | The legend now rounds down as the pass line does, and a share below 1% reads "<1%" rather than "0%". |
| 2026-12-05 | The criteria form now opens on its first field, and Escape closes it wherever the focus is. |
| 2026-12-05 | One time now serves the whole read, so As of and the start of Since yesterday agree to the minute. |
| 2026-12-05 | The narrowed window, the find box and Try again were not checked live, so the preview audits and the tests stand in for them. |
| 2026-12-05 | All three fixes passed live on the dev copy 1.1.1. |
| 2026-12-05 | I renamed the extension and its hub Test Plan Overview in decision 27, and the dev copy 1.1.2 shows the new name in the nav and the heading. |
| 2026-12-05 | The Summary and the Bugs screenshots were retaken at 1,180 px, so the Marketplace shows them at their own size. |
| 2026-12-05 | The sandbox owner's display name read Sandbox Owner for the screenshots and was then put back. |
| 2026-12-05 | The public 1.1.0 was built from commit `befe9af`, and the Marketplace validated it at 04:06:08 UTC on 2026-12-06 with the extension's flags Public and Validated. |
| 2026-12-05 | The sandbox took 1.1.0 as an update with the same three scopes as 1.0.1, and its hub draws the sample plan under the new name. |
| 2026-12-05 | The dev copy is uninstalled from the sandbox, so its nav shows one Test Plan Overview. |
| 2026-12-05 | The Claude session that asked for the page sent four findings on 1.1.0, and all four ship in 1.1.1. |
| 2026-12-05 | A criterion met at none repeated its rule as its result, as in "Every point has run." twice, so the result now says how many points apply, and the same held for failed and blocked points. |
| 2026-12-05 | The box that finds a plan lost its text at each new drawing, so the page now keeps the text, the count and the narrowed picker. |
| 2026-12-05 | The read of a plan moved from the hub to `src/loading.ts`, so the tests now cover Try again, though the click that calls it still has no test, since the tests have no DOM. |
| 2026-12-05 | A Bug's title now keeps 12em and its cases 10em, so at 800 px the title widens from 145 to 174 px with nothing scrolling, and at 640 px from 66 to 168 px with the table scrolling in its box. |
| 2026-12-05 | The live check of the dev copy 1.1.3 passed the first read, Refresh and the Bugs tables, with no error in the host page's console. |
| 2026-12-05 | With the hub near 775 and 630 px wide, a Bug's title kept about 170 and 165 px on two lines, and at 630 px the tables scrolled in their own boxes. |
| 2026-12-05 | The sandbox holds one plan, so a plan switch and the find box, which shows from 12 plans, were not checked live, and the tests stand in for them. |
| 2026-12-05 | Try again was not forced live, so the tests of `src/loading.ts` stand in for it. |
| 2026-12-05 | The public 1.1.1 was built from commit `9e01352`, and the Marketplace validated it at 04:54:14 UTC on 2026-12-06 with the extension's flags Public and Validated. |
| 2026-12-05 | The sandbox took 1.1.1 as an update with the same three scopes, its hub draws the sample plan, and the dev copy is uninstalled, so its nav shows one Test Plan Overview. |
| 2026-12-05 | The session that asked for the page checked 1.1.1 live in its own organization, where a plan switch, the find box through a new drawing and Refresh, a criterion met at none and the Bugs table at 640 px all passed. |
| 2026-12-05 | Try again still has no live check, since no read has failed. |
| 2026-12-05 | A comment marks its outcome as waiting for review by the rule the session that asked for the page gave, read in its order: three rules that mark it, then two that clear it, then "pending my review" in any case. |
| 2026-12-05 | The count reads each point's latest result without roll-up runs, so a roll-up with an empty comment does not hide the mark, and the blocked list now reads the same latest result. |
| 2026-12-05 | The version is 1.2.0 rather than 1.1.2, since the count is a new feature. |
| 2026-12-05 | The sandbox's plan has no comment that marks an outcome, so a live check there shows only that no line appears. |
| 2026-12-05 | The public 1.2.0 was built from commit `e9741d2`, and the Marketplace validated it at 05:50:52 UTC on 2026-12-06 with the extension's flags Public and Validated. |
| 2026-12-05 | The line has no live check yet, and the session that asked for the page checks it in its own organization, where outcomes do wait for review. |
| 2026-12-06 | The session that asked for the page checked 1.2.0 live in its own organization on two plans, where the line matched its own count and the pass line stayed as before, while the print sheet was not checked. |
| 2026-12-06 | That check found the gap decision 29 closes: a sign-off recorded the verdict and the counts, but not the outcomes waiting for review. |
| 2026-12-06 | The verdict reads only the plan's criteria, so neither the count nor a sign-off changes it. |
| 2026-12-06 | The table shows its Waiting for review column only when a sign-off recorded an outcome waiting, and a sign-off saved before 1.3.0 reads Not recorded there. |
| 2026-12-06 | Adding a sign-off keeps each saved one as it was stored, so a page older than 1.3.0 that adds one does not drop the count from the others. |
| 2026-12-06 | The sandbox's sign-offs were all saved before 1.3.0 and none of its outcomes waits for review, so its page shows no new column and the listing screenshots stay true. |
| 2026-12-06 | The public 1.3.0 was built from commit `96fa733`, and the Marketplace validated it at 06:25:00 UTC on 2026-12-06 with the extension's flags Public and Validated. |
| 2026-12-06 | The new sign-off items have no live check, since a check that records a sign-off waits for my word. |
| 2026-12-06 | The session that asked for the page checked 1.3.0 live in its own organization on one plan with nothing recorded, where the form's sentence and its line above Sign off matched the pass bar and its own count. |
| 2026-12-06 | The print sheet has no live check, and the preview printed at a Letter page's width shows its Waiting for review column with no overflow. |
| 2026-12-06 | The page reads the work items linked to the plan with their links, in parallel with the cases, and only a child of a type in the Bug category counts, so a Task under a linked story adds nothing. |
| 2026-12-06 | Another Claude session found that the Parent rule adds no Bug to a plan in its own organization whose linked work items have only Tasks as children. |
| 2026-12-06 | A viewer on Builds and configurations who opens a plan with one build and one configuration lands on the Summary, and the arrow keys skip the hidden tab. |
| 2026-12-06 | The sandbox's plan has two configurations, so its page still shows Builds and configurations and that listing screenshot stays true. |
| 2026-12-06 | The Parent rule has no live check yet, since a check needs a Bug filed under a work item linked to a plan. |
| 2026-12-06 | The public 1.4.0 was built from commit `2472268`, and the Marketplace validated it at 07:02:13 UTC on 2026-12-06 with the extension's flags Public and Validated. |
| 2026-12-06 | The session that asked for the page checked 1.4.0 live in its own organization on one plan, where the Bugs that hold the go-live matched its own query of the plan's blockers and each named the story it sits under. |
| 2026-12-06 | On that plan the points, the count waiting for review and the verdict stayed as before and matched its own reads, while the print sheet was not checked. |
| 2026-12-06 | That plan's run count is a round number, so the session paged past it and found no more runs, and the read cuts nothing off. |
| 2026-12-06 | Another Claude session checked 1.4.0 live in its own organization on a plan with one build and one configuration, where the tab list had no Builds and configurations tab. |
| 2026-12-06 | On that plan no linked work item has a child Bug, so the Parent rule added nothing, left out the children of other types and showed no Under line, while the Bugs and the outcomes stayed as before. |
| 2026-12-06 | The session that asked for the page found two gaps on an invented plan: the Bugs view named no configuration, and the retest queue listed every point of a Bug's case, which decisions 33 and 34 close. |
| 2026-12-06 | The blocked list still matches an open Bug to every point of its case, so a blocked point can wait on a Bug that the retest queue no longer lists for it. |
| 2026-12-06 | The sign-off form keeps the rule after the review line, while the sign-off sheet and the Discussion entry keep the line without it. |
| 2026-12-06 | The sign-offs table shows only the number waiting, so a sign-off saved before 1.5.0 reads the same under the new words. |
| 2026-12-06 | In the preview, the band lists the waiting cases at 360 and 1280 pixels wide with no overflow, and both page audits find no problems. |
| 2026-12-06 | The sandbox's plan has two configurations, so the Bugs listing screenshot may show a configuration after each case once 1.5.0 is live and may need a retake. |
| 2026-12-06 | None of the 1.5.0 changes has a live check yet. |
| 2026-12-06 | Decision 36 closes the blocked-list gap, so the sample's blocked Edge point, whose case's Bug was found on Chrome, now says that no open Bug or comment says what it waits on. |
| 2026-12-06 | The Closed band reads the state of the plan Azure DevOps returns, and a plan closed before its end date says only "Closed", since the page cannot tell the day it closed. |
| 2026-12-06 | The sign-off form still records the computed verdict for a closed plan, since which sign-off is the one of record stays undecided. |
| 2026-12-06 | In the preview, a closed sample plan draws its band in gray at 360 and 1280 pixels wide in both themes, and both page audits find no problems on the open sample. |
| 2026-12-06 | 324 tests pass. |
| 2026-12-06 | The public 1.5.0 was built from commit `81cbd60`, and the Marketplace validated it at 01:48:52 UTC on 2026-12-07 with the extension's flags Public and Validated. |
| 2026-12-06 | Chrome's shared token store kept serving the work account in the sandbox, so the Bugs screenshot came from a throwaway Chrome window with its own empty profile, deleted after. |
| 2026-12-06 | The retaken Bugs screenshot shows each case with the configuration it ran on, Sandbox Owner as the assignee and only the sandbox's sample data. |
| 2026-12-06 | The dev copy is uninstalled from the sandbox, whose public copy took 1.5.0 at 7:48 PM CST, so its nav shows one Test Plan Overview. |
| 2026-12-06 | The session that asked for the page checked 1.5.0 live in its own organization, read only, after the organization had taken the update on its own. |
| 2026-12-06 | There the Bugs view named a case's configuration on a plan with several configurations and not on a plan with one, as `src/render.ts` intends. |
| 2026-12-06 | The review line's count matched the cases that the Outcomes filter Waiting for review shows, and plans with no outcome waiting showed no line, as `src/review.ts` intends. |
| 2026-12-06 | A plan set Inactive showed Closed with its end date, and an active plan past its end kept its verdict with the days past end. |
| 2026-12-06 | The retest queue's match and the blocked list's rule have no live check, since no Bug there was Resolved and no point was blocked. |
| 2026-12-06 | Loading two of its plans logged two 404 errors each for a resource that check did not name, so whether the page or Azure DevOps asked for it is still open. |
| 2026-12-06 | Each load reads two saved documents for the plan, its exit criteria in `plan-settings` and its sign-offs in `plan-signoffs`, and `src/hub.ts` reads a 404 for either as nothing saved yet. |
| 2026-12-06 | A plan with neither document saved would log one 404 for each read, two in all, so that is the probable cause, which the failing address would confirm, and the page needs no change for it. |
| 2026-12-07 | Tasks 45 to 61 act on each finding of the review of 2026-12-07, in two releases, with each fix proven by a unit test and a live check in the sandbox. |
| 2026-12-07 | A finding I accept in place of a fix is recorded here in my own words. |
| 2026-12-07 | In the sample plan, Bug 205 has no severity and now holds the go-live, so the listing screenshots and the words about the defaults change with release 1. |
| 2026-12-07 | A Bug criterion saved before 2.0 keeps holding only Bugs with a severity, so only a plan with no saved criteria can turn from Go to No go on upgrade, as decision 39 says. |
| 2026-12-07 | Task 46 is built: the page reads each plan's criteria and sign-offs only from the entries on the plan's work item, and each sign-off names the account that made its entry. |
| 2026-12-07 | As built, the page writes nothing to extension storage for a plan and reads it only to name a stored document that no entry backs, which is stricter than the cache decision 38 allows, so I confirm it or override it. |
| 2026-12-07 | `npm run plan-check` now reads a plan's criteria from the record of its work item, as the page does, and no longer needs read access to extension data. |
| 2026-12-07 | Task 46's live checks wait on the release 1 dev copy: the entries survive the Discussion's cleaning of HTML, Azure DevOps refuses a stale entry, and the stored documents of plan 79 show only as not on the record. |
| 2026-12-08 | Task 48 is built: the defaults gain a fifth criterion, that no outcome waits for review, and a team can add it with any limit. |
| 2026-12-08 | The criterion counts with the rule of the review line, so under the defaults it holds the verdict whenever the band says an outcome is provisional. |
| 2026-12-08 | A plan with no saved criteria and an outcome waiting for review turns from Go to No go on upgrade, so the release notes name it with the plans of task 45. |
| 2026-12-08 | The README and the listing still named the two defaults of 1.x after task 45, and now name the defaults of 2.0. |
| 2026-12-08 | Task 49's first step is built: "pending my review" counts only in its three sentence forms, so a comment that denies or clears review is never provisional. |
| 2026-12-08 | The two rules that cleared a comment only ever stopped the match in any case, so with that match gone they are gone too. |
| 2026-12-08 | A table of 31 comments pins the rule, and the test that matched the phrase in any case is gone. |
| 2026-12-08 | The sample plan's third waiting comment now uses the first-sentence form, so its count stays 3 of 12. |
| 2026-12-08 | A sync run comment that puts the phrase in a later sentence of its own would stop counting, so both sessions that write it confirm their forms before release 1 is published. |
| 2026-12-08 | Task 52 is built: each date is the day the viewer's time zone gives, and names that zone as each time already did. |
| 2026-12-08 | The note of 2026-12-04 that rounding to the nearest day holds was wrong, since a date picked at noon in CST is past noon in UTC and rounded to the next day. |
| 2026-12-08 | Microsoft's docs say Analytics counts days in the organization's time zone and most of Azure DevOps shows dates in the profile's, so the trend names the organization's zone, and the profile's zone goes to me as a choice. |
| 2026-12-08 | Tests read days from 12 hours behind UTC to 14 hours ahead, and the whole suite passes with the machine set to UTC, CST, Auckland, Kolkata and 12 hours behind UTC. |
| 2026-12-08 | A comment that says "pending my review" in a form that does not count leaves its outcome out of the count, so the band, the sign-off form and the printed sheet now say how many there are, for a person to read. |
| 2026-12-08 | The note changes no verdict and no sign-off entry, and the toolkit's guard now tells a writer to put "Pending my review." as the sentence after the outcome, a form that counts. |
| 2026-12-08 | Task 53's first step is built: every request of the page waits as long as Azure DevOps asks, even after a good answer, and a refused request goes again up to five times. |
| 2026-12-08 | A refusal that names no wait backs off 1, 2, 4, 8 and 16 seconds, no single wait passes five minutes, and a wait counts as an answer for the 60-second guard. |
| 2026-12-08 | A write goes again only after too many requests, since Azure DevOps did not act on it, while a read also goes again when the service is unavailable. |
| 2026-12-08 | Whether Azure DevOps lets the page read Retry-After from its own origin is a live check on the dev copy, and without the header a refusal still backs off. |
| 2026-12-08 | The same live check looks for the header that lets the page read a throttled answer at all, since without it the refusal reaches the page as a failed request and does not go again. |
| 2026-12-08 | I ruled that the page reads every result with no bound, now that a throttled read goes again, so the bound half of P4-1 is accepted and not built. |
| 2026-12-08 | A date written at midnight UTC reads as the day before for a viewer west of UTC, and the toolkit writes Bug and plan dates that way. |
| 2026-12-08 | I ruled that the page keeps the viewer's zone, and the dev copy compares one such Bug with its work item form under a Central profile, so a form that shows another day comes back to me. |
| 2026-12-08 | A plan with hundreds of Bugs, blocked cases or changes drew every one in the band, in Since yesterday and on the printed sheet. |
| 2026-12-08 | The band now shows 10 of each list with a button to the section that has them all, Since yesterday shows 100 rows of each table with a button for the rest, and the sheet lists 20 Bugs and counts the others. |
| 2026-12-08 | Task 50 is built: Sign off shows what its entry will record before it records it, and each person can withdraw their own sign-off with a reason. |
| 2026-12-08 | A sign-off or a withdrawal changes only the sign-off that stands for the account id Azure DevOps wrote on its revision. |
| 2026-12-08 | A withdrawal entry never matches the opening of a sign-off entry, so a reader that looks for a Go never takes it for one. |
| 2026-12-08 | For L2, each sign-off keeps its account's id and sign-in name, and the table shows the sign-in name under a name two accounts share. |
| 2026-12-08 | For L4, the page reads each entry from the revision that added it, and the live check on plan 79 tests that a later edit or delete of the comment leaves the record as it was. |
| 2026-12-08 | Task 55 is built: until the record names criteria, the retest state is the first state in the Resolved category of the project's Bug types, its default Bug type first. |
| 2026-12-08 | A Scrum or Basic project has no state in that category, so its default names none, the retest queue says why it stays empty, and the editor asks for a state. |
| 2026-12-08 | When the page reads every state of the Bug types, the editor offers only those, refuses a state none of them has, and saves the project's spelling. |
| 2026-12-08 | The retest queue says why it stays empty when the saved state is none of the project's Bug states, in its section and in the band. |
| 2026-12-08 | When the page cannot read every Bug type's states, it keeps Resolved as the default and the typed field, and warns of nothing, since it cannot tell. |
| 2026-12-08 | An Agile or CMMI project keeps Resolved and the criteria entry keeps its form, so only the default of a project with no Resolved state changes, and both sessions hear of it before a publish. |
| 2026-12-08 | Task 56 is built: the band, the printed sheet and the check before a sign-off name each work item the plan names that the page could not read. |
| 2026-12-08 | Such an item may be deleted or hidden from the viewer's account, and another account may see a different verdict, so the page says so. |
| 2026-12-08 | An item the page could not read does not hold the verdict, since a deleted one would then hold it for good, so whether it should goes to me. |
| 2026-12-08 | The Bugs section now lists each work item a result of the plan names whose type is outside the project's Bug category, with its type, state and cases. |
| 2026-12-08 | None of those items holds the go-live, and the list says so. |
| 2026-12-08 | P3-5 also suggests that a team add types to what counts as a Bug, which is not built and goes to me as a choice. |
| 2026-12-08 | Plan-check prints both lists by id and type, so the live check compares the page with what REST returns. |
| 2026-12-08 | Task 57's warning is built: the band warns of each Bug under test that would hold the go-live and that a case with a failed point tests. |
| 2026-12-08 | Tests and Tested By are the two ends of one link, so the warning takes either, while a case that only relates to a Bug does not say it tests it. |
| 2026-12-08 | The warning changes no verdict, and it says to associate the Bug with a failed result to count it. |
| 2026-12-08 | The check before a sign-off and the printed sheet carry the same words, since a sign-off is where the risk matters. |
| 2026-12-08 | The waiver needs a rule for which states close a Bug without a fix and a new entry form, so it goes to me before it is built. |
| 2026-12-08 | The workflow pins each action to a commit, reads the repository with no write permission and keeps no credential after checkout. |
| 2026-12-08 | The workflow never publishes, so the publish token never reaches GitHub. |
| 2026-12-08 | Its steps passed on a fresh clone in a Linux container with Node 24, with 483 tests and a package of version 1.5.0. |
| 2026-12-08 | A pushed tag is public, so each version's tag goes up with its release on my word. |
| 2026-12-08 | Of the 26 Lows left after P5-5 and P5-8, P6-4 is my call, I apply P8-4 and P8-7 waits on me, so task 60 fixes the other 23. |
| 2026-12-08 | The printed sheet names the plan's id, project and organization, for P7-3. |
| 2026-12-08 | On a plan with no point that applies, the run row says nothing has run and is not met, as the pass rate is not, for P3-16. |
| 2026-12-08 | A script or a style in a description that never closes now loses only its tag, and the sanitizer searches for each missing close once, so the pass stays straight, for P5-7. |
| 2026-12-08 | The verdict is a heading, and a region outside the page says the new verdict when a drawing of the same plan changes it, as after Refresh, for P6-1. |
| 2026-12-08 | In the light theme, blocked and not applicable are darker, so each outcome color reaches 3 to 1 on the page, not run is darker to stay apart from not applicable, and the chip of days past end keeps its own amber, for P6-2. |
| 2026-12-08 | In Windows high contrast, each part of a bar, each legend swatch and each icon keeps its outcome's color, in colors that read at 3 to 1 or more on a black or a white page, and the chip of days past end takes a border, for P6-3. |
| 2026-12-08 | Chrome with forced colors emulated showed the legend swatches gone and the chip unframed before P6-3, and both back after it. |
| 2026-12-08 | A link whose planId is not a plan id, such as abc, -5 or 22.5, now opens the plan changed last with a note above it that names the value, for P7-1. |
| 2026-12-08 | In the tab view, the tab now goes in the URL's hash, so a reload and a shared link open it, and back and forward step through the tabs picked, while a move with the arrow keys only replaces the entry, for P7-2. |
| 2026-12-08 | A project with no test plans now links to Test Plans, where a plan is made, for P7-4. |
| 2026-12-08 | The link uses the Test Plans route that the page already uses for a plan, and the next dev copy checks where it lands in a project with no plans. |
| 2026-12-08 | Under the pass bar, a line now says the rate counts the points not run while the Progress report in Test Plans counts only the points that ran, with no line when every point has run, for P3-10. |
| 2026-12-08 | The pass line keeps its words, since each sign-off entry carries it. |
| 2026-12-08 | An outcome counted as failed that is not Failed, such as Inconclusive, now keeps its own name in the retest queue, the outcomes waiting for review and Since yesterday, while the counts still sort it as failed, for P3-12. |
| 2026-12-08 | The case table still shows each case's worst outcome of the five, since one case can hold points with different outcomes. |
| 2026-12-08 | The page now names each Bug by its own work item type, such as Issue 68 in a Basic project, in the verdict band, What is needed and the sign-off sheet, for P3-13. |
| 2026-12-08 | The column heads still say Bug, since the Bug category names the column whatever types it holds. |
| 2026-12-08 | The Bugs tab now counts the Bugs that hold the go-live when any does, beside its warning sign, and names the open Bugs found in its words, for P3-14. |
| 2026-12-08 | When no Bug holds, the tab still counts the open Bugs found, without the warning sign. |
| 2026-12-08 | A Bug from another project now takes the state category its own project gives it, read once for each project and Bug type, for P3-15. |
| 2026-12-08 | When the page cannot read a type's states in that project, it guesses the category from the state's name, as before. |
| 2026-12-08 | Whether a work item is a Bug still follows the Bug category of the plan's own project. |
| 2026-12-08 | The plan picker now opens a plan its keys reach only after a pause of 700 ms or on Enter, while a plan picked from the open list opens at once, for P4-3. |
| 2026-12-08 | The live check of P4-3 must confirm in Edge, Chrome and Firefox that the picker's change event follows the key that moved it, since the page tells a key step from a pick by that order. |
| 2026-12-08 | The hub page now sets a content security policy that runs only the extension's own script and talks only to Azure DevOps hosts, for P5-6. |
| 2026-12-08 | The policy allows inline style, since the SDK writes the theme's colors into a style element of its own. |
| 2026-12-08 | The live check of P5-6 must show no policy report in the console while the page reads a plan, its trend and its record, follows a theme change and records a sign-off. |
| 2026-12-08 | The package now ships THIRD-PARTY-NOTICES.txt with the MIT notices of the three packages the script includes, and a test fails when a runtime package lacks its notice, for P8-6. |
| 2026-12-08 | The listing now says that Azure DevOps grants the scope Work items (read and write) for every work item the viewer can edit, beside what the extension writes with it, for P2-2. |
| 2026-12-08 | The listing now says near its top that the extension runs on Azure DevOps Services only, as decision 19 chose, for P8-8. |
| 2026-12-08 | The repository now holds PRIVACY.md, which says what the extension reads, stores and sends, and the manifest and the listing link it, for P8-3. |
| 2026-12-08 | The privacy link resolves only once main reaches GitHub, so main goes up before the next public publish, and I review the statement first. |
| 2026-12-08 | The hub's entry now draws the Fluent icon CheckList in place of TestPlan, which the built-in Test plans entry also draws, for P2-3. |
| 2026-12-08 | The live check of P2-3 must show that CheckList draws in the Test Plans navigation and differs from each built-in entry's icon there. |
| 2026-12-08 | I chose Option A for P3-11: a run whose name starts with Roll-up counts as a roll-up, and its comments stay out of the blocked list. |
| 2026-12-08 | Such a run is set aside only when another run has a result for each of its points, so the name never hides a point's only result or its review mark. |
| 2026-12-08 | The page, the listing and the plan check now read each run's name, and the Builds section says how a run counts as a roll-up. |
| 2026-12-08 | The live check of P3-11 must rename run 8 on plan 45 in rv-agile to start with Roll-up and show that the blocked list no longer waits on its comment. |
| 2026-12-08 | The page lists runs without their details, and no source shows that list carries each run's name, so the page also takes the name each result gives its run. |
| 2026-12-08 | If run 8 is still counted after the rename, the live check reads both the run list and run 8's results for the name. |
| 2026-12-08 | The roll-up name is a new form a team writes, so it goes to both toolkit sessions with the version before the publish that carries it. |
| 2026-12-08 | Tests alone cover these, so release 1's live check should add them, with the second account where it helps. |
| 2026-12-08 | The retest queue match needs a Bug set to Resolved on a plan with failed points. |
| 2026-12-08 | The blocked list rule needs a point marked Blocked whose case has an open Bug. |
| 2026-12-08 | A Bug counted under a work item linked to the plan needs a Bug filed as a child of such a work item. |
| 2026-12-08 | Try again after a failed read needs a read that fails, such as one made offline during a load. |
| 2026-12-08 | The print sheet needs a check of whether printing from the hub's frame also prints the Azure DevOps frame around it, and that check waits on me, since I press Print. |
| 2026-12-08 | Recording a sign-off since 1.3.0 waits on my word, and load time needs a plan with many runs. |
| 2026-12-08 | The live check of the two 404 errors should note the path of each in the Network tab on a plan with nothing saved, such as plan 66. |
| 2026-12-08 | Microsoft's page on personal access tokens, updated 2026-11-03, says every global token stops working on 2027-01-27, while an older line on the same page still says 2026-12-01. |
| 2026-12-08 | No Microsoft source exempts a Marketplace publish token made for all organizations, so the publish token likely stops on 2027-01-27 if it has not expired first. |
| 2026-12-08 | Microsoft's page on publishing from the command line, updated 2026-11-03, shows tfx publishing with a Microsoft Entra token in place of the personal token. |
| 2026-12-08 | The same page lets a service principal publish once it is a member of the publisher, and the service principal must live in the tenant connected to the organization. |
| 2026-12-08 | Marketplace Trusted Publishing, announced 2026-10-28, names VS Code and Visual Studio extensions and not Azure DevOps extensions, so it waits until Microsoft says it covers them. |
| 2026-12-08 | Azure CLI is not installed on the machine that publishes, so the proposal needs me to install it and sign in, and a dev copy publish proves it before the token expires. |
| 2026-12-08 | I chose Option A for R-1: when the page cannot read the record or its latest change to the exit criteria, it shows no verdict instead of judging by the defaults. |
| 2026-12-08 | The band then says why in place of the criteria, the Sign-off section records no sign-off, the printed sheet says No verdict, and the plan check prints none. |
| 2026-12-08 | A viewer can still withdraw their own sign-off while no verdict shows, and a save of the criteria brings the verdict back. |
| 2026-12-08 | While no verdict shows, the Bugs section still ranks which Bugs hold by the defaults, and whether it should is my call. |
| 2026-12-08 | The live check of R-1 runs the review's steps on an rv-* plan and shows no verdict until the criteria are saved again. |
| 2026-12-08 | I chose Option 1 for R-2 and R-3: the page and the plan check read each entry from the comments of the plan's work item, by the account Azure DevOps names for each comment. |
| 2026-12-08 | The page orders the entries by comment id and no longer reads the work item's revisions, which replaces the L4 note above. |
| 2026-12-08 | A sign-off or withdrawal with no account id counts for nothing, and the page says so. |
| 2026-12-08 | A change to the criteria with no account id cannot be read, so the page names it and shows no verdict until the criteria are saved again. |
| 2026-12-08 | An entry whose comment was edited or deleted since counts as first written, and the page names who changed it and when, in its notes and beside the sign-off. |
| 2026-12-08 | A sign-off whose comment was deleted still stands until its author withdraws it through the page. |
| 2026-12-08 | When the record cannot be read again after a save, the page shows it as a record it could not read, in place of adding the entry it just wrote. |
| 2026-12-08 | A comment first written empty is never an entry, and a comment in Markdown is read by its source, so editing either no longer stops the page reading the record. |
| 2026-12-08 | The page reads each comment by the text its author wrote, whatever its format, so an entry switched to Markdown since still counts as first written, with its note. |
| 2026-12-08 | A read-only check on work item 837 in rv-agile showed that comment ids grow with each comment, and that each comment's time matches the revision that added it. |
| 2026-12-08 | The same check read the first version of an edited and deleted comment from its versions, and the work item's revision number with only its id asked for. |
| 2026-12-08 | A work item with no comments gives an empty list of comments with a count of 0. |
| 2026-12-08 | On dev copy 2.0.2, a sign-off on plan 45 in rv-agile showed in the page at once and again after Refresh. |
| 2026-12-08 | The comments of the plan's work item held it at once, as version 1, made by the sandbox owner's account. |
| 2026-12-08 | Its withdrawal showed and read back the same way, so plan 45 again has no sign-off that stands. |
| 2026-12-08 | A comment deleted without an edit, on new Task 838 in rv-agile, kept its first version unmarked and with its text, and gained a version marked deleted. |
| 2026-12-08 | The page therefore reads such a comment as first written, as it reads an edited one. |
| 2026-12-08 | A team asked for a project-wide ready-for-retest state, so that no plan owner has to set the same state by hand in each plan. |
| 2026-12-08 | I chose "Recorded, no new scope" for it, decision 42, so it has no lock that only an administrator can save. |
| 2026-12-08 | The project's retest default adds no scope, so an organization takes the update with no administrator step. |
| 2026-12-08 | A plan with exit criteria of its own keeps its own state, so no plan that saved one by hand changes. |
| 2026-12-08 | The entry and its checks live in `src/retestDefault.ts`, written for the record reader that reads entries by comment id. |
| 2026-12-08 | An audit found that anyone could set a pointer in extension storage back to an older entry and leave no entry behind, so the latest default entry on any plan of the project decides in its place. |
| 2026-12-08 | The page finds that entry with a work item query on `System.History`, which needs no new scope. |
| 2026-12-08 | The hub reads and saves the default, and the release follows release 2. |
| 2026-12-08 | Its live check saves a default on one sandbox plan, opens a second plan with no criteria, and sees the retest queue follow the default once the search finds the entry. |
| 2026-12-08 | The same check measures how long the search takes to find a new entry. |
| 2026-12-08 | The same check edits the latest default entry so it drops the words the search looks for, then deletes it, and sees whether the search still finds its plan. |
| 2026-12-08 | If the search does not, other plans fall back to the latest entry on the plans the search still finds, while its own plan reads it as first written, and this document names that as a fourth known limit. |
| 2026-12-08 | The same check then edits the default's entry and sees it count as first written with a note, and saves criteria on the second plan and sees its own state win. |
| 2026-12-08 | On dev copy 2.1.0 in rv-custom, plan 79, which has no exit criteria, used the first state in the Resolved category while no default stood. |
| 2026-12-08 | A default of New saved from plan 79 added its entry to the plan's Discussion, and the search found it within 10 seconds. |
| 2026-12-08 | Plan 79 then put its failed case in the retest queue under Bug 83, which is New. |
| 2026-12-08 | Plan 72, which has exit criteria of its own, kept its own state through every default saved. |
| 2026-12-08 | A save of the default over one saved meanwhile showed the conflict message and added no entry. |
| 2026-12-08 | A default of Active saved from plan 72 then decided for plan 79 once its page loaded again. |
| 2026-12-08 | Editing that entry to name Deferred left Active standing on plan 79, with a note of who changed it and when. |
| 2026-12-08 | Editing it again to drop the words the search looks for left the search finding only plan 79, so plan 79 showed New with no note. |
| 2026-12-08 | That confirms the fourth known limit, and the limits above name it. |
| 2026-12-08 | After the refused save, cancelling back to the criteria form offered the state the plan used before, so the form now takes the default in place. |
| 2026-12-08 | The check of a deleted entry and the reset of the sandbox default to Resolved wait on the sandbox signing in again. |
| 2026-12-08 | A default of Deferred saved from plan 72 reached the search within 12 seconds, and plan 79 followed it once its page loaded again. |
| 2026-12-08 | Deleting that entry dropped plan 72 from the search within 6 seconds, so plan 79 fell back to its own older entry, New, with no note. |
| 2026-12-08 | Plan 72 still read the deleted entry as first written and kept its own state, since it has exit criteria of its own. |
| 2026-12-08 | A plan with exit criteria of its own shows no note for an edited or deleted default entry, since the default does not apply to it. |
| 2026-12-08 | A deleted entry therefore hides from the search as an edited one does, and the fourth known limit names both. |
| 2026-12-08 | The sandbox default is Resolved again, saved from plan 79, and plan 72 keeps its own state. |
| 2026-12-09 | A live check on dev copy 2.1.1 found that the plan list Azure DevOps gives without each plan's details holds no time of last change, so a link with no plan opened the active plan with the highest id, not the one changed last. |
| 2026-12-09 | The page now reads the plan list with each plan's details, and a test whose client leaves that time out without them shows the fix. |
| 2026-12-09 | The details add about 1.5 KB a plan to that read, so a project with 1,000 plans reads about 2 MB in place of 0.6 MB. |
| 2026-12-09 | A live check on dev copy 2.1.1 found no tab naming Defect 76 on plan 72, since the results read names only the work items of the Bug category that a result is associated with. |
| 2026-12-09 | The page now also asks Azure DevOps which work items link to each result, so a work item of another type that a result names shows under the work items outside the Bug category. |
| 2026-12-09 | Azure DevOps refuses that query for more than 200 results, as it answered live with error TF401353, so a plan with 2,000 results makes 10 more requests, six at a time. |
| 2026-12-09 | If one of those requests fails, the page leaves out what it would have added and says so in a note. |
| 2026-12-09 | Tests show Defect 76 listed with its case and 450 results asked in queries of 200, 200 and 50. |
| 2026-12-09 | The plan check script reads them the same way, through the one query that takes its links by POST and changes nothing. |
| 2026-12-09 | That script was not run against the sandbox, since this machine has no Azure CLI, but the same query on plan 72 in the browser named work items 74, 75 and 76. |
| 2026-12-09 | A live check of P5-7 on dev copy 2.1.1 found that the plan's work item keeps a typed script tag escaped, while the Test Plans read gives it back as a tag. |
| 2026-12-09 | Text typed after it on plan 79 was lost up to the next typed close, since the sanitizer then read the typed text as one script element. |
| 2026-12-09 | Plan 79's description was set for that check and then set back, and the Test Plans read gives it back as before. |
| 2026-12-09 | The page now shows the description from the plan's work item, and from the Test Plans read only when that work item cannot be read or has none. |
| 2026-12-09 | A test shows the typed text kept whole, where the Test Plans read left only the end of it. |
| 2026-12-09 | The live check of dev copy 2.1.1 ran in a fresh browser profile signed in only as the sandbox owner, on Basic. |
| 2026-12-09 | Plans 45 and 95, with no criteria on their record, showed the five default criteria and read No go. |
| 2026-12-09 | Plan 66 read No go on its saved criteria, with 2 points failed, 1 blocked and none passing. |
| 2026-12-09 | The default that no outcome waits for review was met on plan 45 at 0 of 13, and not met with 2 waiting once run 8 was set aside as a roll-up. |
| 2026-12-09 | Plan 45 warned that Bug B4 would hold the go-live and is tested by a failing case, with no result of the plan associated with it. |
| 2026-12-09 | Plans 45 and 22 explained that their pass rate counts the points not run, while the Progress report in Test Plans does not. |
| 2026-12-09 | The retest queue on plan 45 named an inconclusive outcome as inconclusive. |
| 2026-12-09 | The badge counted only the Bugs that hold the go-live, 4 of 6 on plan 45 and 100 of 200 on plan 119. |
| 2026-12-09 | Once run 8 of plan 45 was renamed to start with Roll-up, the blocked list showed the notes of runs 6 and 4 in place of its own. |
| 2026-12-09 | A link that names plan abc, -5 or 22.5 said it names no plan id and opened the plan changed last. |
| 2026-12-09 | Plan 119, with 1,530 points and 200 Bugs, loaded in 7.3 seconds, and its Summary showed the first 10 of each long list with a link to the rest. |
| 2026-12-09 | Plan 119 showed the same dates as Test Plans, and Bug 83 showed its target on the day stored. |
| 2026-12-09 | Plans 84 and 86, where no point applies, said that nothing has run under the criterion that every point has run. |
| 2026-12-09 | In Chrome, two quick arrow keys in the plan picker read only the plan landed on, while Enter and a pick by mouse read at once. |
| 2026-12-09 | Plan 104's comments use the review phrase in a form the page does not count, so its band asks the reader to read them, as designed until task 49. |
| 2026-12-09 | Plan 66 named Issue 68 by its type in the blocked list. |
| 2026-12-09 | Plans 66 and 95 each said why their retest queue stays empty, one by the state name and one by the state category. |
| 2026-12-09 | The retest state on plan 72 is picked from its Bug type's states, and a state the type lacks was refused on save. |
| 2026-12-09 | Bug 75 on plan 72 shows as before, since its waiver waits on me. |
| 2026-12-09 | On plan 72, a criteria entry the page cannot read withheld the verdict and any sign-off until the criteria were saved again. |
| 2026-12-09 | That save brought the verdict back and announced it. |
| 2026-12-09 | While no verdict shows, the editor starts from the defaults and not from the plan's last criteria it can read, which is a call for me. |
| 2026-12-09 | That state announces nothing on load, though the band says why, which is a smaller call for me. |
| 2026-12-09 | On plan 79, criteria and a sign-off put in the dev copy's storage changed neither the verdict nor the sign-offs, and the page noted that each is ignored. |
| 2026-12-09 | On plan 79, a sign-off was checked before it was recorded, replaced the owner's earlier one, and was then withdrawn with a reason. |
| 2026-12-09 | The dev copy's storage held no document after that sign-off and its withdrawal. |
| 2026-12-09 | What 1.5.0 and earlier put in storage stays there, and whether to clear it is my choice. |
| 2026-12-09 | That sign-off's cell for outcomes waiting for review read Not recorded though nothing waited, since an entry with no review line reads as one from before 1.3.0. |
| 2026-12-09 | Versions 1.1.0 to 1.2.0 wrote entries with no review line too, so their text cannot tell the two apart, and the fix waits on me. |
| 2026-12-09 | In a project with no plans, the page linked to Test Plans in a new tab. |
| 2026-12-09 | Emulated forced colors in Chrome kept the bar parts, swatches, icons and mini bars distinct and gave the late chip a border. |
| 2026-12-09 | A real Windows contrast theme, the light theme, printing, a second account, and Edge and Firefox remain for me to check. |
| 2026-12-09 | The sandbox writes of this check were run 8 of plan 45 renamed and two documents put in the dev copy's storage for plan 79 and then deleted. |
| 2026-12-09 | They were also the sign-off and withdrawal on plan 79's work item, revisions 7 and 8 of its description, and comments 6744787 and 6744803 on plan 72's work item. |
| 2026-12-09 | The test that the sanitizer reads in a straight pass failed now and then on a busy machine, since it held the pass to 500 ms of wall clock. |
| 2026-12-09 | It now compares the time for four times the text with the time for the text, and it failed on a sanitizer that searches again for each close. |
| 2026-12-09 | I chose to tell a sign-off with nothing waiting from one made before 1.3.0 by when its entry was made, which needs no change to the toolkit's reader. |
| 2026-12-09 | A sign-off made since 1.3.0 went public, at 06:25:00 UTC on 2026-12-06 as the Marketplace gives it, now reads 0 waiting when it has no review line. |
| 2026-12-09 | One made before then still reads Not recorded, and only an organization that kept a page older than 1.3.0 open past then would see a wrong cell. |
| 2026-12-09 | Dev copy 2.1.2 was published from commit 28f2f40 on my word, and tfx stopped waiting for its validation, but a check of the version then read Valid. |
| 2026-12-09 | On dev copy 2.1.2, a link to rv-agile with no plan opened plan 45, the active plan the API says changed last. |
| 2026-12-09 | Plan 72 listed Defect 76 on its Bugs tab, under the work items outside the Bug category. |
| 2026-12-09 | Plan 79's description, given the same typed tags again as revision 9, showed the typed text whole. |
| 2026-12-09 | Revision 10 set it back, and both the work item and the Test Plans read give it back as before. |
| 2026-12-09 | Plan 79's sign-off of 2026-12-09, with nothing waiting, read 0 for outcomes waiting for review, and its earlier one still read 1. |
| 2026-12-09 | The dev copy, shared only with the sandbox, ran code from before 1.3.0 until 19:26 UTC on 2026-12-06, so a sandbox sign-off from it in that window would read 0 waiting even if outcomes waited. |
| 2026-12-09 | No sandbox plan holds a sign-off made in that window, and Azure DevOps sets when each comment was made, so the cutoff stays when 1.3.0 went public. |
| 2026-12-09 | The sandbox writes of this check were revisions 9 and 10 of plan 79's description. |
| 2026-12-09 | On dev copy 2.1.2, the review's repros of P2-3, P6-1, P7-3 and P5-6 passed, so every repro that one account can run in Chrome has now passed. |
| 2026-12-09 | P5-6 covered a reload, the record read, the Trend tab and Refresh, but not a change of theme or a sign-off write. |
| 2026-12-09 | The listing's Summary, Bugs and sign-off screenshots were retaken from sandbox plan 22 on dev copy 2.1.2, with the save of the view blocked so the sandbox took no write. |
| 2026-12-09 | The criteria editor cuts its first default short at "is Close", since every select is at most 360 px wide. |
| 2026-12-09 | The criteria screenshot waits on my choice to ship that or to widen the select first. |
| 2026-12-09 | The release notes of 2.1.0 are the section Upgrading from 1.x in the listing and the README, which names the five cases where a verdict can change. |
| 2026-12-09 | The table of each repro before and after goes into the review's closing section after the publish, since it says how each finding was reproduced. |
| 2026-12-10 | I ruled that Sprint 22 UAT is complete and released, so no publish waits on the answer of the session that ran it. |
| 2026-12-10 | I chose to widen the criteria select and publish dev copy 2.1.3 first. |
| 2026-12-10 | Every option of a criterion's select needs 370 px, so the 360 px cap on all selects cut each criterion's choice by 10 px. |
| 2026-12-10 | A criterion's select now grows to its widest option and narrows only to fit the form, which keeps hub.js at the hash of e4fbcc7. |
| 2026-12-10 | On dev copy 2.1.2 a criterion's row ran 41 px past the form at a 400 px window and 81 px at 360 px, and on 2.1.3 it stayed inside the form at all six widths measured, from 360 to 1,440 px. |
| 2026-12-10 | Dev copy 2.1.3 read back Valid, and on it the select showed its whole label at windows of 480 to 1,440 px, with the view's save blocked. |
| 2026-12-10 | The criteria screenshot was retaken from dev copy 2.1.3 with the view's save blocked, and its alt text now names five default criteria. |
| 2026-12-10 | Version 2.1.0 keeps hub.js at the hash of e4fbcc7, so checkpoint 3 compares the packaged hub.js with that hash. |
| 2026-12-10 | Checkpoint 3 passed in a fresh clone at e028031, where the packaged hub.js matched the hash of e4fbcc7 and the scopes, the page policy and the other ten files matched the tree. |
| 2026-12-10 | I said to publish 2.1.0, and the public listing read back Valid at version 2.1.0. |
| 2026-12-10 | Checkpoint 4 passed, because the package on the Marketplace and the hub.js it serves both match the hash of e4fbcc7. |
| 2026-12-10 | On my word the tag v2.1.0 was pushed at e028031, and GitHub then held only main and that tag. |
| 2026-12-10 | I first chose a PDF report through the print dialog and an .xlsx workbook, keeping the sign-off sheet. |
| 2026-12-10 | The hub's frame on dev copy 2.1.3 had no sandbox flags, so no sandbox flag blocks a download or the print dialog from it. |
| 2026-12-10 | I then judged the print dialog short of my documentation standard and chose route A, which decision 43 now records. |
| 2026-12-10 | I ruled that text from Azure DevOps counts as verbatim, as decision 44 records. |
| 2026-12-10 | The Verbatim style of my standard sets such text in Consolas, so each title, name and state in the report reads in that face. |
| 2026-12-10 | Task 64 added a zip writer and a workbook writer with 47 tests, and a sample workbook opened in Excel 16 with no repair. |
| 2026-12-10 | In that sample Excel showed a guarded "_x0041_" as written, a cell that starts with "=" as text, and each day, time and percent in its format. |
| 2026-12-10 | Task 65 built the twelve sheets with 28 tests, and a sample workbook of them opened in Excel 16 with no repair. |
| 2026-12-10 | In that sample each title linked to its item, a title written as a formula stayed text, and each time read in the sample's Chicago time. |
| 2026-12-10 | Each id stays a number so it sorts and filters, and the title carries the link, so the Excel workbook section now says that. |
| 2026-12-10 | The Summary sheet has no filter, because its rows are fields and values that nobody sorts. |
| 2026-12-10 | Excel counts a 29 February 1900 that never was, so a date before 1 March 1900 stays text like any date Excel cannot hold. |
| 2026-12-10 | Task 66 wrote the Word report with 62 tests of the document writer and 25 of the report, and a sample opened in Word 16 with no repair. |
| 2026-12-10 | The sample ran to 7 pages and 19 tables, each table on one page, with Heading 1 to 3 at outline levels 1 to 3 and Consolas for the Verbatim style. |
| 2026-12-10 | Its Bugs table of ten columns left a Bug's title about 1,170 twips upright, so its part now turns landscape, where each title sits on one line. |
| 2026-12-10 | A number column with a long heading kept that heading on one line and squeezed the titles, so each heading now wraps first. |
| 2026-12-10 | Text right after a table sat on its closing rule, so it now has 240 twips of space above it. |
| 2026-12-10 | Task 67 added the two buttons with 8 tests, and 758 tests pass. |
| 2026-12-10 | A file's name takes its day from when the page read the plan, not from when the viewer made the file, so it matches the page's "As of" time. |
| 2026-12-10 | The four buttons left Excel workbook and Exit criteria alone at the left of a second header row, so commit c3cb11f wraps the time and the buttons together at the right. |
| 2026-12-10 | Task 68 described the export in the listing, the README and the privacy statement, and a test now checks that the listing and the privacy statement say what an exported file holds. |
| 2026-12-10 | With that test 760 tests pass. |
| 2026-12-10 | On my word dev copy 2.2.0 was published from 2b9be38, and it read back Valid. |
| 2026-12-10 | In Chrome on dev copy 2.2.0 both buttons downloaded from the hub's frame, as test-plan-22-report-2026-12-10.docx and test-plan-22-workbook-2026-12-10.xlsx, with no alert. |
| 2026-12-10 | Each file opened as a zip whose parts were all well formed and typed, and the report named extension version 2.2.0. |
| 2026-12-10 | The Summary screenshot was retaken from dev copy 2.2.0 with the view's save blocked, and its alt text now names the two buttons. |
| 2026-12-10 | Task 69 gave me a prompt with the workbook's sheets, headings, cells and verbatim columns, and each heading in it matched a workbook from dev copy 2.2.0. |
| 2026-12-10 | The page's Word report says seven things the workbook does not hold, such as the forecast, the ready-for-retest state and who exported the file. |
| 2026-12-10 | The prompt tells the toolkit to leave those out and to name any its report needs, so the workbook can add them. |
| 2026-12-10 | In Playwright's Firefox 159 build on dev copy 2.2.0, both buttons downloaded from the hub's frame under the same two file names, with no alert. |
| 2026-12-10 | Edge 158 signed itself in with an account that has no access to the sandbox, so the hub could not read the plan until Edge ran InPrivate. |
| 2026-12-10 | In Edge 158 InPrivate on dev copy 2.2.0, both buttons downloaded from the hub's frame with no alert, and Edge saved the files to its own download folder. |
| 2026-12-10 | All four files opened as zips whose parts were well formed and typed, both reports named version 2.2.0, and every workbook heading matched the toolkit prompt. |
| 2026-12-10 | I chose to hold the public 2.2.0 until the toolkit names the facts its report needs from the workbook. |
| 2026-12-12 | I reviewed a live plan that ran two UAT rounds and could not see the second, so my brief asks for rounds, each case's results, a Bug's cases and the blocked list by latest result. |
| 2026-12-12 | A full rerun with the outcomes of the round before would have counted as a roll-up and been set aside, so decision 58 keeps such a run in its own round. |
| 2026-12-12 | A blocked point waited on every open Bug its case linked, so a Bug of the first round showed as the cause of a block in the second. |
| 2026-12-12 | The blocked list now reads each point's latest result alone, and a Closed Bug it names says the case needs a rerun by its tester. |
| 2026-12-12 | A Bug now holds a case by the latest result of its failed or blocked point, and the Bugs section says so, while the Bugs under test keep the old count. |
| 2026-12-12 | Runs now fall into rounds by a name that starts "UAT round" and a number, or by the owner's round dates when no name carries a round. |
| 2026-12-12 | The Rounds section lists each round and each case's movement, and the Summary names the current round and its days. |
| 2026-12-12 | Some zones skip midnight when their clocks change, so a round's day now starts at the first moment that day has in the owner's zone. |
| 2026-12-12 | A copy run that takes a round's name would join that round, so the roll-up tests give each copy run a name of its own, as real copies have. |
| 2026-12-12 | Once two rounds have run, the Bugs section counts the cases each Bug failed in an earlier round that pass now. |
| 2026-12-12 | The Word report leaves the Rounds section out, as decision 64 rules, so its layout is unchanged. |
| 2026-12-12 | The plan's owner now sets round dates from a button under Rounds, and the page reads only the latest entry the owner's account made. |
| 2026-12-12 | The form records each round as whole days in the owner's own time zone, and it says when run names set the dates aside. |
| 2026-12-12 | The page matches the plan owner's account id against the account of each comment, which I check live, since no test can show the two ids agree. |
| 2026-12-12 | The plan check now passes the plan's owner to the record and prints the round dates it reads. |
| 2026-12-12 | Each case's Runs count now splits by round, with a line for runs outside every round, while a plan with no rounds keeps the plain count. |
| 2026-12-12 | A case's row now opens to list each of its results, with its round, run, date, outcome, who decided it, its Bugs and its files. |
| 2026-12-12 | Who decided a result follows decision 59, and the judge comes from the words of the result's comment. |
| 2026-12-12 | The page counts a result's files only when its case's row opens, as decision 60 rules, and a read that runs past 20 seconds says the files could not be read. |
| 2026-12-12 | The list leaves out the results of roll-up runs and says how many it left out. |
| 2026-12-12 | The list shows no Round column when the plan has no rounds. |
| 2026-12-12 | The read of a run's results now keeps each result's tester and last updater, which I check live, since no test can show Azure DevOps returns them. |
| 2026-12-12 | Focus stays on a case's button as its row opens and closes, and open rows stay open when the page reads the plan again. |
| 2026-12-12 | With task 74, 840 tests pass. |
| 2026-12-12 | The listing, the README and the privacy statement now describe rounds, the round dates entry, the open rows and the new Bug and blocked rules. |
| 2026-12-12 | A listing test checks how to name a run for a round and what a round dates entry holds, and 841 tests pass. |
| 2026-12-12 | A listing screenshot of Rounds waits on a dev copy in the sandbox, as task 77 rules. |
| 2026-12-12 | The session that keeps the live plan's records reported that its runs now start "Round N: ", with a few runs that carry no round. |
| 2026-12-12 | A run name now names its round by "Round", a number and a colon, or by "UAT round" and a number, in any case, as decision 66 rules. |
| 2026-12-12 | Once any run name carries a round, a run whose name carries none shows as No round, since the round dates are then set aside. |
| 2026-12-12 | The tests use invented run names in the new form, and 843 tests pass. |
| 2026-12-12 | Main took decision 65 for dates stored at midnight UTC, so the round names decision is 66, while commit ec65c21 still calls it 65. |
| 2026-12-12 | On my word dev copy 2.3.0 was published from ec65c21 and shared with the sandbox, and it read back Valid. |
| 2026-12-12 | Validation took longer than tfx waits, so a check after the publish read the Valid status. |
| 2026-12-12 | In the sandbox, Bug 53's target of 2026-12-03T00:00:00Z read 12/3/2026 12:00 AM in an unsaved Azure DevOps query, while the dev copy showed it as Wed 12/2 CST. |
| 2026-12-12 | The sandbox owner's profile reads UTC, and the Agile Bug form has no Target Date box, so the query was the only place Azure DevOps showed that date. |
| 2026-12-12 | Azure DevOps prints a date in the profile's time zone and the page in the browser's, so a date at midnight UTC can fall on a different day in each. |
| 2026-12-12 | I chose option A, decision 65, over reading every date in the profile's zone. |
| 2026-12-12 | The toolkit's session reports that I also approved its writing Bug dates at noon UTC, so decision 65 covers midnight values written before that or by other clients. |
| 2026-12-12 | Tasks 71 to 77 and decisions 45 to 64 belong to the rounds work on its own branch, so this work takes task 78 and decision 65. |
| 2026-12-12 | Task 78 is built: a date at exactly midnight UTC is the day it names in every zone, and a time a millisecond either side is still read in the viewer's zone. |
| 2026-12-13 | Dev copy 2.3.0 in the sandbox came from the rounds branch, so a dev copy from main would replace it with a build that lacks the rounds work. |
| 2026-12-13 | I ruled that task 78's live check waits until the rounds branch and main are merged, then runs on one dev copy that carries both. |
| 2026-12-13 | On my word main at 952abaa was merged into the rounds branch, with no push, so one dev copy can carry both. |
| 2026-12-13 | Only this plan conflicted, and each side's decisions, tasks and progress rows were kept. |
| 2026-12-13 | Decision 49 kept the rounds work from changing date display, and decision 65, a later ruling, alone changes how a date at midnight UTC reads. |
| 2026-12-13 | After the merge, 853 tests pass, and the type check and the build are clean. |
| 2026-12-13 | Main moved to the merge by fast-forward, as I chose, after the type check, 853 of 853 tests and the build passed on that commit in a separate copy. |
| 2026-12-13 | Dev copy 2.3.1 went to the sandbox from main at 7cc8886 on my word, and the Marketplace read it back as valid. |
| 2026-12-13 | On dev copy 2.3.1, in a browser set to America/Chicago, Bug 53 on plan 45 reads target Thu 12/3 CST, where the dev copy read Wed 12/2 CST on 2026-12-12. |
| 2026-12-13 | I chose one public release, 2.3.0, from main, to carry the export, the rounds work and task 78, as decision 67 rules. |
| 2026-12-13 | Public 2.1.0 reads a date stored at midnight UTC as the day before for a viewer west of UTC, so the date fix goes out in the next public release. |
| 2026-12-13 | I lifted my 2026-12-10 hold on the export, since the layout number on the workbook's Summary sheet lets the toolkit's later facts come in a later version. |
| 2026-12-13 | On my word, both downloads ran again on plan 45 in a throwaway Chrome window on dev copy 2.3.1, with no alert and no failure. |
| 2026-12-13 | Both files opened as zips whose parts were well formed, the report named version 2.3.1 and held no Rounds section, and the workbook held 11 sheets. |
| 2026-12-13 | The workbook gives Bug 53 a target of 3 December 2026, so decision 65 reaches the workbook as well as the page. |
| 2026-12-13 | On my word, the live check of the rounds work ran on dev copy 2.3.1 and passed on sandbox plans 119 and 45. |
| 2026-12-13 | For the check I renamed run 28 of plan 119 from "RV scale run 1" to "Round 1: RV scale run 1". |
| 2026-12-13 | For the check I renamed run 108 of plan 119 from "RV scale run 41 rerun" to "Round 2: RV scale run 41 rerun". |
| 2026-12-13 | For the check I saved one round dates entry on plan 45 through the owner's form, comment 6757135, with round 1 on 2026-12-04 and round 2 on 2026-12-06. |
| 2026-12-13 | Comment 6757135 carries the plan owner's account id, and the page read its round dates back after a reload, so the owner's id matches the id on the owner's comments. |
| 2026-12-13 | Rounds came from run names on plan 119 and from the owner's dates on plan 45, and each plan's band named its current round, Round 2 on Sun 12/6 CST. |
| 2026-12-13 | Run 4 of plan 45, whose results came at 9:18 PM on Friday in Chicago and on Saturday in UTC, fell in round 1 of Fri 12/4 and read Fri 12/4. |
| 2026-12-13 | Run 8 of plan 45 was set aside as a roll-up, and case 31's opened row said it left out 2 roll-up results. |
| 2026-12-13 | Case 132 of plan 119 read Fixed, and its Runs cell read 0 of 3 runs passed in Round 1 and 3 of 3 in Round 2. |
| 2026-12-13 | Bugs 637 and 638 counted their cases by latest result, and each showed 1 case that failed in an earlier round and passes now. |
| 2026-12-13 | Blocked cases named what they wait on from their latest result, such as Bug 59 for case 35 of plan 45 and a note for case 34. |
| 2026-12-13 | An opened case row listed each result's round, run, date, outcome, who decided it, Bugs and files. |
| 2026-12-13 | Focus stayed on a case's button through two presses of Enter, which opened its row and closed it. |
| 2026-12-13 | The check did not reach a file count above 0, a file read that fails, or the view of a viewer who does not own the plan, since no sandbox result has files and the sandbox has one account. |
| 2026-12-13 | Runs 28 and 108 keep their round names until I decide whether the listing screenshot of Rounds comes from plan 119. |
| 2026-12-13 | On my word, a throwaway window on dev copy 2.3.1 attached one sample text file to result 100015 of run 108 on plan 119, as attachment 2. |
| 2026-12-13 | Case 132's opened row then read 1 file for that result and 0 for its other results, so a file count above 0 is checked live. |
| 2026-12-13 | The listing's Rounds screenshot came from plan 119 in that window, at 1,180 px in the dark theme, with the save of the view blocked. |
| 2026-12-13 | Runs 28 and 108 keep their round names, since the listing's Rounds screenshot comes from plan 119. |
| 2026-12-13 | A file read that fails and the view of a viewer who does not own the plan still rest on their unit tests. |
| 2026-12-13 | On my word, the plan of 2.4.0 started on branch feature/2.4.0, from main at 54f3a52. |
| 2026-12-13 | The Orders section gives each list's order today, read from the code at 54f3a52 before any change. |
| 2026-12-13 | Decisions 68 to 72 are my brief of 2026-12-13 and my two rulings on it, and decisions 73 to 88 are defaults I can change before the build. |
| 2026-12-13 | Test Cases and their Bugs are already read with every field, so Tags, Priority and Acceptance Criteria need no new read and no new scope. |
| 2026-12-13 | The session that keeps the live plan's records has the tag form, and writes no tag until I say so in its chat. |
| 2026-12-13 | Decisions 68 to 88 and tasks 79 to 84 are in the 2.4.0 plan on its own branch, so the rows here go on from decision 89 and task 85. |
| 2026-12-13 | I approved every fix to the words and layout of both files for 2.3.0, as decisions 89 to 94 rule. |
| 2026-12-13 | A sample of both files opened in Word and Excel on my desktop, Excel logged no repair, and each time in the report's 7 pages broke only after its comma. |
| 2026-12-13 | Both sample files passed my check in Word and Excel, and I kept short titles wrapping in the widest upright tables, as decision 89 rules. |
| 2026-12-13 | Task 80 reads each Bug's priority and orders every list as the Orders section says, and 870 tests pass. |
| 2026-12-13 | The sentence that states the order of the Bugs found changes on the page and in the report, since the old one would be false. |
| 2026-12-13 | That sentence is the one place where decision 88's rule of no new wording bends. |
| 2026-12-13 | The report and the workbook show no Priority column, as decision 88 rules. |
| 2026-12-13 | The printed sheet and What is needed name each Bug's priority after its severity. |
| 2026-12-13 | Ranking the suites first moved the Cases list too, so each suite row now keeps its place in the plan's tree for the lists of cases. |
| 2026-12-13 | On my word, main at ce40e2a merged into feature/2.4.0, so 2.4.0 builds on layout 2, and 890 tests pass. |
| 2026-12-13 | In the report, the line that opens the Bugs found states the new order as a complete sentence, as decision 94 rules, while the page keeps its own line. |
| 2026-12-13 | On the same word, main's pushed tip at 4cf7273 merged in too, while the unpushed 2.3.0 version bump stays out. |
| 2026-12-14 | Task 81 reads the `Not run:` tags of each Test Case and shows the reasons in the Summary, in Outcomes and under each case not run, and 904 tests pass. |
| 2026-12-14 | The Summary shows the reasons on their own line under the bar, with "no reason recorded" first, as decision 84 orders. |
| 2026-12-14 | The sample plan gives its one case not run the reason "Waiting on test data", so the preview shows each place a reason appears. |
| 2026-12-14 | The report and the workbook leave the reasons out, as decision 88 rules. |
| 2026-12-14 | Task 82 reads each Bug's Acceptance Criteria and opens a Bug's row to show its gap, and 915 tests pass. |
| 2026-12-14 | I read decision 85 as the newest failed result that has a comment, so a blank comment does not hide an older one. |
| 2026-12-14 | "Tests" also lists the earlier failures now passing, since the row counts them and decision 70 asks which tests pass once the Bug is fixed. |
| 2026-12-14 | A Closed Bug shows nothing of what it does today, since it holds no case. |
| 2026-12-14 | The sample plan gives Bug 201 Acceptance Criteria and gives its failed result a comment, so the preview shows each part of the gap. |
| 2026-12-14 | The sandbox's inherited Agile process has no Acceptance Criteria field on its Bug, so task 84's live check needs that field added on my word. |
| 2026-12-14 | The report and the workbook leave the gap out, as decision 88 rules. |
| 2026-12-14 | I kept the three readings of task 82, as decision 95 records. |
| 2026-12-14 | Task 83 names the new fields in the privacy statement, the listing and the README, and says how to tag a reason and where a Bug's gap comes from. |
| 2026-12-14 | The listing and the README now state the new orders, since the listing still ranked the Bugs by cases blocked. |
| 2026-12-14 | The README's table of parts gains `src/reasons.ts`, which task 81 added. |
| 2026-12-14 | A listing test checks the tag's form, the note on Acceptance Criteria and the new fields in the privacy statement, and 916 tests pass. |
| 2026-12-14 | Version 2.3.0 changes the code after 2.1.0, so checkpoint 3 takes the hash of hub.js from its own clean build at 4ab630c. |
| 2026-12-14 | Checkpoint 3 passed in a fresh clone at 4ab630c, where all 873 tests passed, the packaged hub.js matched the clean build, the scopes and the page policy were those of e4fbcc7, and the other eleven files matched the tree. |
| 2026-12-14 | I said to publish 2.3.0, and the public listing read back Valid at version 2.3.0. |
| 2026-12-14 | Checkpoint 4 passed, because the package on the Marketplace and the hub.js it serves both match the clean build at 4ab630c. |
| 2026-12-14 | The date fix of task 78 reached the public listing in 2.3.0. |
| 2026-12-15 | On my word, main's pushed tip at 4ab630c merged into feature/2.4.0, so 2.4.0 builds on the public 2.3.0 and its version, and 916 tests pass. |
| 2026-12-15 | The plan commit f1c8dd7 on main, which marks tasks 70 and 77 done, stays out of this branch until it is pushed. |
| 2026-12-15 | On my word, dev copy 2.4.0 went out from f107a0e to the sandbox only, after 916 tests passed, and read back Valid. |
| 2026-12-15 | A read of the sandbox found that the Bug of its Scrum project already has Acceptance Criteria, so task 84's live check needs no change to any process. |
| 2026-12-15 | On my word, the sandbox took six changes for that check on plan 45: Bug 61 went to priority 1, Bug 55 to priority 3, Bug 62 of the Scrum project took Acceptance Criteria, and Test Cases 36, 37 and 38 took `Not run:` tags. |
| 2026-12-15 | Cases 32 and 43 of plan 45 keep no tag, so the check also shows "No reason recorded" first. |
| 2026-12-15 | On my word, the live check of dev copy 2.4.0 ran on plan 45 in a throwaway window, with any save of the view blocked, and the page sent no write to the sandbox. |
| 2026-12-15 | The Bugs found went 61 at priority 1, then 53, 62 and 58 at priority 2, then 55 at priority 3, then 54 ready for retest and 59 Closed, as the Orders section gives. |
| 2026-12-15 | The Summary split the 6 points not run as 2 with no reason recorded, 3 waiting on test data and 1 with the environment down, in that order, and Outcomes listed the same reasons with their cases. |
| 2026-12-15 | Bug 62 showed its Acceptance Criteria, and the Agile Bugs showed "No gap recorded", as their type has no such field. |
| 2026-12-15 | The check found that the line under what a Bug does today named no configuration, since Azure DevOps names a result's configuration by its id alone. |
| 2026-12-15 | That line now names the configuration of the result's point, and names none when neither the point nor the result gives one, and 918 tests pass. |
| 2026-12-15 | On my word, dev copy 2.4.1 went out from 6299897 to the sandbox only, after 918 tests passed, and read back Valid. |
| 2026-12-15 | A recheck on plan 45 found the line naming its configuration, on macOS 14 for Bug 53 and on Windows 10 for Bug 62, with the orders and the reasons unchanged and no write to the sandbox. |
| 2026-12-15 | On my word the tag v2.3.0 was pushed at 4ab630c, and GitHub then held only main and the tags v2.1.0 and v2.3.0. |
| 2026-12-15 | Decision 95 is in the 2.4.0 plan on its own branch, so the rows here go on from decision 96 and task 86, and that plan goes on from decision 97 and task 87. |
| 2026-12-15 | Microsoft's page on Azure CLI tokens, updated 2026-11-03, gets a token for Azure DevOps with `az account get-access-token` and the resource 499b84ac-1321-427f-aa17-267ca6975798, and that token lasts one hour. |
| 2026-12-15 | Microsoft's page on publishing from the command line, updated 2026-11-03, hands tfx a Microsoft Entra token under `--auth-type pat`, in the slot the personal token used. |
| 2026-12-15 | Neither page speaks of a personal Microsoft account, so the first sign-in shows whether the publisher's account gets a token that the Marketplace takes. |
| 2026-12-15 | Dev copy 2.4.0 in the sandbox came from the 2.4.0 branch, so a proof publish from main would replace it with a build that lacks that work. |
| 2026-12-15 | Under `--check` the script read the Marketplace entry of dev copy 2.4.0 with the personal token from `.env`, so a token can be proved with no publish. |
| 2026-12-15 | On Windows 11, cmd.exe exits 1 when it cannot find Azure CLI, so the script reads its words as well as its exit code. |
| 2026-12-15 | Azure CLI 2.94.1 was installed on my word on the machine that publishes. |
| 2026-12-15 | The Marketplace refused the Entra token of my personal account, signed in to its own tenant, as another identity than the account that owns the publisher. |
| 2026-12-15 | I chose a service principal in my own tenant, with a certificate that stays on the machine that publishes and expires on 2027-12-15. |
| 2026-12-15 | The service principal became a Contributor on the publisher by the ID of its Azure DevOps profile, as Microsoft's walkthrough on publisher members advises. |
| 2026-12-15 | Under `--entra --check` the service principal's token read dev copy 2.4.0 from the Marketplace, and nothing was published. |
| 2026-12-15 | On my word, main at dbcc914 merged into feature/2.4.0, bringing the plan rows of the public 2.3.0, the tag v2.3.0 and the Entra route of P8-2, as decision 96 and task 86, and 944 tests pass. |
| 2026-12-15 | On my word dev copy 2.4.2 was published under `--entra` from 5a663dd, the merge of main into the 2.4.0 branch, in a copy that held no `.env`, so no personal token took part. |
| 2026-12-15 | tfx stopped waiting before the Marketplace finished its check, so `--check` read the version back until it was Valid. |
| 2026-12-15 | Dev copy 2.4.2 read back Valid, and the hub.js it serves matches the clean build at 5a663dd. |
| 2026-12-15 | On my word the version went to 2.4.0, with its README row, in b906fde. |
| 2026-12-15 | On my word, main at 0a3f6f4 merged into feature/2.4.0, bringing the plan rows of dev copy 2.4.2, and 944 tests pass. |
| 2026-12-15 | On my word main fast-forwarded to bad3c5e and was pushed. |
| 2026-12-15 | Checkpoint 3 passed in a fresh clone at bad3c5e, where all 944 tests passed, the packaged hub.js matched the clean build and dev copy 2.4.2, the scopes and the page policy were those of e4fbcc7, and the other eleven files matched the tree. |
| 2026-12-15 | On my word public 2.4.0 was published under `--entra` with the service principal's token, so no personal token took part, and the listing read back Valid at version 2.4.0. |
| 2026-12-15 | Checkpoint 4 passed, because the package on the Marketplace and the hub.js it serves both match the clean build at bad3c5e. |
| 2026-12-15 | On my word the tag v2.4.0 was pushed at bad3c5e, and GitHub then held only main and the tags v2.1.0, v2.3.0 and v2.4.0. |
| 2026-12-15 | On my word the publish script takes the service principal's token from Azure CLI by default and the personal token only under `--pat`, in commit 78737bd. |
| 2026-12-15 | With no other flag, `--check` read dev copy 2.4.2 from the Marketplace, `--pat --check` read it too, and nothing was published. |
| 2026-12-15 | The six sandbox changes of task 84's live check stay in place, so plan 45 still shows the 2.4.0 orders, reasons and gap for a recheck or a new screenshot. |
| 2026-12-15 | The listing's screenshots were all taken before 2.4.0, so none shows its orders, the reasons not run or the gap, and whether to retake them from a dev copy waits on my word. |
| 2026-12-15 | I ruled that the 2.4.0 listing screenshots come from dev copy 2.4.2, the same code as the public 2.4.0, with the Summary and the Bugs from plan 22 for its sample data. |
| 2026-12-15 | On my word the sandbox took five changes for them: the Acceptance Criteria field on the Bug type of project sandbox's process, `Not run:` tags on cases 16 and 11, and priority 1 and two lines of criteria on Bug 21. |
| 2026-12-15 | The five listing screenshots were retaken in a throwaway window at a 1,180 px frame in the dark theme, with the view's save blocked, and the criteria screenshot came out unchanged. |
| 2026-12-15 | The changes to plan 22 stay in place, since the listing's Summary and Bugs show them. |
| 2026-12-15 | A reason that starts with a name, such as Edge, loses its capital inside the Summary's sentence, so case 11's tag reads `Not run: Waiting on the Edge test machine`. |
| 2026-12-15 | The band names the latest sign-off that stands under the verdict, for task 87, and 950 tests pass. |
| 2026-12-15 | The sign-off form asks for Go or No go, and the page shows that decision with the exit criteria not met, for task 88, and 963 tests pass. |
| 2026-12-15 | The criteria entry still says "The plan is a Go when every criterion is met:", because a reader outside this repository may match those words, so changing it waits on me. |
| 2026-12-16 | No line of the page, the files or the listing's text says a Bug holds the go-live, for task 89, except the caption of a screenshot that still shows it, and 963 tests pass. |
| 2026-12-16 | On my word main moved on GitHub from f6a5316 to 9b0305e, carrying the retaken screenshots and version 2.4.1. |
| 2026-12-16 | Checkpoint 3 passed in a fresh clone at 9b0305e, where all 946 tests passed, hub.js matched 2.4.0's, the scopes and the page policy were those of e4fbcc7, and the other eleven files matched the tree. |
| 2026-12-16 | On my word public 2.4.1 was published with the service principal's token, and the listing read back Valid at version 2.4.1. |
| 2026-12-16 | Checkpoint 4 passed, because the package on the Marketplace, its five screenshots and the hub.js it serves all match the clean build at 9b0305e. |
| 2026-12-16 | On my word the tag v2.4.1 was pushed at 9b0305e, and GitHub then held only main and the tags v2.1.0, v2.3.0, v2.4.0 and v2.4.1. |
| 2026-12-16 | On my word main moved on GitHub from 9b0305e to 370201e, carrying tasks 88 and 89 merged with the work of 2.4.1. |
| 2026-12-16 | On my word dev copy 2.4.3 went out from 687a096 to the sandbox only, with the service principal's token, after 963 tests passed, and read back Valid. |
| 2026-12-20 | On my word the live check of dev copy 2.4.3 ran on plan 45 in a throwaway window, with any save of the view blocked, and the hub.js it served matched the clean build at 687a096. |
| 2026-12-20 | Before the check the band read "Exit criteria not met" with no decision yet, and the form chose neither Go nor No go. |
| 2026-12-20 | The page named Bug 56 in the words of task 89, as a Bug that would not meet the exit criteria. |
| 2026-12-20 | A sign-off with no decision and no role was refused with "Choose Go or No go." and "Give your role.", and nothing was written. |
| 2026-12-20 | Before it was recorded, a Go as Tester read "Decision: Go, with 5 of 5 exit criteria not met." with the counts and the note. |
| 2026-12-20 | Recording it was one write, to the work item of plan 45, and its entry opened "Test Plan Overview sign-off: Go." with the "Decision:" line of decision 99. |
| 2026-12-20 | On a fresh load the band turned amber with "Go, with 5 exit criteria not met", named who decided and when, and its link opened the Sign-off section. |
| 2026-12-20 | Withdrawing the sign-off was the second and last write, and the band went back to "Exit criteria not met". |
| 2026-12-20 | The test sign-off and its withdrawal stay in the Discussion of plan 45. |
| 2026-12-23 | I chose version 2.5.0 for the release of tasks 88 and 89, and the version went to 2.5.0, with its README row, in 87cfc8d. |
| 2026-12-23 | On my word dev copy 2.5.0 went out from 87cfc8d to the sandbox only, with the service principal's token, after 963 tests passed, and read back Valid. |
| 2026-12-23 | The hub.js it serves is the same as dev copy 2.4.3's, since only the version changed. |
| 2026-12-23 | On my word the sandbox took one write: a Go sign-off on plan 22 as its test lead, which replaced the No go of 12/4 and stays, since the listing shows it. |
| 2026-12-23 | Plan 22's band then read "Go, with 2 exit criteria not met", and its two sign-offs of 12/4 read Not recorded, since they were made before a sign-off recorded a decision. |
| 2026-12-23 | The Summary, Sign-off and criteria editor screenshots were retaken from plan 22 on dev copy 2.5.0 in a throwaway window, at a 1,180 px frame in the dark theme, with the view's save blocked. |
| 2026-12-23 | The criteria editor's opening sentence changed with task 88, so its screenshot changed too, and the Rounds screenshot keeps its image. |
| 2026-12-23 | The Bugs screenshot from dev copy 2.5.0 lacks the totals of task 90, so it waits on a retake from a dev copy that carries them. |
| 2026-12-23 | On my word dev copy 2.5.1 went out from 0afc42d to the sandbox only, with the service principal's token, after 975 tests passed, read back Valid, and serves a hub.js that matches that build and carries the totals of task 90. |
| 2026-12-23 | On my word the Bugs screenshot was retaken from plan 22 on dev copy 2.5.1 in a throwaway window, with the view's save blocked, and the sandbox took no write. |
| 2026-12-23 | It opens with the totals of task 90, 4 Bugs found, all open, 3 that do not meet the exit criteria and 1 more under test, then their count by state and severity. |
| 2026-12-23 | The toolkit reports that it reads a sign-off entry with or without its Decision line, and that nothing in it reads the report or the workbook, so layout 3 needed no change there. |
| 2026-12-23 | On my word main moved on GitHub from 343d908 to 8a3fac0, carrying the version, the totals of the Bugs, the retaken screenshots and the row of dev copy 2.5.1. |
| 2026-12-23 | Checkpoint 3 passed in a fresh clone at 8a3fac0, where all 975 tests passed, hub.js matched dev copy 2.5.1's, the scopes and the page policy were those of e4fbcc7, and the other eleven files matched the tree. |
| 2026-12-23 | On my word public 2.5.0 was published from that clone with the service principal's token, and the listing read back Valid at version 2.5.0. |
| 2026-12-23 | Checkpoint 4 passed, because the package on the Marketplace, its five screenshots and the hub.js it serves all match the clean build at 8a3fac0. |
| 2026-12-23 | On my word the tag v2.5.0 was pushed at 8a3fac0, and GitHub then held only main and the tags v2.1.0, v2.3.0, v2.4.0, v2.4.1 and v2.5.0. |
