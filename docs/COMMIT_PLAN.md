# Commit plan

**Situation:** your last commit is Phase 1. Phases 3 to 16 (v0.17.3 to v0.17.12) and this release work are all uncommitted, in one working tree. Files were changed by several phases at once, so I cannot honestly split them into one commit per phase, and tags v0.17.3 to v0.17.11 cannot point at real intermediate states. The changelog keeps the per-phase history.

**Recommended: one commit, two tags.** Run in the project folder (Windows, Git Bash or PowerShell):

```
git status                      # read it: .env must NOT be listed; backups/ must not be listed
git add -A
git status                      # check again
git commit -m "Phases 0.5-16, Nepali and personalization: planner intelligence, AI companion, readiness, admin, security, QA (v1.0.0-rc.1)"
git tag v0.17.12
git tag v1.0.0-rc.1
git tag v0.19.0
git tag v0.20.0
git tag v0.21.0
git tag v0.22.0
```

Push only when you decide to: `git push origin main --tags`.

**Before `git add -A`:** `cd server && npm run scan:secrets`. If `git status` shows `.env`, stop: it must stay untracked.

**After the checklist passes:** `git tag v1.0.0`.

**Safety copy first (optional):** `git bundle create backups/before-release.bundle --all` (the folder is now ignored by git).
