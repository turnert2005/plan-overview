# Privacy statement

Test Plan Overview is an extension for Azure DevOps Services, published as scott-turner on the Visual Studio Marketplace.
This statement says what it reads, what it stores and what it sends.
The publisher runs no server, and no data from the extension reaches the publisher.

## What it reads

- It reads only through Azure DevOps, with your own access, each time the page opens.
- It reads the test plan you choose: its suites, test points, runs and results.
- It reads the work items the plan names, such as its requirements and Bugs, and their states a day earlier.
- It reads the Bug types of the plan's project and the states of each type a Bug uses.
- It reads the Discussion of the plan's work item, where it records sign-offs and exit criteria.
- It reads the plan's outcomes day by day from Analytics, to draw the trend.
- It reads exit criteria and sign-offs that earlier versions stored in the extension's data, when a plan has them.
- It reads the project's retest default from the extension's data, and the Discussion entry of the work item it points to.
- It reads your name and id from Azure DevOps, to say who signs off.

## What it stores

- It adds an entry to the Discussion of the plan's work item each time you sign off, withdraw a sign-off, change the exit criteria or change the project's retest default.
- A sign-off entry holds your name, the role and note you give, the verdict, the counts it signed off on and how many outcomes waited for review.
- A withdrawal entry holds your name and the reason you give.
- An exit criteria entry holds the criteria and the Bug state that puts a case in the retest queue.
- A retest default entry holds the Bug state that puts a case in the retest queue for each plan of the project with no exit criteria of its own.
- Azure DevOps keeps who made each entry and when, as it does for any change to a work item.
- Those entries are part of the work item's history, so they stay when the extension is removed.
- It stores your choice of view in the extension's data in Azure DevOps, for you alone.
- It stores, in the extension's data in Azure DevOps, the project's retest default with the ids of the work item and the entry that set it.
- It puts the plan's id and the open tab in the page's URL, so a link or a reload opens the same view.
- It stores nothing in your browser and sets no cookies.

## What it sends

- It sends requests only to your Azure DevOps organization and its Analytics service.
- The page's content security policy blocks requests to any other address.
- It sends no data anywhere else, and it has no telemetry.

## Questions

To ask about this statement, open an issue at https://github.com/turnert2005/plan-overview/issues.
