# Margin Chrome extension

This unpacked Manifest V3 extension pulls a Canvas assignment into Margin. It uses the teacher’s existing Canvas browser session. It does not ask for a Canvas API token, and it never receives the Margin password.

## Build

From the repo root:

```bash
pnpm install
pnpm ext:build
```

That writes an unpacked extension to `extension/dist/`. To zip the same folder:

```bash
pnpm ext:zip
```

`extension/dist` is generated. Load the unpacked folder, not the TypeScript source.

## Load it in Chrome

These steps work on a Chromebook, a PC, or a Mac.

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked**.
4. Select the `extension/dist` folder.

Pin Margin if you want the popup on the toolbar.

## Pair it with Margin

1. Sign in to Margin.
2. Open **Settings**.
3. Make a pairing code. Copy it. The code is shown once and expires in 10 minutes.
4. Open the Margin extension popup.
5. Set the Margin address. The default is `https://hollow-briars.1wp.site`. For a local desk use `http://localhost:3000`.
6. Enter a device name and the pairing code, then **Pair this browser**.

Chrome may ask to allow the Margin address. Allow it. After pairing, the popup shows the connected account. **Disconnect** revokes that device token.

In Margin Settings you can also revoke a device, and you can add sandbox Canvas domains such as `canvas.docker` or `localhost:3100`.

## Pull an assignment

1. Sign in to Canvas in the same Chrome profile.
2. Open the assignment page, or SpeedGrader for that assignment.
3. Use **Pull into Margin**.
4. Check the course, assignment, rubric, and submission count.
5. Pull, or Catch up if the stack is already on the desk.
6. Open the stack in Margin from the summary.

The extension reads course and assignment metadata, follows Canvas `Link` pagination, and downloads text entries, files, and stored Google Doc copies with the Canvas session. A Google Doc that is only a link is flagged. Missing essays, empty attachments, and unreadable files are flagged too. Margin does not invent essay text.

If Canvas returns a login page or 401/403, the drawer asks you to sign in to Canvas again.

## Return to Canvas

1. Sign off essays in Margin. Open **Return to Canvas** on the stack and check grades, comments, rubric rows, and the optional feedback PDF.
2. Open the same Canvas assignment or SpeedGrader.
3. Use **Return to Canvas** in the drawer. The drawer shows how many signed-off essays are ready, how many already returned, and how many failed.
4. The extension writes one student at a time, with a short pause between students, using the Canvas session and `X-CSRF-Token`. It does not send Margin headers, Margin links, or branded PDF names.
5. If a student fails, use **Retry failed**. Already returned students are not sent again.

Optional feedback PDFs upload as SpeedGrader comment attachments. If the file upload fails, the grade and comment still go, and the student row notes the missing file.

## Sandbox Canvas

School Canvas is `canyons.instructure.com`. For a machine without that login, use either:

- the Docker Canvas in [docs/canvas-sandbox.md](../docs/canvas-sandbox.md), or
- the mock Canvas that ships with this repo:

```bash
pnpm canvas:mock
```

Then add `localhost:3100` as a sandbox domain in the popup, allow the host permission, and open:

http://localhost:3100/courses/101/assignments/202

The mock paginates submissions two at a time so the extension has to follow `rel="next"`.
