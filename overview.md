# Test Plan Overview

A test plan's Progress report says how many points passed.
It does not say whether the plan meets its exit criteria, or what it still needs before it does.
Test Plan Overview adds a **Test Plan Overview** page to the Test Plans group that answers both for one plan at a time.
It runs on Azure DevOps Services only, not on Azure DevOps Server.

![The Summary of a sample plan in the dark theme: the Word report and Excel workbook buttons, the band with its test lead's Go and the points not run by their reason, the two exit criteria not met and the What is needed band](images/screenshot-dark.png)

## What it shows

The page opens on one view of the whole plan.
Its top holds a band with the headline, the plan's dates, the pass line, the outcome bar and the points not run by their reason.
When the plan's runs fall into rounds, the band also names the current round and its days.
The headline says whether the plan meets its exit criteria until someone signs off, since Go and No go are a person's decision.
Once someone decides Go, it says Go and how many exit criteria are not met, which stay listed under it.
While anyone's No go stands, it says No go, whoever else decided Go, until that person changes or withdraws it.
Under the headline, the band names who decided and when.
When the team sets the plan Inactive, the band says Closed and the end date in place of the headline, and keeps the criteria as they stood.
When a result's comment says "pending my review" in one of the sentence forms the README lists, the band also says how many outcomes are provisional until someone reviews them, by outcome, while the pass line still counts them as Azure DevOps does.
A sentence that denies or clears review marks nothing.
It lists those cases when there are ten or fewer, and past ten a button shows them in the list of cases under a filter of their own.
When a comment uses the phrase in a form that does not count, the band says how many do, so you can read them.
Under it each exit criterion shows its result, the unmet ones first, each linked to its cause.
Then a **What is needed** band lists the Bugs that do not meet the exit criteria, the blocked cases and the retest queue, each with its owner.
Each list shows its first 10 and its count, with a button to the section that has the rest.

- **Outcomes**, such as "9 of 10 applicable points pass (90%)", for the plan and for each suite, the suites with the most failed points first, and the points not run grouped by their reason.
- **Cases**, each with its worst outcome, its reason when it has not run, and how many of its runs passed in each round, to find by title, id or suite, filter by outcome and sort, failed first, and to open for a list of its results, each with its round, run, date, outcome, who decided it, its Bugs and how many files it has.
- **Rounds**, each round's dates and its cases run, passed, failed and blocked, and each case's last outcome in each round with how it moved, such as fixed, still failing, newly failing, newly blocked, first run or not rerun.
- **Trend**, the plan's outcomes day by day from Analytics, with a forecast of the points that pass by the plan's end date.
- **Bugs**, opening with how many the plan found, open and Closed, and a count of them by state and severity, then the Bugs that the plan's tests found or that sit under a work item linked to the plan, and apart from them the Bugs its cases only test, each with severity, priority, state, target date and cases, and when a plan has more than one configuration, the configurations where a test found the Bug.
- **Retest queue**, the cases whose Bugs are ready for a retest, on the configurations where a test found those Bugs.
- **Blocked**, what each blocked case waits on and who owns it, where a case blocked on one configuration does not wait on a Bug a test found on another.
- **Linked work items**, the work items linked to the plan, of any type, with how many of each.
- **Since yesterday**, the outcomes and Bug states that changed in the last 24 hours, 100 rows to a table until you ask for every change.
- **Builds and configurations**, when a plan has more than one build or configuration, each point's latest outcome in each build and on each configuration, where a roll-up run that records results again for a sign-off does not count them twice.
- **Sign-off**, who signed off, when, whether they decided Go or No go, with how many exit criteria not met, on what counts, with how many outcomes waiting for review and whether each still stands, with a sheet to print that names the plan's id, project and organization, lists the sign-offs that stand and up to 20 Bugs that do not meet the exit criteria, counting the rest.
- **About this plan**, the plan's description with its headings, lists, tables and links, collapsed.

![The two rounds of a sample plan with their cases run, passed and failed, and each case's outcome in each round, with one failed case fixed](images/screenshot-rounds-dark.png)

![The Bugs the plan found, opening with their totals by state and severity, then the three that do not meet the exit criteria with the gap of the first one open, and a Bug its cases only test](images/screenshot-bugs-dark.png)

![The builds, the configurations and a Go sign-off with two exit criteria not met, which replaced the same person's earlier sign-off](images/screenshot-signoff-dark.png)

Each suite, build and changed result links to its page in Azure DevOps.
To mark a run as a roll-up, give it a name that starts with Roll-up, and the page leaves it out when other runs have each of its points.
To put a run in a round, start its name with "Round", the round's number and a colon, such as "Round 2: Chrome pass".
A name that starts "UAT round" and a number, such as "UAT round 2", counts as well.
When no run's name carries a round, the plan's owner can set each round's first and last day under **Rounds**.
A Bug counts a failed or blocked case only when the case's latest result links that Bug, or links no Bug at all and the case tests the Bug.
Once two rounds have run, the Bugs section also counts the cases each Bug failed in an earlier round that pass now.
A blocked case waits on the Bugs its latest result links, or, when it links none, on the first sentence of that result's comment.
Each list that is not in date or round order puts what needs action first, so failed comes before blocked, blocked before not run and not run before passed.
Bugs go open first, then ready for retest, then Closed, and within each by priority, 1 first and none last, then by the cases each holds.
A Bug's row opens to show its gap: when it counts as fixed, from its Acceptance Criteria, the cases it holds or now passes, and what it does today, from the comment of the newest failed result that links it.
The page never proposes a fix.
Only a Scrum project's Bug has Acceptance Criteria by default, so in an Agile, CMMI or Basic project each Bug or Issue shows "No gap recorded" until the field is added to its type.
To give the points of a case not run their reason, tag its Test Case "Not run:" and the reason, such as "Not run: Waiting on test data".
A point not run whose case has no such tag shows "No reason recorded", and that group comes first, since it is the gap to close.
Every date and time is in your own time zone and names it, while the trend's days are those Analytics counts in the organization's time zone.
The line beside **Refresh** says when the plan was read.
Refresh keeps the page on screen, where it was, while it reads the plan again.

Select **Tabs** for a Summary tab with the headline and what is needed, and one tab per section.
The Bugs tab counts the Bugs that do not meet the exit criteria, with a warning sign, and counts the open Bugs found when there are none.
The page remembers each viewer's choice of view.
The link keeps the plan and the tab, so a shared link opens the same plan on the same tab.
Back and forward in the browser step through the tabs a viewer picked.
The plan picker lists active plans first, and in a project with many plans a box finds one by name or id.

## Export the plan

Select **Word report** or **Excel workbook** beside **Refresh** to download the plan as the page last read it.
The page writes each file in your browser, with no other service.

- The **Word report** gives the headline and who decided it, each exit criterion and what is needed, then every section in the page's order, ready to share or to save as PDF from Word.
- It lists every row of each list the page shortens, and the cases not yet passed.
- Each table holds together on one page, a list too long for a page splits into tables that each have a header row, and a part whose table is too wide turns landscape.
- The **Excel workbook** has one sheet for each table the page shows, with every case, a frozen header row and a filter on each sheet but Summary.
- Each title links to its work item, each id stays a number, and each date is an Excel date in your time zone.
- Neither file holds a formula or the plan's description.
- Text from Azure DevOps, such as a title, a name or a state, appears exactly as Azure DevOps gives it.

Each file is named for the plan and the day the page read it, as `test-plan-41-report-2026-12-03.docx`.
**Print the sign-off sheet** under Sign-off still prints the sheet to sign.

## Set the exit criteria

Select **Exit criteria** to set what the plan must meet.
Everyone who opens the plan sees the same criteria.

- Every Bug of severity 1 to N, or with no severity, is Closed.
- At least N% of the points pass.
- At most N points fail.
- At most N points are blocked.
- At most N points are not run.
- At most N outcomes wait for review.

With nothing saved, the plan needs every Bug it found of severity 1 or 2, or with no severity, to be Closed, every point to have run with none failed or blocked, and no outcome waiting for review.
An outcome waits for review while the band counts it as provisional.
So a plan that has not been tested never reads Go, and neither does a plan with no point that applies, whose run row says nothing has run.
A point left out by decision, marked Not applicable in Azure DevOps, counts toward no criterion and no pass rate.
An Inconclusive, Timeout, Aborted, Error or Warning result counts as failed, and the retest queue, the outcomes waiting for review and Since yesterday show it by its own name.
The pass rate counts each point not run, so it can differ from the Progress report in Test Plans, which counts only the points that ran, and the page says so under the bar.
A Resolved Bug does not meet the exit criteria until it is Closed.
An Issue in a Basic project has no severity, so an open Issue does not meet them either.
A plan whose criteria were saved before 2.0 keeps them as saved, so its Bug criterion counts only a Bug with a severity.
A Bug is a work item whose type is in the project's Bug category.
The page names each by its own type, so an Issue in a Basic project reads as Issue 68.
It counts as Closed when its state is in the Completed or Removed category of its type.
A Bug from another project takes the category its own project gives its state.
A Bug counts toward the exit criteria only when a test result of this plan is associated with it, or when its parent is a work item linked to the plan.
A Bug that the cases test or relate to, such as a fix delivered as a Bug or a defect found in production, is listed under test and does not count toward them.
When a case that fails tests such a Bug and the Bug would not meet the exit criteria, the verdict band warns of it.
The Bugs section also lists any other work item a test result names, such as a custom defect type, which does not count toward them either.
The Bug state that puts a case in the retest queue is a setting, chosen from the states of the project's Bug types.
By default it is their state in the Resolved category, and a Scrum or Basic project, which has none, sets one in the exit criteria.
When the setting names no state the project has, the retest queue says why it stays empty.

![The exit criteria editor with the five default criteria](images/screenshot-criteria-dark.png)

## Light and dark

The page follows your Azure DevOps theme.

## Keyboard and screen readers

- Every control works from the keyboard and shows where the focus is.
- The tabs move with the arrow keys, Home and End.
- The plan picker opens the plan its arrow keys reach once you pause or press Enter, so stepping past plans does not read each one.
- The headline is a heading, and a screen reader says the new headline when Refresh changes it.
- Each chart comes with words or a table, and no outcome is told by color alone.
- The page fits a narrow window, and a wide table scrolls in its own box.

## What it reads and stores

- It reads the plan live, with your own access, each time the page opens.
- It counts the files attached to a case's results only when you open that case, and reads none of the files.
- It reads the tags of the plan's Test Cases and the Priority and Acceptance Criteria of its Bugs, which need no new scope.
- When a work item the plan names is deleted or hidden from your account, the verdict band names it, since another account may see a different verdict.
- It reads a plan with many runs a few reads at a time, and stops only when Azure DevOps has not answered for 60 seconds.
- When Azure DevOps asks it to slow down during a read, it says how long it waits, then reads again.
- It records each sign-off, each change to the exit criteria and each change to the round dates in the Discussion of the plan's work item, so Azure DevOps keeps who made it and when.
- It reads each plan's exit criteria, sign-offs and round dates back from those entries, and stores none of them anywhere else.
- Signing off, changing the exit criteria and setting round dates need permission to edit the plan's work item.
- Each sign-off asks you for Go or No go, with neither chosen for you, and anyone who can edit the plan's work item can sign off.
- A sign-off made before the page asked for a decision shows none, so sign off again to record one.
- Before it records a sign-off, it shows you what the entry will say.
- Your later sign-off replaces your earlier one, and you can withdraw your own with a reason, which the Discussion also keeps.
- It stores your choice of view for you alone.
- A file you export goes only to your browser's downloads, and the extension keeps no copy.
- That file holds the names of testers, assignees and those who signed off, and the Word report names you as the one who exported it.
- Once a file leaves Azure DevOps, Azure DevOps permissions no longer guard it.
- It sends no data anywhere else, and it has no telemetry.
- It needs the scopes **Test management (read)**, **Work items (read and write)** and **Analytics (read)**.
- It writes to work items only to add those Discussion entries to the plan's own work item.
- Azure DevOps grants the scope **Work items (read and write)** for every work item you can edit, not only the plan's.
- The [privacy statement](https://github.com/turnert2005/plan-overview/blob/main/PRIVACY.md) says what it reads, stores and sends.

## Upgrading from 1.x

Version 2.1.0 can change a plan's verdict in five cases.

- A plan with no exit criteria of its own uses the stricter defaults, so an open Bug with no severity, a failed or blocked point, or an outcome waiting for review now keeps it from Go.
- Exit criteria held in the extension's data storage with no entry in the Discussion of the plan's work item are ignored, and the page says so.
- When the page cannot read that Discussion, or the latest exit criteria entry in it, it shows no verdict in place of a wrong one.
- A run whose name starts with Roll-up is left out whenever other runs have a result for each of its points, even when the outcomes differ.
- A Bug from another project counts as Closed or open by the state categories of its own project.

A plan whose criteria were saved before 2.0 keeps them as saved, so only the last four cases apply to it.
Sign-offs held in the extension's data storage with no entry in the Discussion are ignored as well, and the page counts them.

## Source

MIT license. The source is on [GitHub](https://github.com/turnert2005/plan-overview).
