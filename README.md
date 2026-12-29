# Hotel Rate Comparator

Search for a city and dates, and get the cheapest hotel from two suppliers.
The suppliers can be slow or broken, so [Temporal](https://temporal.io) runs the search: it calls both at the same time, retries failures, stops waiting for slow ones, and cancels when the user cancels.

```
React page --> Express API --> Temporal workflow --+--> Supplier A
(port 5173)    (port 3001)     (run by the worker)  +--> Supplier B
                                                         (port 4000)
```

**Stack:** React + Vite, Node.js + Express, Temporal TypeScript SDK, Jest. Everything is in TypeScript.

## Setup

You need **Node.js 22.12 or newer**. Docker is not needed.

```bash
npm install
npm run dev
```

Open **http://localhost:5173**. The Temporal Web UI is at **http://localhost:8233**.

The first run downloads the official Temporal CLI, so it needs internet and takes a little longer. The worker prints "Waiting for Temporal..." until it is ready.

### Run each part in its own terminal

| Command | What it starts | Port |
|---|---|---|
| `npm run temporal` | Local Temporal server and Web UI | 7233, 8233 |
| `npm run suppliers` | Mock Supplier A and B | 4000 |
| `npm run worker` | Temporal worker | - |
| `npm run backend` | API | 3001 |
| `npm run frontend` | React page | 5173 |

### If the Temporal download is blocked

Install the [Temporal CLI](https://docs.temporal.io/cli) yourself and run `temporal server start-dev` in place of `npm run temporal`. For the tests, set the `TEMPORAL_CLI_PATH` environment variable to the CLI's full path.

## Tests

```bash
npm test
```

The app does not need to be running. The tests start their own Temporal server.

| # | Scenario | Expected |
|---|---|---|
| 1 | Supplier A cheaper | A's result |
| 2 | Supplier B cheaper | B's result |
| 3 | Same rate | Supplier A |
| 4 | A fails, B succeeds | B's result |
| 5 | Both fail | Error |
| 6 | One returns empty | The other result |
| 7 | Both return empty | "No hotels found" |
| 8 | One supplier takes more than 5s | It is cancelled, the other result is used |
| 9 | A fails twice, then works | A's result, on the third try |
| 10 | User cancels | Workflow and both supplier calls stop |

- `workflow.test.ts`: all 10 scenarios, with the real workflow and fake supplier answers
- `integration.test.ts`: the full path from HTTP request to mock suppliers, with nothing faked
- `selectBestRate.test.ts` and `parseSearch.test.ts`: unit tests

## Try the scenarios in the browser

Use the **Test the suppliers** box on the page to choose how each supplier behaves.

With both suppliers working: Pune gives Supplier B, Mumbai gives Supplier A, and Goa is a tie, so it gives Supplier A. Any other city has no hotels.

## API

`POST /api/search-hotels`

```json
{
  "city": "Pune",
  "checkIn": "2027-01-05",
  "checkOut": "2027-01-07",
  "simulate": { "A": "ok", "B": "timeout" }
}
```

`simulate` is optional. Values: `ok`, `delay` (2s), `timeout` (15s), `empty`, `error`, `flaky` (fails twice, then works).

| Status | Meaning |
|---|---|
| 200 | `status` is `found` (with `hotel`) or `not_found` (with "No hotels found") |
| 400 | Wrong input |
| 502 | Both suppliers failed |
| 503 | Temporal is not reachable |
| 504 | The search did not finish in 30 seconds, for example because no worker is running |

Mock suppliers: `GET /supplierA/hotels` and `GET /supplierB/hotels` with `city`, `checkIn`, `checkOut` and optional `mode`.

## How it works

- **5 second limit:** each supplier gets 5 seconds in total, including retries. After that its activity is cancelled, which also drops its HTTP call.
- **Retries:** up to 3 attempts, waiting 200ms and then 400ms. Errors with a 4xx status are not retried, because the same request would fail again.
- **User cancel:** the Cancel button closes the HTTP request. The API notices this and cancels the workflow.
- **Compiling the workflow:** Temporal's default compiler (swc) did not load on my Windows laptop, so `webpackConfig.ts` uses the normal TypeScript compiler instead.

## Folders

```
backend/src/api        /api/search-hotels and input checks
backend/src/temporal   workflow, activity, worker, local Temporal server
backend/src/suppliers  mock Supplier A and B
backend/src/shared     types, settings, picking the cheapest hotel
backend/tests          tests
frontend/src           React page
```

## Assumptions

- "Best rate" means the one cheapest hotel across both suppliers.
- Prices are in INR and cover the whole stay.
- If one supplier fails and the other is empty, the answer is "No hotels found", and the page says which supplier did not respond.
- "No hotels found" is a normal answer (HTTP 200), not an error.

## Known limitations

- Hotels are fixed sample data for Pune, Mumbai and Goa. The suppliers do not check room availability.
- The same hotel is not matched between suppliers. Only prices are compared.
- The API waits for the result in one HTTP request, so refreshing the page cancels the search.
- The local Temporal server keeps its data in memory, so workflow history is lost when it stops.
- `simulate` is only for demos and tests. A real product would not let users control it.
- There is no login, rate limiting or automated frontend test.
