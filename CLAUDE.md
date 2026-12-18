# Halka

Halka is a habit and digital balance app. The server is in `server/` (Node + Express, Clean Architecture, Supabase Postgres). The web UI is in `web/` (React + Vite), and the phone apps are in `web/android` and `web/ios` (Capacitor). For layout, commands and the API, see `README.md`.

Talk to the team in Turkish. Write code comments, commit messages and `WORKLOG.md` in Turkish too.

## Team and areas

Each area has owners. Work inside your own area; nobody waits for anybody else.

| Area | Owners | Files |
|---|---|---|
| Frontend (UI/UX decisions) | Yiğit, Kaan | `web/src/` |
| Backend (API, data, schema) | Muhammet, Caner | `server/src/`, `schema.sql` |
| DevSecOps (security, bugs, pipeline) | Burak | `CLAUDE.md`, `.claude/`, `.github/`, `Dockerfile`, login and session code (see `.github/CODEOWNERS`) |

- Take work from your area's section in `TODO.md`. If a job needs a change in another area, keep that change as small as possible and say so in the PR description. If it needs more than that, add a task to the other area's section instead.
- Files listed in `.github/CODEOWNERS` belong to Burak. A PR that touches them waits for his approval. Everything else is merged once the automatic checks pass.
- The repo is private on the free plan, so GitHub does not enforce these rules. They are enforced by people and made visible: Claude is not allowed to push to `main`, and a direct push to `main` opens an issue for Burak.

## How a change lands

1. Start a branch from an up-to-date `main`: `git switch -c <area>/<short-name>` (for example `frontend/indir-bandi`, `backend/tek-sorgu`).
2. Keep the PR small: one job, ideally one area. Open it with `gh pr create`. Write in Turkish what changed and how you checked it.
3. The PR checks run: test, lint, build, dependency audit, secret scan, schema guard. All of them must pass. If one fails, fix it in the same PR.
4. Codex and Claude may leave review comments. They do not block the PR; read them and fix what is right. Burak may also ask Claude to fix a PR based on those comments.
5. When every check is green, merge the PR yourself without asking: `gh pr merge <number> --squash --delete-branch`. The merge to `main` deploys the site. Do not merge while a check is red or still running, while the schema guard waits for Burak, or when the PR touches Burak's files (`.github/CODEOWNERS`) and Burak is not the author; then say in one line that the PR waits for Burak.
6. The other owner of your area reads the merged change on their own day. If they find a problem, they add a task to `TODO.md`. This review never blocks a merge.

What needs approval for database changes, and from whom, is in "Database" below.

## How to work

The goal: start quickly, ask only what you must, then work without stopping until the job is done.

0. **Pull first.** Several people work on this repo. Run `git pull` at the start of every session and before every new job, and again right before committing or pushing. Never start working on an outdated copy. If the pull brings a conflict, stop and tell the team. A `SessionStart` hook in `.claude/settings.json` already pulls when a session starts; if it reports that the pull failed, sort that out before anything else.
1. **Understand.** Read only the files the task touches. If `graphify-out/` exists, ask graphify first to find which file is related to what. Do not read the whole repo.
2. **Plan briefly.** For a job that touches one or two files, skip the written plan. Otherwise write a todo list of at most 8 lines: the file each step changes and how you will check it. Do not put code in the plan. Use `superpowers:brainstorming` or `superpowers:writing-plans` only when the user asks for them.
3. **Ask only when you must.** If the requirement is clear, start without asking. Ask once, up front, only when the requirement is unclear or the plan includes a step listed under "Database > Needs the user's yes". Changes to `schema.sql` and to repository queries never need a yes in chat: the PR and the schema guard review them.
4. **Work without stopping.** Finish the todo list from top to bottom. Do not ask in the middle and do not split the work. Stop only if:
   - a step from "Database > Needs the user's yes" comes up that is not in the plan, or
   - the requirement turns out to contradict itself.
   Make small decisions yourself and list them in the closing summary.
5. **Check.** Go through the "Before you finish" checklist below. Do not say "done" before `npm run check` (test, lint, build) passes.
6. **Close.** Add the `WORKLOG.md` entry, commit, push the branch, open a PR and merge it when the checks are green (see "How a change lands"). Never push to `main` directly.

## Writing code

