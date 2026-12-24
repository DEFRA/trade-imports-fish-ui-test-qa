# trade-imports-fish-ui-test-qa

End-to-end tests for the fish **importer** and **inspector** services. They use [Playwright](https://playwright.dev) with JavaScript, and run in the Defra Core Delivery Platform (CDP) or on your own machine.

The setup follows [DEFRA/trade-imports-ins-tests](https://github.com/DEFRA/trade-imports-ins-tests) as closely as possible. That repo uses TypeScript, and this one uses plain JavaScript.

- [Status](#status)
- [Quick start](#quick-start)
- [How the tests are organised](#how-the-tests-are-organised)
- [Running tests](#running-tests)
- [Adding a test](#adding-a-test)
- [Reports and failures](#reports-and-failures)
- [Running in CDP](#running-in-cdp)
- [Code quality](#code-quality)
- [Licence](#licence)

## Status

| Area                                                  | State                                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Tests (importer and inspector)                        | Working. They run against the CDP `test` environment.                                 |
| Playwright config, reports and the `FAILED` marker    | Working and checked locally.                                                          |
| `entrypoint.sh` and the `PROFILE` setting             | Working locally and in a local Docker container. Not yet run in the CDP Portal.       |
| Dockerfile                                            | Working. Built and run locally on the Playwright image, and the tests pass inside it. |
| **CDP Portal run and S3 publishing**                  | **Not tested.** It needs the suite registered in the portal and a merge to `main`.    |
| **Running against local services**                    | **Not tested.** The inspector's local port (`3001`) is a guess and needs confirming.  |
| Checks on pull requests                               | Format and lint only. The tests do not run on GitHub.                                 |
| Extra suites (accessibility, cross-browser, security) | Not included. The reference repo has them.                                            |

## Quick start

You need [Node.js](https://nodejs.org) `>= 24` (see `.nvmrc`; with [nvm](https://github.com/nvm-sh/nvm) run `nvm use`).

```bash
npm install
npx playwright install chromium
cp .env.example .env   # then set ENVIRONMENT=test and DEFRA_ID_STUB_PASSWORD in .env
npm test
```

On Windows PowerShell, use `Copy-Item .env.example .env` in place of `cp`.

The Playwright config loads `.env` automatically, both for terminal runs and for the VS Code Testing panel. `.env` is git-ignored and Docker-ignored, so the password stays on your machine. Variables set in your terminal take priority over `.env`, so `ENVIRONMENT=test npm test` still works for a one-off run.

`ENVIRONMENT=test` points the tests at the CDP `test` environment, which is reachable without a VPN. All the variables the tests read are listed in `.env.example`.

### Sign-in

Both services sign in through the [Defra ID stub](https://github.com/DEFRA/trade-imports-defra-id-stub): `/auth/sign-in` redirects to the stub's Government Gateway form (user ID and password). Users in more than one organisation then choose one, and the stub returns them to the service.

- **Inspector:** the organisation decides which port's consignments the inspector sees.
- **Importer:** the user needs the `Notifier` (importer) or `Agent` role, and drafts belong to their organisation. "I sign out" uses the Sign out button on `/account`. "I am signed in as" clears the stub's cookies first, so it always shows the stub's form, while the importer's own cookies (and the current draft) are kept.

Every stub user shares one password. The tests read it from `DEFRA_ID_STUB_PASSWORD`. Never commit it. Ask the team for the CDP `test` value. Locally the stub uses `Password123`. Scenarios name the stub's seeded users, and their user IDs live in `utils/defra-id-users.js`:

| User             | Organisation                      | Used for                                                    |
| ---------------- | --------------------------------- | ----------------------------------------------------------- |
| Mark Baker       | Port of Grimsby                   | Most inspector scenarios                                    |
| Tamsin Carpenter | Port of Dover                     | Port scoping                                                |
| Helen Fisher     | Port of Grimsby and Port of Dover | Choosing an organisation                                    |
| Oliver Cooper    | Alder Foods Ltd (Notifier)        | Default importer; inspector rejected sign-in (no role, 403) |
| Priya Weaver     | Birch Foods Ltd (Notifier)        | A second importer, to check drafts are not shared           |
| Andrew Farmer    | Gatwick Airport (Agent)           | An importer agent                                           |

The password never goes into the browser. Traces record filled values, page snapshots and network requests, and Allure step names include filled values. So `SignInPage.signIn` fills in the user ID in the browser but submits the form from Node (`utils/playwright/submit-form-outside-browser.js`). The browser then follows the stub's redirect. Only fill a non-secret value into a browser form, like the incorrect-password scenario does.

## How the tests are organised

**The folder a test is in decides which service it tests.**

| Folder             | Service                            | Address when `ENVIRONMENT=test`                                     |
| ------------------ | ---------------------------------- | ------------------------------------------------------------------- |
| `tests/importer/`  | `trade-imports-fish-importer-fe`   | `https://trade-imports-fish-importer-fe.test.cdp-int.defra.cloud`   |
| `tests/inspector/` | `trade-imports-fish-inspection-fe` | `https://trade-imports-fish-inspection-fe.test.cdp-int.defra.cloud` |
| `tests/e2e/`       | Both, starting with the importer   | Both of the above                                                   |

This lets the importer and inspector teams share one repo without their tests interfering with each other.

`tests/e2e/` holds journeys that cross both services. Their `page` is the importer service, so every importer step works unchanged. The inspector's part runs in a separate browser session, `inspectorPage` (see `fixtures/index.js`), using the E2E steps in `steps/e2e/`.

```text
tests/                   the tests, written in Gherkin (*.feature), one folder per service
  importer/
    home-page.feature
    guidance-page.feature
    transport-details-page.feature
    consignment-details-page.feature
  inspector/
    sign-in-page.feature
    dashboard-access.feature
    dashboard.feature
  e2e/
    importer-to-inspector.feature
steps/                   step definitions (Given / When / Then), one file per page, mirroring tests/
pages/                   page objects: one class per page, mirroring tests/
  base-page.js           shared actions (open a page, cookie banner, heading)
fixtures/index.js        the `test` every step file imports; sets the base address from the folder
utils/playwright/        config helpers and the CDP FAILED-file reporter
playwright.config.js     Playwright settings: browser, timeouts, retries, reporters
.features-gen/           generated Playwright specs (git-ignored, made by `bddgen`)
entrypoint.sh            what CDP runs in the container
bin/publish-tests.sh     uploads the report to S3 (CDP)
```

Tests are written as plain-English scenarios (BDD) using [playwright-bdd](https://github.com/vitalets/playwright-bdd). `bddgen` turns each `.feature` file into a Playwright spec in `.features-gen/`, keeping the same folders, and Playwright runs those. `npm test` does this for you.

Feature files are grouped by page or behaviour. The inspector dashboard features cover access and port-scoped results, summary and tab counts, filtering and clearing filters, and the no-results search state.

## Running tests

| Command                                  | What it does                                          |
| ---------------------------------------- | ----------------------------------------------------- |
| `npm test`                               | Runs every UI suite (importer, inspector and e2e)     |
| `npm run test:importer`                  | Runs only the importer tests                          |
| `npm run test:inspector`                 | Runs only the inspector tests                         |
| `npm run test:e2e`                       | Runs only the importer-to-inspector journeys          |
| `npm run test:headed`                    | Runs with a visible browser, so you can watch         |
| `npx playwright test --ui`               | Opens Playwright's interactive UI, good for debugging |
| `npx playwright test --grep "@importer"` | Runs only tests with that tag                         |

Set `ENVIRONMENT` first for all of these (see [Quick start](#quick-start)).

- **Without `ENVIRONMENT`,** the tests expect the services running locally: importer on `http://localhost:3000` and inspector on `http://localhost:3001`. The inspector port is unconfirmed and this mode is untested.
- **`prod` is refused.** The tests never run against production.

### Running just some tests

| Want to run            | Command                                                                 |
| ---------------------- | ----------------------------------------------------------------------- |
| One scenario, by title | `npx bddgen; npx playwright test -g "Guidance page"`                    |
| A group, by tag        | `npx bddgen; npx playwright test --grep "@importer"`                    |
| One feature            | `npx bddgen; npx playwright test importer/home-page`                    |
| One folder (one team)  | `npm run test:importer`, `npm run test:inspector` or `npm run test:e2e` |
| Everything             | `npm test`                                                              |

Run `npx bddgen` before `npx playwright test`, so the generated specs match your `.feature` files. `npm test` does it for you. On Mac or Linux use `&&` in place of `;`.

Use `@importer` and `@inspector` at the top of a `.feature` file to identify the service.

Add `--headed` to any command to watch the browser, or `--debug` to step through.

`npm test` generates the specs and clears old results first, so the report is clean. `npx playwright test` does neither.

To see the result, the terminal shows a tick or cross per test. For the full report run `npx playwright show-report` (press `Ctrl+C` to stop it).

### Inspector dashboard tests

To run just the dashboard results scenarios against CDP `test`, set `ENVIRONMENT=test`, then run:

```bash
npx bddgen && npx playwright test inspector/dashboard.feature.spec.js
```

### Inspector test data

The inspector service shows submitted importer notifications from the backend, scoped to the signed-in inspector's port. The inspector tests do not rely on existing data: they submit the notifications they need through the importer service, as Oliver Cooper (Alder Foods Ltd), the first time a scenario needs one. Each is submitted once per run and shared by every worker. They are defined in `utils/submitted-notifications.js`:

| Name           | Port    | What it has                                                                                      |
| -------------- | ------- | ------------------------------------------------------------------------------------------------ |
| `grimsby`      | Grimsby | One commodity and one catch certificate, arriving tomorrow                                       |
| `grimsbyMulti` | Grimsby | Two commodity codes, three species and three catch certificates, arriving the day after tomorrow |
| `dover`        | Dover   | One commodity and one catch certificate, arriving tomorrow                                       |

In a feature file, write a notification's name in braces where its reference goes, for example `I open consignment "{grimsby}"`. `{grimsby:certificate 2}` is the ID of its second catch certificate, `{grimsby:suffix}` is its reference without the `GBN-FIS-` prefix, and `{grimsby:arrival date}` is the arrival date it was submitted with (`YYYY-MM-DD`). Compare arrival dates against that token rather than recalculating them, so a run that crosses midnight, or the UK and UTC days differing, cannot fail a correct submission.

The notifications stay in the `test` environment and accumulate, so dashboard scenarios check what is shown (order, filters, the named notifications) rather than exact lists or counts.

Scenarios that need data the backend does not store or return yet are marked `@fixme`, so Playwright skips them rather than reporting them as failures. Each has a comment saying what it needs: other inspection statuses or completed notifications, risk flags and warnings, evidence other than catch certificates, catch certificate details beyond the reference, an arrival without a time, or an overdue arrival. Remove the tag once the backend provides that data.

Some scenarios are also marked `@fixme` because of app bugs on CDP `test`: the Dover dashboard returns 502 (Tamsin Carpenter, and Helen Fisher for Port of Dover), and **View original document** returns 500. Remove those tags once the bugs are fixed. The e2e journey in `tests/e2e/` is not skipped for the 500: it only checks that the original document opens in a new tab. Add the status and PDF checks there when the bug is fixed.

### Running tests from VS Code

1. Install the **Playwright Test for VS Code** extension (publisher Microsoft, `ms-playwright.playwright`).
2. Create your `.env` (see [Quick start](#quick-start)). The extension does not see variables you set in a terminal, but the Playwright config reads `.env` for it. If you prefer, you can set the same variables in `.vscode/settings.json` under `playwright.env` instead. `.vscode` is git-ignored.

3. Open the **Testing** panel (flask icon). Click the ▶ next to a test, a file or a folder to run it.

**The panel runs the generated specs in `.features-gen/`.** After you edit a `.feature` file or a step, the panel runs the old version until the specs are regenerated. Either run `npx bddgen` after each edit, or start `npm run bddgen:watch` in a terminal once and leave it running. It regenerates whenever you save a file in `tests/`, `steps/` or `pages/`.

If a test fails with `ERR_CONNECTION_REFUSED` on `localhost:3000`, `ENVIRONMENT` is not set. Check step 2, then run **Developer: Reload Window**.

### Jumping from a step to its code

1. Install the **Cucumber** extension (publisher Cucumber, `CucumberOpen.cucumber-official`).
2. Add these to `.vscode/settings.json`, next to `playwright.env`:

   ```json
   {
     "cucumber.features": ["tests/**/*.feature"],
     "cucumber.glue": ["steps/**/*.js"]
   }
   ```

3. In a `.feature` file, `Ctrl+click` a step (or press `F12`) to open its definition in `steps/`.

## Notification API tests

The API suite checks `POST /notifications`: a valid vessel draft returns `201`, an identical request with the same idempotency key returns `200` and the same draft, and changing the transport mode while reusing the key returns `409`. It uses Playwright's `request` fixture without a browser. The `Idempotency-Key` is a generated UUID, not a Developer API Key. Each test leaves one synthetic draft in the target environment.

The supporting-document specs (`register-document-upload`, `record-document-set`, `get-documents`, `delete-document` and `document-access`) check the FISB-248 document metadata routes. They send metadata only: no files are uploaded and no S3 objects are created. They need a backend that includes FISB-248.

`document-access` checks that organisations can't read or change each other's documents, and that a draft's documents stay separate from the same organisation's other drafts. Each test creates two drafts for `test-org-north-quay-seafood` and one for `test-org-south-harbour-fish`.

A test whose expected result hasn't been agreed yet still runs its checks, then ends by failing with `UNRESOLVED: <question>` (see `unresolved()` in `api-tests/documents.js`). Replace that step with the agreed assertion once the question is answered.

- **Local:** Start the arrival-details backend on port `8085`, set `ENVIRONMENT=local`, and run `npm run test:api`.
- **CDP:** Select the `test` environment and `PROFILE=api` in `trade-imports-fish-ui-test-qa` once the updated suite image is available. The runner must reach the backend's internal URL directly; do not use the ephemeral protected endpoint or a Developer API Key.

## Supporting documents tests

`tests/importer/supporting-documents-page.feature` covers FISB-78, FISB-56 and FISB-79. The files it uploads are generated by `utils/supporting-documents.js`, so none are stored in the repo.

- **Unresolved checks:** a scenario whose expected result is not yet confirmed runs as normal and ends with `Then this check is unresolved: "<question>"`. That step always fails, so the question stays visible. When the question is answered, replace the step with the real assertion.
- **Commented-out scenarios:** these need FISB-56 or FISB-79, which are not built yet. Each has a comment saying when to re-enable it.
- **Local runs:** the frontend needs the CDP uploader and its Floci (local AWS) resources. Start it with `CDP_UPLOADER_URL=http://localhost:7337` and `CDP_DOCUMENTS_BUCKET=trade-imports-fish-documents`. If uploads fail with "We could not start the upload", the Floci queues, bucket and table are missing. Its init script needs bash, which the container does not have. Run `docker exec <floci container> sh /etc/floci/init/start.d/10-setup-resources.sh` after each Floci start.

## Adding a test

1. Write the scenario in the folder for its service, named `<page>.feature`, such as `tests/importer/guidance-page.feature`. Put a tag such as `@importer` or `@inspector` on the first line.
2. Write each new step in `steps/`. Import `test` and `expect` from `#fixtures`, not from `@playwright/test`, and create the steps with `createBdd(test)`. This is what sets the right base address.
3. Put page locators and actions in a class in `pages/`, mirroring the same folder. It extends `BasePage`. Steps call these classes and should not hold locators.
4. Run `npx bddgen`, then the test.

```gherkin
@importer
Feature: Guidance page

  Scenario: Guidance page shows its heading
    Given I open the guidance page
    Then the page heading is "Submit your seafood import notification"
```

```js
import { createBdd } from 'playwright-bdd'
import { test, expect } from '#fixtures'
import { GuidancePage } from '#pages/importer/guidance-page.js'

const { Given, Then } = createBdd(test)

Given('I open the guidance page', async ({ page }) => {
  await new GuidancePage(page).open()
})

Then('the page heading is {string}', async ({ page }, heading) => {
  await expect(new GuidancePage(page).pageHeading()).toHaveText(heading)
})
```

Reuse an existing step where the wording matches. Some scenarios only check the URL, because the page they reach is still being built. Each says so in a comment, and should be extended when the page is ready.

## Reports and failures

After a run:

- `npx playwright show-report` opens the Playwright report.
- `npm run report` builds the Allure report into `allure-report/`.
- `npm run clean` deletes the old results, reports and `FAILED` file.

**The `FAILED` file** is how CDP knows a run failed. Our reporter in `utils/playwright/failed-suite-reporter.js` writes it when a test fails. A test that fails and then passes on its retry counts as flaky and does not fail the run. Each test is retried once.

## Running in CDP

> **Not finished.** See [Status](#status). The steps below describe how it is meant to work.

CDP builds a Docker image from this repo, and the portal runs it as a test suite. `entrypoint.sh` is what runs inside the container:

1. Cleans old results.
2. Runs the tests chosen by `PROFILE`.
3. Builds the Allure report, with a fallback page if that fails.
4. Uploads the report to S3 using `bin/publish-tests.sh`.
5. Exits with 1 if a `FAILED` file exists, otherwise 0.

The `FAILED` file is written when a test fails, no results were recorded, the profile is unknown, or the report cannot be built.

The inspector tests need `DEFRA_ID_STUB_PASSWORD`. Add it as a secret on the test suite in the CDP Portal for each environment it runs in.

### Choosing what runs: `PROFILE`

The CDP Portal sets `PROFILE` to choose a suite:

| `PROFILE`                      | Runs                                         |
| ------------------------------ | -------------------------------------------- |
| not set, or `default`          | Every UI suite (importer, inspector and e2e) |
| `importer` or `importer:e2e`   | Only `tests/importer/`                       |
| `inspector` or `inspector:e2e` | Only `tests/inspector/`                      |
| `api`                          | Only `api-tests/`                            |
| anything else                  | Fails, writes `FAILED`, still gives a report |

**If `PROFILE` is not set, both teams' tests run, including `tests/e2e/`,** so a failure in one team's tests fails the other team's run. Set a profile to run only your own. There is no profile for `tests/e2e/` alone yet.

### What CDP requires

1. The service builds as a Docker image through `.github/workflows/publish.yml`, which only runs when something is merged to `main`.
2. The entrypoint exits 0 when the suite passes and non-zero when it fails.
3. The report is published to S3 using `./bin/publish-tests.sh`.

### Running the Docker image locally

```bash
docker build --platform=linux/amd64 -t fish-ui-tests .
docker run --rm -e ENVIRONMENT=test -e PROFILE=importer fish-ui-tests
```

`--platform=linux/amd64` is needed because the AWS CLI in the image is amd64 only. Locally the container exits with 1 even when the tests pass, because `RESULTS_OUTPUT_S3_PATH` is not set and the report cannot be uploaded. On Windows, `entrypoint.sh` and `bin/publish-tests.sh` must have LF line endings, or the container fails with `no such file or directory`.

### Still to do

- Check with the platform team that the suite is registered in the portal, and how profiles are set up for it.
- Decide how to test the image before merging. `publish.yml` only builds on `main`, while the reference repo also has a branch-publish workflow.

## Code quality

| Command                | What it does                        |
| ---------------------- | ----------------------------------- |
| `npm run lint`         | Checks the code with ESLint         |
| `npm run format:check` | Checks the formatting with Prettier |
| `npm run format`       | Fixes the formatting                |

Both run on every pull request. The repo also has a Husky pre-commit hook that runs them before each commit, but it is **not installed automatically**, because `.npmrc` sets `ignore-scripts=true`. Install it once with `npm run setup:husky`.

## Licence

THIS INFORMATION IS LICENSED UNDER THE CONDITIONS OF THE OPEN GOVERNMENT LICENCE found at:

<http://www.nationalarchives.gov.uk/doc/open-government-licence/version/3>

The following attribution statement MUST be cited in your products and applications when using this information.

> Contains public sector information licensed under the Open Government licence v3

### About the licence

The Open Government Licence (OGL) was developed by the Controller of Her Majesty's Stationery Office (HMSO) to enable
information providers in the public sector to license the use and re-use of their information under a common open
licence.

It is designed to encourage use and re-use of information freely and flexibly, with only a few conditions.
