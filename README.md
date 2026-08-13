# LumenTrail

**A policy-first AI browser research agent with a verifiable evidence trail.**

LumenTrail gives an AI model a real, isolated Playwright browser while keeping the action surface deliberately narrow. It can search, navigate, read, follow ordinary links, use search-like fields, and collect exact excerpts. It cannot log in, purchase, upload, download, execute arbitrary page scripts, or access private networks.

The result is not just an answer. Every accepted finding is tied to a source URL, capture time, verbatim excerpt, and SHA-256 content hash.

> 中文简介：LumenTrail 让 AI 在独立浏览器中检索和阅读公开网页，并把结论绑定到可核验的原文证据。默认阻止登录、付款、上传、下载、内网访问和任意脚本执行。

## Why this project exists

Browser agents usually optimize for how many actions they can perform. LumenTrail optimizes for a different question: **how much useful web research can an agent complete while every action remains constrained and every conclusion remains inspectable?**

Key capabilities:

- real browser operation through an isolated, non-persistent Playwright context;
- current OpenAI Responses API function-calling loop with strict JSON schemas;
- search, navigation, semantic element references, and live Server-Sent Events;
- DNS-aware SSRF protection that blocks local, private, link-local, and reserved destinations;
- research-only field and link policy—no arbitrary selectors or JavaScript execution exposed to the model;
- prompt-injection signals and hard separation of web content as untrusted source material;
- evidence acceptance only when the exact normalized excerpt exists in the latest page snapshot;
- Markdown reports with numbered sources, timestamps, verbatim excerpts, and content hashes;
- a local-first, dependency-light mission-control UI with no third-party browser assets.

## Architecture

```mermaid
flowchart TD
    UI["Mission-control UI"] --> API["Fastify API + task queue"]
    API --> LOOP["Responses tool loop"]
    LOOP --> GATE["Policy tool gateway"]
    GATE --> BROWSER["Isolated Playwright context"]
    BROWSER --> WEB["Public web"]
    GATE --> LEDGER["Evidence ledger"]
    LEDGER --> REPORT["Cited Markdown report"]
    API --> UI
```

The model never receives Playwright, CSS selectors, filesystem access, a shell, secrets, or a generic HTTP client. It receives ten strict tools implemented by the application. `parallel_tool_calls` is disabled because browser state is sequential. Responses are sent with `store: false`, and prior output items are supplied explicitly for the next tool turn.

The implementation follows the current [OpenAI function-calling guide](https://developers.openai.com/api/docs/guides/function-calling) and Playwright's documentation for [isolated browser contexts](https://playwright.dev/python/docs/api/class-browsercontext), [network interception](https://playwright.dev/python/docs/network), and resilient [user-facing locators](https://playwright.dev/python/docs/locators).

See [docs/architecture.md](docs/architecture.md) and [docs/threat-model.md](docs/threat-model.md) for the detailed design.

## Quick start

Requirements:

- Node.js 22 or newer (Node 24 recommended)
- an OpenAI API key with access to the configured model
- enough disk space for Playwright Chromium

```bash
npm install
npm run browser:install
cp .env.example .env
```

Set `OPENAI_API_KEY` in `.env`, then run:

```bash
npm run dev
```

Open <http://127.0.0.1:8787>. The API key stays server-side and is never returned by `/api/config` or delivered to the controlled browser.

For a production build:

```bash
npm run check
npm run start
```

`npm run start` expects `npm run build` to have already produced `dist/`.

## Configuration

| Variable | Default | Purpose |
|---|---:|---|
| `OPENAI_API_KEY` | — | Required server-side credential |
| `OPENAI_MODEL` | `gpt-5.6` | Responses API model |
| `HOST` | `127.0.0.1` | Bind address |
| `PORT` | `8787` | HTTP port |
| `HEADLESS` | `true` | Playwright display mode |
| `MAX_CONCURRENT_TASKS` | `2` | In-process concurrency ceiling |
| `DEFAULT_MAX_STEPS` | `16` | Default model/tool step budget |
| `MAX_PAGE_CHARS` | `24000` | Visible-text limit per observation |
| `BROWSER_TIMEOUT_MS` | `20000` | Action and navigation timeout |
| `SEARCH_URL_TEMPLATE` | Google query URL | Browser-based discovery template; must contain `{query}` |

Task-level domain allowlists accept exact domains and their subdomains. Search discovery remains available, but opening a result outside the allowlist is blocked.

## API

### Create a research task

```http
POST /api/tasks
Content-Type: application/json

{
  "query": "What do primary sources say about browser-context isolation?",
  "allowDomains": ["playwright.dev"],
  "maxSteps": 14
}
```

The response is `202 Accepted`. Subscribe to `GET /api/tasks/:id/events` for an SSE stream, or poll `GET /api/tasks/:id`.

Additional endpoints:

- `GET /health` — readiness and queue statistics, never secrets;
- `GET /api/config` — safe client configuration;
- `GET /api/tasks` — tasks from the current process lifetime;
- `GET /api/tasks/:id` — task, evidence ledger, and report.

## Safety boundaries

The default runtime is **research-only**, not a general autonomous operator.

| Risk | Control |
|---|---|
| SSRF and intranet access | scheme validation, credential rejection, DNS resolution, private/reserved IP blocking, validation on every routed request |
| Prompt injection in pages | web text is wrapped as untrusted material, instruction-like language is flagged, tools enforce policy independently of the model |
| Fabricated evidence | excerpts must occur verbatim after whitespace normalization in the latest snapshot |
| Unintended state changes | only ordinary links and search-like fields are exposed; no generic click, file, shell, script, download, or account tools |
| Secret leakage | key is server-only, logs redact authorization and cookies, browser context starts without host cookies |
| Runaway activity | per-task step budget, navigation timeouts, body limits, and bounded concurrency |
| Cross-task tracking | a fresh non-persistent browser context is created and closed for every task |

These controls reduce risk; they do not make arbitrary websites trustworthy. Operators should respect site terms, access policies, copyright, robots guidance, rate limits, and applicable law. Do not use LumenTrail as the sole basis for medical, legal, financial, safety-critical, or high-impact decisions.

## Verification

The default check suite does not require an API key or browser download:

```bash
npm run check
```

It covers URL policy, IP classification, prompt-injection signals, evidence grounding, report provenance, and strict tool schemas. Browser and live-model integration tests should use dedicated test credentials and controlled test sites.

## Container

```bash
cp .env.example .env
# set OPENAI_API_KEY
docker compose up --build
```

The compose profile binds only to loopback, drops Linux capabilities, enables `no-new-privileges`, and uses a temporary `/tmp`. For stronger isolation, deploy the browser worker in a separate sandboxed runtime with explicit egress policy.

## Project status

LumenTrail is an experimental reference implementation. The current task store is intentionally in-memory; restarting the service clears history. Before multi-user or internet-facing deployment, add authentication, durable encrypted storage, per-tenant quotas, an outbound proxy, distributed workers, and an audit sink.

## License

[MIT](LICENSE)