- Write only the code the task needs. No unrelated refactoring, renaming or "while I'm here" cleanup.
- Do not add a new dependency unless there is no other way. Say why in the plan.
- Follow the existing layers: rules go in `domain/`, use cases in `application/`, database and outside services in `infrastructure/`, routes in `presentation/http/`. Wire things together in `main.js`.
- When changing server logic, write the test first (`superpowers:test-driven-development`). Tests are in `server/test/` and need no database.
- For a bug, find the cause before fixing it (`superpowers:systematic-debugging`).
- Spend few tokens: read the part of a file you need, do not read the same file twice, and do not repeat what you already told the team.

## Before you finish

Each rule below comes from a real bug in this repo. Check the ones your change touches. If you break one on purpose, say why in the plan.

**Data and limits**
- Anything a user can create (habits, categories, invites, notes, sessions) has a maximum count per user. The limit is a constant in `domain/` and is checked on the server. Decide on duplicates too: block them with a unique constraint, or allow them on purpose.
- A rule like "at most N", "once per X" or "only one active" is enforced by the database: a unique or partial index, a `CHECK`, or a count inside a transaction. A check in JS alone breaks when two requests arrive at the same time.
- A use case that writes more than one row or table runs in one transaction. All validation finishes before the first write.
- A new enum or limit in `domain/` gets its `CHECK`, unique constraint or index in `schema.sql`. A new foreign key gets an index.

**Security**
- Account-level and irreversible actions (delete account, change email or password) ask for the current password or an emailed code. The server checks it; a flag the client always sends proves nothing.
- Changing or resetting a password ends the user's other sessions and cancels open reset links. A test checks this.
- Every write endpoint and every endpoint that sends email or notifications has a rate limit by user and by target, not only by IP.
- Responses that look up an account (login, forgot password) take the same time and say the same thing whether or not the account exists.

**Performance**
- A query on a growing table has a `LIMIT` or a date range. Counts and sums are done in SQL, not by loading rows into JS. No query inside a loop.
- New pages and heavy features (games, friends) are loaded with `React.lazy`. A list that can grow shows a fixed number of items and then "show more".
- A new poll (`usePoll`) states its interval and what each call costs. Prefer 60 s or more. Never poll a query that runs per member.

**Screens**
- For any change in `web/`, `web/CLAUDE.md` (UI rules UI-01…UI-22) and `PRODUCT.md` (product intent, tone, word list) apply too. Open UI/UX findings are in `docs/ui-ux/BULGULAR.md`; mark the ones you fix.
- Forms that set a new password ask for it twice. Every destructive button opens a confirmation that names what will be lost.
- No empty `.catch(() => {})` on data or actions the user sees. Show an error, or write a comment saying why ignoring it is safe.
- The app never works out "today" from `Date` on the device (`toISOString()` is UTC). Use the `today` value the server sends.

**Errors and tests**
- Use the right error type from `domain/errors.js`: already exists → `ConflictError`, too many → `TooManyRequestsError`. `ValidationError` is only for bad input. Not found or not yours needs a 404/403 type; add one there if it is missing, do not reuse `ValidationError`.
- Every new limit or rule gets a use-case test that covers the edge (N and N+1) and the repeated request.

## Testing on the live site

When a change has to be checked on the live site (halka.aegis.net.tr), use the shared test account; never a team member's own account. README "Canlıda test hesabı" explains it.
- Log in with `scripts/canli-giris.sh`. It needs the developer's age key (`~/.config/age/halka.key`). If the key is missing, tell the user how to get access (README) and stop; do not look for another way in.
- Use the token only as `$(cat ~/.cache/halka/canli-token)` inside a command. Never print the token, the password or the TOTP secret, and never decrypt `secrets/` to a file or to the screen.
- Only create and delete the test account's own data. Do not join other people's groups, poke, invite, send email or push to anyone. Clean up what you created when the check is done.
- Do not change the test account's password, 2FA or email.

## Who changes these rules

Only Burak (`burakxrd`) edits `CLAUDE.md`, `.claude/` and `.github/`.
- If you are working for someone else, do not edit these files. A hook in `.claude/settings.json` blocks it. Write the rule you want to the user so they can pass it to Burak.
- If a change to these files reaches `main` from someone else, a GitHub workflow opens an issue and assigns it to Burak.
- Do not get around the hook (by changing the git user, editing the file in another way, or turning the hook off).

## Skills

The plugins in `.claude/settings.json` are offered for install the first time the repo is opened. Accept them. `security-audit` lives in the repo itself (`.claude/skills/`) and needs no install.

