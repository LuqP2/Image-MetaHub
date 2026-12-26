# Image MetaHub survey Worker

The Worker accepts JSON at `POST /v1/survey`. It uses a separate D1 database and a rate limit of five attempts per minute per IP. The IP is used only as a rate-limit key. D1 stores the UTC day, technical fields and explicitly submitted responses. Restrict access to the database and review Cloudflare observability, request logs, log exports and data access before publishing.

## Local verification

From the repository root, run `npm test -- --run __tests__/surveyWorker.test.ts`. The test uses an isolated SQLite database and simulated D1 and rate-limit bindings. With Wrangler available, run the following from this directory to use its local bindings.

```sh
npx wrangler d1 migrations apply imh-survey --local
npx wrangler dev --local
```

For a packaged Electron test, use a separate test database and an HTTPS test endpoint with a certificate trusted by the machine. Use an isolated, synthetic Image MetaHub profile.

## Configure before publishing

1. Run `npx wrangler d1 create imh-survey` from this directory and put its database ID in `wrangler.jsonc`. Confirm the rate-limit namespace is distinct from other services in the account.
2. Apply the migration with `npx wrangler d1 migrations apply imh-survey --remote`, then deploy with `npx wrangler deploy`.
3. Set `SURVEY_ENDPOINT` in `electron/surveyConfig.mjs` to the confirmed HTTPS submission URL ending in `/v1/survey`. An empty value disables both entry points.
4. In a packaged build with a test profile, verify the four paths, the information shown before submission, and successful storage of one synthetic row. Check the Library at 1920×1080 with 125% and 150% scaling, in narrow and wide windows with sidebars open, and with long translations and keyboard navigation.

Use authenticated Wrangler access for aggregate queries. For example:

```sh
npx wrangler d1 execute imh-survey --remote --command "SELECT audience, json_extract(answers, '$.improvement') AS choice, COUNT(*) AS responses FROM survey_responses WHERE survey_version = 1 AND json_extract(answers, '$.improvement') IS NOT NULL GROUP BY audience, choice ORDER BY audience, responses DESC;"
```

Results describe the survey participants and their answers.
