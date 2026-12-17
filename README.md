# Margin

Margin is a private desk for one high-school Language Arts teacher. This first week covers sign-in, the paper-and-ink shell, and the Rubric Shelf. Essays, Canvas, and the browser extension come later.

## What you need

- Node.js 22 or newer
- pnpm 10
- MySQL 8, either from Docker or already running on the machine. MariaDB 10.6 works with the same migrations.

## Local setup

```bash
pnpm install
cp .env.example .env
openssl rand -base64 32   # paste this into SESSION_SECRET in .env
docker compose up -d
pnpm db:migrate
pnpm db:seed
```

Create the two accounts. The password is read from the environment so it is not stored in shell history:

```bash
read -s MARGIN_USER_PASSWORD
export MARGIN_USER_PASSWORD
pnpm db:create-user -- --email natalie@example.com --name "Natalie" --role teacher
pnpm db:create-user -- --email justin@example.com --name "Justin" --role developer
unset MARGIN_USER_PASSWORD
```

```bash
pnpm dev
```

Open http://localhost:3000. Every page except sign-in asks for a session.

`pnpm db:seed` is safe to run again. It will not add a second starter rubric.

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm start
```

Tests that talk to MySQL run only when `DATABASE_URL` is set. `pnpm test` loads `.env` when that file exists, so migrate first.

## Environment

Secrets stay out of the repo. Copy `.env.example` and fill in what you use.

| Variable                        | Required    | Purpose                                                               |
| ------------------------------- | ----------- | --------------------------------------------------------------------- |
| `DATABASE_URL`                  | Yes         | MySQL connection (`mysql://`). On xCloud, `DB_*` can stand in for it. |
| `SESSION_SECRET`                | Yes         | At least 16 characters. Salts session token hashes.                   |
| `GEMINI_API_KEY`                | For reading | Google AI Studio key. Used to read rubric files and to mark essays.   |
| `GEMINI_MODEL`                  | No          | Defaults to `gemini-3.5-flash-lite`.                                  |
| `GEMINI_THINKING_LEVEL`         | No          | Defaults to `MINIMAL`. `off` omits it.                                |
| `GEMINI_INPUT_USD_PER_MILLION`  | No          | Estimate only. Default `0.30`.                                        |
| `GEMINI_OUTPUT_USD_PER_MILLION` | No          | Estimate only. Default `2.50`.                                        |
| `TURNSTILE_SITE_KEY`            | No          | Together with the secret, Turnstile is required at sign-in.           |
| `TURNSTILE_SECRET_KEY`          | No          | Leave both blank locally and the check is skipped.                    |
| `R2_ACCOUNT_ID`                 | No          | With the three fields below, uploads go to R2.                        |
| `R2_ACCESS_KEY_ID`              | No          |                                                                       |
| `R2_SECRET_ACCESS_KEY`          | No          |                                                                       |
| `R2_BUCKET`                     | No          |                                                                       |
| `R2_ENDPOINT`                   | No          | Defaults to the account’s `r2.cloudflarestorage.com` host.            |
| `LOCAL_UPLOAD_DIR`              | No          | Disk folder used when R2 is unset. Defaults to `data/uploads`.        |
| `MARGIN_USER_PASSWORD`          | Script only | Used by `pnpm db:create-user`, not by the running app.                |

If `DATABASE_URL` is empty, Margin builds a `mysql://` URL from `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, and `DB_PASSWORD`. xCloud writes those into the site’s `.env` and may leave `DATABASE_URL` unset.

## This week

- Email and password sign-in, a 30-day sliding session, lockout after repeated failures, and optional Turnstile.
- Two roles. A teacher uses the desk. A developer also sees Diagnostics.
- Rubric Shelf: write, edit, duplicate, and remove rubrics. The Utah grades 11–12 writing starter is seeded, locked, and can be duplicated.
- Upload a PDF, `.docx`, text file, or photo. Margin reads it and waits for a confirmation before the rubric is placed on the shelf.
- The Stack holds assignments. Paste an essay or send a text file, and Margin can mark it against the assignment’s rubric. The teacher edits the mark, leaves a margin note, and signs off.
- An assignment can point at a Canvas rubric, an uploaded rubric, and a shelf rubric. Reading uses them in that order. Canvas itself is not connected yet.
- `GET /api/health` for the process monitor.

Not in this slice: Canvas import, posting marks back to Canvas, and the Chrome extension. There is still no public sign-up.

## Appearance

Day is the default paper palette. Lamplight is the dim evening palette. The switch in the sidebar is remembered on the account. A first visit with no saved choice follows the system setting.

## Deploying

See [DEPLOY.md](DEPLOY.md) for the xCloud steps. See [docs/canvas-sandbox.md](docs/canvas-sandbox.md) for a local Canvas to use later with the extension.
