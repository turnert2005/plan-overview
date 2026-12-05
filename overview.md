# Plan Overview

A test plan's Progress report says how many points passed.
It does not say whether the plan can go live, or what it still needs before it can.
Plan Overview adds a **Plan Overview** page to the Test Plans group that answers both for one plan at a time.

![The go/no-go and the What is needed band of a sample plan, in the dark theme](images/screenshot-dark.png)

## What it shows

The page opens on one view of the whole plan.
Its top holds the go/no-go and a **What is needed** band: the Bugs that hold the go-live, the blocked cases and the retest queue, each with its owner.

- **Outcomes**, such as "9 of 10 applicable points pass (90%)", for the plan and for each suite.
- **Trend**, the plan's outcomes day by day from Analytics, with a forecast of the points that pass by the plan's end date.
- **Bugs** that the plan's tests found, ranked by cases blocked, and apart from them the Bugs its cases only test, each with severity, state, target date and cases.
- **Retest queue**, the cases whose Bugs are ready for a retest.
- **Blocked**, what each blocked case waits on and who owns it.
- **Linked work items**, the work items linked to the plan, of any type.
- **Since yesterday**, the outcomes and Bug states that changed in the last 24 hours.
- **Builds and configurations**, the outcomes on each, where a roll-up run that records results again for a sign-off does not count them twice.
- **Sign-off**, who signed off, when and on what counts, with a sheet to print.

![The Bugs section, with the three Bugs that hold the go-live first](images/screenshot-bugs-dark.png)

![The builds, the configurations and a No go sign-off](images/screenshot-signoff-dark.png)

Select **Tabs** for a Summary tab and one tab per section.
The page remembers each viewer's choice of view.
The link keeps the plan, so a shared link opens the same plan.

## Set the exit criteria

Select **Exit criteria** to set what the plan needs to go live.
Everyone who opens the plan sees the same criteria.

- Every Bug of severity 1 to N is Closed.
- At least N% of the points pass.
- At most N points fail.
- At most N points are blocked.
- At most N points are not run.

With nothing saved, the plan has two criteria: no Bug it found of severity 1 or 2 that is not Closed, and no point not run.
So a plan that has not been tested never reads Go.
A Resolved Bug still holds the go-live until it is Closed.
A Bug counts as Closed when its state is in the Completed or Removed category, so the rule fits any process.
A Bug holds the go-live only when a test result of this plan is associated with it.
A Bug that the cases test or relate to, such as a fix delivered as a Bug or a defect found in production, is listed under test and does not hold it.
The Bug state that puts a case in the retest queue is a setting, Resolved by default.

![The exit criteria editor with the two default criteria](images/screenshot-criteria-dark.png)

## Light and dark

The page follows your Azure DevOps theme.

## What it reads and stores

- It reads the plan live, with your own access, each time the page opens.
- It stores each plan's exit criteria and sign-offs in the extension's own data storage in your organization.
- It first records each sign-off and each change to the exit criteria in the Discussion of the plan's work item, so Azure DevOps keeps who made it and when.
- Signing off and changing the exit criteria need permission to edit the plan's work item.
- It stores your choice of view for you alone.
- It sends no data anywhere else, and it has no telemetry.
- It needs the scopes **Test management (read)**, **Work items (read and write)** and **Analytics (read)**.
- It writes to work items only to add those Discussion entries to the plan's own work item.

## Source

MIT license. The source is on [GitHub](https://github.com/turnert2005/plan-overview).
