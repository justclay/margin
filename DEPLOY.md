# Deploy Margin on xCloud

This is for Justin, on the Linux server he already manages with xCloud. Margin is a normal Node.js site. It does not need Vercel or Cloudflare Workers. Cloudflare is used only for Turnstile, R2, and, later, DNS.

These steps follow xCloud’s public guide, “How to Deploy a Node.js Application with xCloud,” updated 29 November 2026, and the PostgreSQL connection guide from the same docs. I could not click through your server, so a label in the panel may have moved. The commands and the settings names below are the ones that matter.

## Before you start

- The GitHub repo is connected to xCloud, or you can paste its URL.
- The server is an Nginx server. Managed PostgreSQL is not offered on OpenLiteSpeed.
- You can open a shell on the server, or use the site’s command runner if the panel has one.
- Node 22. Margin’s `package.json` asks for Node 22 or newer. Pick 22 in the panel if it is listed.

## 1. Create the site

1. Open the server in xCloud.
2. Choose **Add New Site**, then **Deploy via Git**.
3. Select this repository and the `main` branch (after this work is merged).
4. Confirm the app type is **Node.js**. If detection guesses something else, choose Node.js yourself.
5. For the domain, keep the generated **staging domain**. A custom domain can wait.
6. Under **Build & serving**, choose **SSR (Node process)**. Do not choose Static.
7. Start command: `pnpm start`
8. Port: `3000`

`pnpm start` runs `next start` and listens on `0.0.0.0` and the `PORT` xCloud sets. The app must listen on the same port the panel shows. xCloud runs one PM2 process, which is enough for this desk.

If the form writes `npm start` instead of `pnpm start`, change the install and start lines to pnpm. The repo includes `pnpm-lock.yaml` and a `packageManager` field so a current xCloud install should already pick pnpm.

## 2. Postgres

On the same form, set **Database engine** to **PostgreSQL**.

If the server does not have managed PostgreSQL yet, the form offers to install it. That install is PostgreSQL 17 in Docker and takes a few minutes. Deploy stays locked until it is ready.

xCloud then creates a database and a role for this site only, and writes these into the site’s `.env`:

```
DB_CONNECTION='pgsql'
DB_HOST='127.0.0.1'
DB_PORT='<port>'
DB_DATABASE='xc_site_<id>'
DB_USERNAME='xc_site_<id>'
DB_PASSWORD='<generated>'
DATABASE_URL='postgresql://…'
```

The port is often not 5432. Do not point Margin at `localhost:5432` on the server unless you know that is the port. `DATABASE_URL` is the value Margin uses. Postgres on xCloud listens on the server itself, not on the public internet.

## 3. Environment variables

In the site’s environment editor, keep the database lines xCloud wrote and add the rest. Do not commit this file.

Required:

```
NODE_ENV=production
PORT=3000
SESSION_SECRET=<openssl rand -base64 32>
```

Generate `SESSION_SECRET` on your own machine or in the server shell. It must be at least 16 characters. If you change it later, everybody is signed out.

When you want rubric upload to work:

```
GEMINI_API_KEY=<Google AI Studio key>
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_THINKING_LEVEL=MINIMAL
GEMINI_INPUT_USD_PER_MILLION=0.30
GEMINI_OUTPUT_USD_PER_MILLION=2.50
```

The prices are an estimate for the Diagnostics spending note. They are the published Gemini 3.5 Flash-Lite standard rates from 2026, and you can change them. The key is a Google AI Studio key (`generativelanguage.googleapis.com`), not a Cloud service-account file.

Turnstile and R2 can wait until the staging site is up. Leave them blank and Margin skips both: sign-in has no widget, and rubric files land on disk.

```
TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=
```

If you are not using R2 yet, set a folder that deploys will not delete:

```
LOCAL_UPLOAD_DIR=/var/lib/margin/uploads
```

Create that folder on the server and make sure the site’s user can write to it. A new deploy may replace the app directory. Files stored inside it would go away. R2 avoids that.

The full list with comments is in `.env.example`.

## 4. Build script

xCloud fills a build script with the install command and `pnpm build` (or `pnpm run build`). Append migrate and seed. Both are safe to run on every deploy. Seed will not create a second starter rubric.

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm db:migrate
pnpm db:seed
```

Do **not** put `db:create-user` in the build script. That command sets a password, and running it on every deploy would keep resetting it.

If the install line is npm and it fails on the lockfile, replace it with the pnpm lines above. Node 22 includes Corepack. If `pnpm` is not found in the build:

```bash
corepack enable
corepack prepare pnpm@10.33.4 --activate
```

## 5. Create the two accounts, once

After the first successful deploy, open a shell in the deployed site directory (the site screen shows the path) and run:

```bash
read -s MARGIN_USER_PASSWORD
export MARGIN_USER_PASSWORD
pnpm db:create-user -- --email natalie@example.com --name "Natalie" --role teacher
```

Enter a different password, then:

```bash
pnpm db:create-user -- --email justin@example.com --name "Justin" --role developer
unset MARGIN_USER_PASSWORD
```

Use Natalie’s real email if you want. The developer account is the one that can open Diagnostics. Running `db:create-user` again for the same email changes the password and signs that account out everywhere.

## 6. See that it is up

Open the staging URL. You should get the sign-in page, not a stack trace.

In another tab, or with curl from the server:

```bash
curl -sS https://<staging-domain>/api/health
```

A healthy process returns:

```json
{ "ok": true, "service": "margin", "database": "up" }
```

If `database` is `down`, the URL or the password in `.env` does not match the database xCloud created. Sign in, open Diagnostics, and check that the session secret and the reading key show as set without revealing the values.

The site is served over HTTPS on the staging domain. The session cookie is marked Secure in production, so it is kept on that HTTPS site and ignored on plain HTTP.

## 7. Later: your own domain, Turnstile, and R2

Not required to try the desk.

1. In Cloudflare, add the domain and copy the two nameservers.
2. At NameSilo, set the domain’s nameservers to those Cloudflare nameservers. Wait until Cloudflare says the domain is active.
3. In xCloud, attach the hostname to this site and let it issue a certificate. Do this only after DNS answers.
4. In Cloudflare Turnstile, create a widget for that hostname. Put both keys in the environment and redeploy. Sign-in then requires the check. If only one key is set, sign-in stops and tells you the check is half configured.
5. In R2, create a bucket and an API token that can read and write objects in that bucket. Set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET`, then redeploy. New rubric files go to the bucket. Files already on disk stay where they are.

## If something fails

- **The page never loads.** Confirm the serving mode is SSR, the start command is `pnpm start`, and the port matches.
- **Build fails on `pnpm`.** Use the Corepack lines in step 4.
- **Sign-in succeeds and immediately returns to the form.** The cookie is not being stored. Check that you are on HTTPS, and that `NODE_ENV` is `production` only on the real site.
- **Upload says there is no reading key.** `GEMINI_API_KEY` is empty or the process was not restarted after you added it.
- **Health says the database is down.** Use the `DATABASE_URL` from the site’s `.env`, including its port.

There is also a `Dockerfile` if you ever want to run the app in a container. The xCloud path above does not use it. Migrations are not run inside that image. Run them before the process starts, as in the build script.
