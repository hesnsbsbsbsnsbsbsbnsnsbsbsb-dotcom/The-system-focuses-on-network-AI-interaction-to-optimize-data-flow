# Architecture

LumenTrail is divided into five trust zones. The boundaries matter more than the specific framework choices.

## Components

1. **Mission-control UI** — submits a research question and renders task snapshots received over Server-Sent Events. It never receives provider credentials.
2. **Fastify control plane** — validates task input, enforces body and concurrency limits, owns the in-memory task store, and emits safe client state.
3. **Responses tool loop** — asks the model for at most one tool call at a time. It preserves response output items explicitly because API response storage is disabled.
4. **Policy tool gateway** — parses every tool argument again, exposes no arbitrary selector or code execution primitive, and records only exact excerpts from the current observation.
5. **Playwright browser worker** — creates a fresh non-persistent context per task, intercepts network requests, and destroys all cookies and page state at completion.

```mermaid
sequenceDiagram
    participant U as User
    participant A as API
    participant M as Model
    participant G as Policy gateway
    participant B as Browser
    U->>A: Research task
    A->>M: Goal + strict tools
    M->>G: One structured tool call
    G->>B: Validated read-only action
    B-->>G: Visible page snapshot
    G-->>M: Untrusted content envelope
    M->>G: Exact evidence excerpt
    G-->>A: Grounded ledger record
    A-->>U: Live task + cited report
```

## Browser observation model

Each observation collects:

- current URL and title;
- bounded visible page text;
- up to 80 visible ordinary links;
- up to 30 visible input or textarea fields;
- heuristic prompt-injection signals.

Temporary references such as `e12` are assigned only to observed elements. The model can click an ordinary anchor by reference or fill a search-like field by reference. References are regenerated after each observation, so stale or invented references fail closed.

## Sequential state

A browser page is a mutable state machine. Parallel tool calls can race navigation, invalidate element references, or associate evidence with the wrong page. LumenTrail therefore sets `parallel_tool_calls: false` and processes one browser action per model turn.

## Evidence invariant

An evidence record is accepted only when:

1. there is a most-recent browser snapshot;
2. the claim and excerpt satisfy size bounds;
3. the normalized excerpt is a substring of the normalized visible page text;
4. the record is not a duplicate of the same URL and excerpt hash.

The source URL and title come from browser state, not model arguments. This removes a common citation-fabrication path.

## Scaling path

The in-process queue is suitable for local use and evaluation. A production path should split the system into:

- authenticated API and policy service;
- durable task/event store;
- sandboxed browser workers with an outbound proxy;
- a provider worker that cannot reach internal networks;
- append-only audit and evidence storage;
- policy versions pinned to every run.
