# Plan Overview

An Azure DevOps extension that adds a **Plan Overview** page to the Test Plans group, beside Progress report.
It shows one test plan at a time: whether it can go live, and what it still needs before it can.

## Status

In development, version 0.1.0, not yet published.
See `docs/plans/plan-overview-v1.md` for the plan, its decisions and its tasks.

## How it works

| Part | File | What it does |
|---|---|---|
| Facts and counts | `src/model.ts` | Sorts outcomes, counts each suite's points and counts each case's runs. |
| Go/no-go | `src/gonogo.ts` | Finds the Bugs that hold the go-live, checks each exit criterion and reads a team's saved settings. |
| Page | `src/hub.ts` | Connects the parts to Azure DevOps. |
| Preview | `src/preview.ts` | Draws the page with an invented plan, for a check on screen. |

A team's exit criteria are stored once per plan in the extension's own data storage, as `{ version: 1, criteria: [...], readyForRetest: "Resolved" }`.
With nothing saved, the plan has one criterion: no Bug of severity 1 or 2 that is not Closed.
A Resolved Bug still holds the go-live until it is Closed.

## Local build

```bash
npm install
npm test           # outcomes, counts, the go/no-go and saved settings
npm run typecheck
npm run preview    # screenshots of static/preview.html in light and dark, to out/preview/
npm run package    # tests, build, then a .vsix in out/
```

`npm run preview` uses the installed Google Chrome through Playwright, headless.

`npm run publish:dev` publishes a private copy, with any extra tfx arguments after `--`, such as `--share-with <organization>`.
It goes public only with `--public`.
It reads the publish token from `.env`, as `.env.example` shows.

## Provenance

An independent implementation by Scott Turner, MIT license.

## Version History

| Version | Date | Description |
|---------|------|-------------|
| 0.1.0 | In development | The data model and the go/no-go, with tests. |
