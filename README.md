# Margin

Margin is a private desk for one high-school Language Arts teacher. The desk holds Stacks of essays, a Rubric Shelf, and a first pass that marks against the rubric you chose. A Chrome extension can pull an assignment from Canvas into a stack.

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
pnpm ext:build
pnpm start
```

Tests that talk to MySQL run only when `DATABASE_URL` is set. `pnpm test` loads `.env` when that file exists, so migrate first.

## Environment

Secrets stay out of the repo. Copy `.env.example` and fill in what you use.

| Variable                                 | Required    | Purpose                                                                                                      |
| ---------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                           | Yes         | MySQL connection (`mysql://`). On xCloud, `DB_*` can stand in for it.                                        |
| `SESSION_SECRET`                         | Yes         | At least 16 characters. Salts session token hashes.                                                          |
| `GEMINI_API_KEY`                         | For AI      | Google AI Studio key. Rubric reading, Fair copy, and First pass use it. The desk still works without it.     |
| `GEMINI_MODEL`                           | No          | Defaults to `gemini-3.5-flash-lite`.                                                                         |
| `GEMINI_THINKING_LEVEL`                  | No          | Defaults to `MINIMAL`. `off` omits it.                                                                       |
| `GEMINI_INPUT_USD_PER_MILLION`           | No          | Estimate only. Default `0.30`.                                                                               |
| `GEMINI_OUTPUT_USD_PER_MILLION`          | No          | Estimate only. Default `2.50`.                                                                               |
| `GEMINI_FALLBACK_MODEL`                  | No          | After one retry, used when the primary model is overloaded. Default `gemini-3.1-flash-lite`. `off` skips it. |
| `GEMINI_FALLBACK_INPUT_USD_PER_MILLION`  | No          | Fallback estimate. Blank uses the known rate, `0.25` for Gemini 3.1 Flash-Lite.                              |
| `GEMINI_FALLBACK_OUTPUT_USD_PER_MILLION` | No          | Fallback estimate. Blank uses the known rate, `1.50` for Gemini 3.1 Flash-Lite.                              |
| `TURNSTILE_SITE_KEY`                     | No          | Together with the secret, Turnstile is required at sign-in.                                                  |
| `TURNSTILE_SECRET_KEY`                   | No          | Leave both blank locally and the check is skipped.                                                           |
| `R2_ACCOUNT_ID`                          | No          | With the three fields below, uploads go to R2.                                                               |
| `R2_ACCESS_KEY_ID`                       | No          |                                                                                                              |
| `R2_SECRET_ACCESS_KEY`                   | No          |                                                                                                              |
| `R2_BUCKET`                              | No          |                                                                                                              |
| `R2_ENDPOINT`                            | No          | Defaults to the account’s `r2.cloudflarestorage.com` host.                                                   |
| `LOCAL_UPLOAD_DIR`                       | No          | Disk folder used when R2 is unset. Defaults to `data/uploads`.                                               |
| `MARGIN_USER_PASSWORD`                   | Script only | Used by `pnpm db:create-user`, not by the running app.                                                       |

If `DATABASE_URL` is empty, Margin builds a `mysql://` URL from `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, and `DB_PASSWORD`. xCloud writes those into the site’s `.env` and may leave `DATABASE_URL` unset.

## On the desk

- Email and password sign-in, a 30-day sliding session, lockout after repeated failures, and optional Turnstile.
- Two roles. A teacher uses the desk. A developer also sees Diagnostics.
- Rubric Shelf: write, edit, duplicate, and remove rubrics. The Utah grades 11–12 writing starter is seeded, locked, and can be duplicated.
- Upload a PDF, `.docx`, text file, or photo. Margin reads it and waits for a confirmation before the rubric is placed on the shelf.
- Stacks: an assignment, a rubric, voice, and a name veil. Hand-ins can be pasted, or they can arrive as `.docx`, `.txt`, PDF, or a photo. A combined PDF can be split by page range.
- Scanned pages get a Fair copy check before First pass. First pass writes marks, evidence quotes, and margin notes. The teacher edits them and signs off.
- An assignment can point at a Canvas rubric, an uploaded rubric, and a shelf rubric. Grading uses them in that order.
- Settings can pair a Chrome extension with a short-lived code. The extension pulls a Canvas assignment into a stack, or catches up later turn-ins, using the teacher’s Canvas session.
- After sign off, **Return to Canvas** shows the confirmation sheet. The extension writes point grades, comments, rubric-row scores, and optional unbranded feedback PDFs back to SpeedGrader.
- Hand-in also accepts a ZIP of essays or a CSV of names and text. **Take home** downloads a Canvas gradebook CSV, a score sheet, feedback PDFs, and a JSON backup.
- Review is a three-pane desk: This Stack, the essay with pinned Margin notes, and Marks. Reading size, a clearer font, keyboard shortcuts, and a Pause for tonight bookmark stay with the teacher. First pass shows each essay as Queued, Grading, Ready, or Second look, and finished essays can be opened while the rest continue.
- When the last essay is signed off, the stack finish screen names the work that is done and shows Bright spots from the writing.
- `GET /api/health` for the process monitor.

Not in this pass: a public sign-up page. Sample essays load only when you press Load sample Stack. They are not inserted by `pnpm db:seed`.

Build the extension with `pnpm ext:build`, then load `extension/dist` unpacked. See [extension/README.md](extension/README.md).

## Appearance

Day is the default paper palette. Lamplight is the dim evening palette. The switch in the sidebar is remembered on the account. A first visit with no saved choice follows the system setting.

## Deploying

See [DEPLOY.md](DEPLOY.md) for the xCloud steps. See [docs/canvas-sandbox.md](docs/canvas-sandbox.md) for a local Canvas to use with the extension.
