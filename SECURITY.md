# Security

## Local data

User configuration, portfolio input, cached network responses, generated reports, and encrypted email credentials are stored under:

```text
%LOCALAPPDATA%\MarketDailyBrief
```

They are not stored in this repository.

## Local settings service

The settings server binds only to `127.0.0.1`, uses a random per-process API token, validates the browser origin, applies a restrictive Content Security Policy, and never returns the decrypted email password.

## Reporting a vulnerability

Please open a GitHub security advisory for issues that could disclose local credentials or permit unauthorized local API calls. Do not include real passwords, account holdings, or generated private reports in a public issue.
