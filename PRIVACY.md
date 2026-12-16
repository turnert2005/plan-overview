# Privacy statement

Test Plan Overview is an extension for Azure DevOps Services, published as scott-turner on the Visual Studio Marketplace.
This statement says what it reads, what it stores and what it sends.
The publisher runs no server, and no data from the extension reaches the publisher.

## What it reads

- It reads only through Azure DevOps, with your own access, each time the page opens.
- It reads the test plan you choose: its suites, test points, runs and results.
- It reads how many files are attached to each result of a case when you open that case, and reads none of the files.
- It reads the work items the plan names or its test results link to, such as its requirements and Bugs, and the Bugs' states a day earlier.
- It reads the tags of the plan's Test Cases, for the reason a point has not run, and the Priority and Acceptance Criteria of its Bugs.
- It reads the Bug types of the plan's project and the states of each type a Bug uses.
- It reads the Discussion of the plan's work item, where it records sign-offs, exit criteria and round dates.
- It reads the plan's outcomes day by day from Analytics, to draw the trend.
- It reads exit criteria and sign-offs that earlier versions stored in the extension's data, when a plan has them.
- It searches the project's test plans for the entries that set the project's retest default, and reads the Discussion of each plan it needs.
- It reads your name and id from Azure DevOps, to say who signs off and who exported a Word report, and to offer round dates only to the plan's owner.

## What it stores

- It adds an entry to the Discussion of the plan's work item each time you sign off, withdraw a sign-off, change the exit criteria, set the plan's round dates or change the project's retest default.
- A sign-off entry holds your name, the role and note you give, your decision of Go or No go, how many exit criteria were not met, the counts it signed off on and how many outcomes waited for review.
- A withdrawal entry holds your name and the reason you give.
- An exit criteria entry holds the criteria and the Bug state that puts a case in the retest queue.
- A retest default entry holds the Bug state that puts a case in the retest queue for each plan of the project with no exit criteria of its own.
- A round dates entry holds each round's first and last day and the time zone of the plan's owner.
- Azure DevOps keeps who made each entry and when, as it does for any change to a work item.
- Those entries are part of the work item's history, so they stay when the extension is removed.
- It stores your choice of view in the extension's data in Azure DevOps, for you alone.
- It puts the plan's id and the open tab in the page's URL, so a link or a reload opens the same view.
- Apart from a file you export, it stores nothing in your browser and sets no cookies.

## What you export

- **Word report** and **Excel workbook** write a file of the plan in your browser, and your browser saves it with your downloads.
- The extension keeps no copy of the file and sends it nowhere.
- The file holds the names of testers, assignees and those who signed off, and the Word report names you as the one who exported it.
- Once the file leaves Azure DevOps, Azure DevOps permissions no longer guard it, so share it as you would share the plan.

## What it sends

- It sends requests only to your Azure DevOps organization and its Analytics service.
- The page's content security policy blocks requests to any other address.
- It sends no data anywhere else, and it has no telemetry.

## Questions

To ask about this statement, open an issue at https://github.com/turnert2005/plan-overview/issues.
