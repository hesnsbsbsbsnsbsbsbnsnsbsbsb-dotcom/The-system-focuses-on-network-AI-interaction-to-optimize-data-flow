# Threat model

## Protected assets

- server-side model credentials;
- host and private-network services;
- operator accounts and browser cookies;
- integrity of the task goal and evidence ledger;
- availability of the service and provider budget.

## Adversaries

- a malicious or compromised public webpage;
- a user-supplied URL designed for SSRF or DNS rebinding;
- page content attempting prompt injection or tool coercion;
- a model producing malformed, stale, or overly broad actions;
- accidental operator configuration that exposes the service publicly.

## Implemented controls

### Network destination policy

Only HTTP and HTTPS are accepted. URLs containing credentials are rejected. Literal IP addresses and DNS results are checked against local, loopback, link-local, carrier-grade NAT, private, documentation, benchmark, multicast, and reserved ranges. Validation happens before direct navigation and again for every Playwright-routed request. DNS results are cached for 30 seconds to limit resolver load.

DNS policy in an application process is not a complete egress firewall. Production deployments should also enforce destination policy at a proxy or network layer.

### Browser authority

The model cannot access Playwright directly. The gateway exposes search, public navigation, observation, ordinary-link clicks, search-like text fields, scroll, back, grounded evidence collection, and finish. It exposes no arbitrary JavaScript evaluation, raw HTTP, CSS/XPath selector, file chooser, clipboard, download, cookie import, authentication, shell, or filesystem.

### Untrusted content

Page text is wrapped in a clear untrusted-content boundary before being returned to the model. Known instruction-override patterns produce visible security events. The primary defense remains tool capability restriction; heuristic detection alone is not considered a security boundary.

### Evidence integrity

The model supplies a claim and candidate excerpt but not the source URL. The gateway derives the URL from the current page and rejects excerpts absent from the current snapshot. Hashes support later comparison but are not signatures and do not prove continuing remote-page availability.

## Known limitations

- Public sites can change between capture and review.
- Visible text extraction can omit canvas, video, inaccessible shadow DOM, or content beyond the configured character limit.
- A malicious domain can resolve to a public address initially and later change; external egress enforcement is still recommended.
- Link clicks can trigger a server-side state change on poorly designed sites. The model can click only anchors, but HTTP semantics cannot be guaranteed by the browser client.
- Search providers may show consent pages, rate limits, localization, or bot detection.
- The service has no authentication and must remain loopback-only unless an authenticated gateway is added.
- The task store and evidence are in memory and are not tamper-evident across process restarts.

## Reporting vulnerabilities

Please use the repository's private GitHub Security Advisory flow. Include the affected commit, a minimal reproduction, impact, and any suggested mitigation. Do not include real credentials or private user data.
