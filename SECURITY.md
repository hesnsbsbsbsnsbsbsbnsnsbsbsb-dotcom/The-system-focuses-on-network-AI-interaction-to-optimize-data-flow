# Security policy

## Supported versions

Until the first stable release, security fixes target the latest commit on `main`.

## Reporting

Report vulnerabilities through GitHub's private security-advisory feature rather than a public issue. Include a minimal reproduction, impact, affected commit, and mitigation ideas. Never attach live API keys, session cookies, or personal data.

## Deployment warning

The reference server has no user authentication. It binds to `127.0.0.1` by default and should remain private unless protected by an authenticated gateway. A production deployment should also isolate browser workers and enforce outbound-network policy outside the Node.js process.

See [docs/threat-model.md](docs/threat-model.md) for assumptions, controls, and known limitations.
