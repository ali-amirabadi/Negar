# Security Policy

## Supported Versions

Negar is currently in pre-release development (Step 0 / Phase 0). No packages have been published yet.

| Version | Supported |
|---|---|
| `main` / `develop` (pre-release) | Yes |
| Released packages | None yet |

## Reporting a Vulnerability

Please **do not** disclose security vulnerabilities in public issues, pull requests, or discussions.

Report vulnerabilities privately through GitHub:
- Open a draft advisory at <https://github.com/ali-amirabadi/Negar/security/advisories/new>.

Include as much of the following as practical:
- Affected file, commit, or command
- Minimal reproduction input (sanitize any personal or confidential slide content)
- Impact assessment and any suggested mitigation

We will acknowledge reports as promptly as possible, triage severity, and coordinate a fix before public disclosure.

## Security Design Invariants

Because Negar compiles untrusted or shared Markdown decks into HTML and OOXML (`.pptx`), the following rules are enforced:

- **Path traversal protection:** `@include` and asset references (images, CSV, BibTeX, fonts) must resolve inside the deck root directory, rejecting `..` escapes, absolute/drive-letter paths, UNC paths, and escaping symlinks.
- **HTML/SVG sanitization:** raw HTML and embedded SVG are sanitized before emitting standalone HTML or rendering in editors/Webviews.
- **No arbitrary code execution:** code blocks inside slides are syntax-highlighted only and never executed by default.
- **No secrets in project files:** API keys or credentials (for future optional AI features) are never stored inside slide decks or committed config files.
- **Supply-chain hygiene:** pinned GitHub Action commit SHAs, least-privilege workflow permissions, Dependabot updates, dependency license checks, and CodeQL once TypeScript source lands.
