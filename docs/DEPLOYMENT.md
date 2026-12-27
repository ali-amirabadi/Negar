# Quality, CI/CD and Deployment

## Repository files
README.md, LICENSE, CHANGELOG.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, SECURITY.md, issue and PR templates, `.editorconfig`, `.gitattributes`, `.gitignore`.

## CI (every PR and push to `main`/`develop`)
Frozen-lockfile install, lint, typecheck, unit tests with coverage, build, OOXML validation.
Matrix: Ubuntu, Windows, macOS. Target coverage for `core` and `bidi`: 85%.

## Security
Dependabot, CodeQL, secret scanning, dependency license check, least-privilege workflow permissions, pinned action versions.

## Releases
| Target | Method |
|---|---|
| npm (`cli`, `core`) | Changesets; npm trusted publishing (OIDC) with provenance |
| VS Code Marketplace and Open VSX | Tag-triggered workflow; tokens in GitHub Secrets |
| Docs site and web app | GitHub Pages |
| Desktop (later) | Tauri builds in GitHub Releases; code signing needed |

Check that the name `negar` (and the npm scope) is free before the first publish.

## Owner-only actions
Creating accounts and tokens, adding secrets, enabling branch protection, approving releases. Give exact step-by-step instructions when one is needed.

## Release checklist
CI green; PowerPoint manual check done; docs and CHANGELOG updated; version bumped; clean install of the built package tested; rollback noted (deprecate and patch).
