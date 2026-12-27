# Git Workflow

## Branches
| Branch | Use |
|---|---|
| `main` | Released, always stable |
| `develop` | Integration |
| `feat/<scope>-<short-name>` | Features |
| `fix/<scope>-<short-name>` | Bug fixes |
| `docs/…`, `test/…`, `refactor/…`, `chore/…` | As named |
| `release/x.y.z` | Release preparation |
| `hotfix/x.y.z` | Urgent fix from `main`, merged back to `develop` |

Branch from `develop`. Delete branches after merge.

## Commits (Conventional Commits)
```
<type>(<scope>): <imperative summary, max 72 chars>

Why the change is needed.
What changed and any trade-offs.
How it was verified.

Refs: #issue
```
Types: feat, fix, docs, test, refactor, perf, build, ci, chore.
Scopes: core, bidi, pptx, html, themes, cli, lsp, vscode, repo.
One logical change per commit. No "wip" or "update" messages.

## Pull requests
Target `develop`. Fill in the PR template. Merge only when CI is green, using a merge commit so the history of commits is kept.
Use `gh` if authenticated; otherwise push the branch and ask the owner to open the PR.

## Releases
Semantic Versioning. `release/x.y.z` → owner approval → merge to `main` → annotated tag `vx.y.z` → GitHub Release → merge back to `develop`.