| Skill | When |
|---|---|
| `superpowers` | `test-driven-development` for server logic, `systematic-debugging` for bugs. Brainstorming and writing-plans only when the user asks. |
| `caveman` | Chat replies stay short and to the point. Code, commits, `WORKLOG.md` and docs are written in normal language. |
| `graphify` | Questions about the code structure ("where is this used", "what does what call"). Needs `pip install graphifyy` once. The output (`graphify-out/`) does not go into git. |
| `postgres-best-practices` | When adding a table or an index, or a query on a growing table. Not for every query change. |
| `frontend-design` | New screens or design direction in `web/` |
| `impeccable` | Polishing, critiquing or auditing existing screens, and animation |
| `security-guidance` | Runs on its own and warns on risky code while editing |
| `security-audit` | Before finishing changes to auth, JWT, password reset, invite codes, rate limiting or data export/delete, review the change. Run a full audit only when asked. |
| `ui-ux-tarama` | A UI/UX audit of the screens. Lives in the repo (`.claude/skills/`). It is cumulative: it reads `docs/ui-ux/BULGULAR.md` first and only adds new findings and status changes. Run it only when asked. |

## Work log (required)

Everyone has their own working day. The days and who works when are in `WORKLOG.md`.

- When you finish a job, add a short summary to `WORKLOG.md`. Each date has exactly one heading, `## YYYY-MM-DD Day` (day name in Turkish), with the newest date at the top, right under the `---` line. If today's heading already exists, add your entry under it; never open a second heading for the same date. Each entry starts with `**Name — topic**` and is followed by its bullet points.
- Write it in plain language anyone can understand, 1–5 bullet points: what changed and what the user will see. No file names or code details.
- Only significant work goes in: changes the user will notice, new features, setup and infrastructure changes. Small jobs (lint warnings, small fixes, typos, minor refactors) are **never** logged. They are noise. Mention them in the commit message only.
- At the start of a session, read the latest `Sıradakine not:` in `WORKLOG.md`. If it is addressed to you, do that first.
- If there is a `TODO.md`, take work from there and remove an item from the list when you finish it.
- If something is left unfinished, add a `Yarım kalan:` bullet.
- If you are working with Claude, Claude writes the log entry when the job is done and adds it to the same commit.

## Database

Every developer's local server uses the live Supabase database (see `.env.example`). The risk is running SQL against it from your machine, not editing `schema.sql`.

No yes needed. Do it and mention it in the PR:
- Additive `schema.sql` changes: `CREATE TABLE / INDEX IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS` (nullable or with a default), new `CHECK` or unique constraints, `DROP NOT NULL`, `DROP DEFAULT`, `DROP INDEX / CONSTRAINT / TRIGGER IF EXISTS` that is re-created right after.
- Queries in repositories, with tests.
- Learning the schema: read `schema.sql`. Do not query the live database for it.

Needs the user's yes in chat first:
- `npm run db:migrate`, or any SQL run from your machine (psql, `node -e`, Supabase dashboard or MCP). It changes live data before anyone reviews it. Never run a destructive statement this way, even with a yes.

Needs Burak's approval on the PR. The schema guard enforces it, so do not ask in chat and do not stop working; say it in the PR description and the closing summary:
- `DROP TABLE`, `DROP COLUMN`, `DELETE`, `UPDATE`, `TRUNCATE`, rename, type change, `DO` blocks in `schema.sql`.

Always:
- `schema.sql` runs on every container start, so every statement must be safe to run again (`IF NOT EXISTS`, an `UPDATE ... WHERE` that matches nothing the second time).
- If a statement fails, the container does not start and the site is down. A new constraint on an existing table fails if old rows break it; say in the PR that the existing data must be checked first.

## Deploying

- A push to `main` that changes the code running on the site (`server/`, `web/` except `android` and `ios`, `Dockerfile`, package files) starts GitHub Actions. Test, lint and build run, the image is published to `ghcr.io/burakxrd/halka-dopamin:latest`, and Watchtower on the server refreshes halka.aegis.net.tr within a minute.
- If only the log, README or CLAUDE.md changes, CI does not start.
- GitHub skips CI if `[skip ci]` appears anywhere in the commit message. If you do a job in several commits, put it on the intermediate commits and leave it off the last one, so the site updates once when the job is done. Do not write it into a commit message by accident.
- Do not push to `main` directly. Changes reach `main` only through a PR whose checks passed.
- The database schema is updated from `schema.sql` every time the container starts (see "Database").
- Secrets (`.env`, Supabase password, Resend key) do not go into the repo.
