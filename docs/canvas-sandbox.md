# A Canvas sandbox on your PC

This is a local Canvas for the Chrome extension. It is not Canyons’ Canvas at `canyons.instructure.com`, and it is not a production server. Do not put real student work in it.

There are two ways to test:

1. **Mock Canvas** in this repo. Fast, no Docker, enough to pair the extension and pull a fake assignment.
2. **Instructure’s Docker Canvas**. Closer to the real site, and heavy.

## Mock Canvas (quickest)

From the Margin repo, with the desk already running:

```bash
pnpm canvas:mock
```

That serves a fake course at http://localhost:3100/courses/101/assignments/202 with three text essays, one missing turn-in, a Canvas rubric, and paginated submissions.

Then:

1. Build and load the extension. See [extension/README.md](../extension/README.md).
2. In Margin **Settings**, add `localhost:3100` under sandbox Canvas domains and save.
3. Make a pairing code.
4. In the extension popup, set the Margin address to `http://localhost:3000`, add sandbox domain `localhost:3100`, allow the host permission, and pair.
5. Open the mock assignment page and use **Pull into Margin**.

The mock is not a full Canvas. It exists so Justin can click through the pull on a Chromebook, PC, or Mac without Canyons access.

### Return to Canvas on the mock

1. Pull the mock assignment, mark and sign off at least one essay in Margin.
2. Open **Return to Canvas** on the stack and check the confirmation sheet. Unsigned essays stay out.
3. Open the mock assignment again and use **Return to Canvas** in the drawer.
4. Reload the mock page. Returned grades, comments, rubric rows, and any uploaded feedback PDF names appear under each student.

The mock sets a `_csrf_token` cookie and rejects a `PUT` that does not send the matching `X-CSRF-Token`. Tick **Simulate a failed return for Jordan Ellis** to try **Retry failed**. Already returned students are left alone.

CSV and ZIP hand-in, plus Take home downloads, work on any stack and do not need Canvas.

## Docker Canvas

The steps follow Instructure’s own Docker development guide in the [canvas-lms](https://github.com/instructure/canvas-lms) repository (`doc/docker/developing_with_docker.md` and `script/docker_dev_setup.sh`). That setup changes. If a command below fails, trust the copy of the guide in the commit you cloned.

### What the machine needs

- Docker Desktop, or Docker Engine plus the Compose plugin
- A quad-core CPU helps
- **8 GB of RAM or more** given to Docker. Less than that and the first boot usually dies mid-compile
- A lot of disk. Instructure’s quick-start wiki asks for about 150 GB free because the images, gems, and compiled assets are large. The first build also takes a long time

Give Docker the memory in its settings before you start. On Docker Desktop that is Settings → Resources → Memory.

### Install

```bash
git clone https://github.com/instructure/canvas-lms.git
cd canvas-lms
./script/docker_dev_setup.sh
```

The script copies a `docker-compose.override.yml`, builds the images, and asks you for an admin email and password. Write those down. They are only for this sandbox.

If the script stops on a Docker file-permission error, the Canvas wiki suggests, and only in that case:

```bash
export DOCKER_BUILDKIT=0
export COMPOSE_DOCKER_CLI_BUILD=0
./script/docker_dev_setup.sh
```

When it finishes, open http://canvas.docker/

If the name does not resolve, add this line to `/etc/hosts` and try again:

```
127.0.0.1 canvas.docker
```

Later, from the `canvas-lms` directory:

```bash
docker compose up -d      # start
docker compose stop       # stop, and keep the database
```

After you `git pull` upstream, Instructure’s update script is `./script/docker_dev_update.sh`. You do not need upstream changes for the extension test.

### Make a fake course

Sign in as the admin you created.

1. Go to Admin (or the account courses page) and add a course named **Language Arts 11 — Sandbox**.
2. Open the course, then **Settings**, and set the course to **Published** if it is not already.
3. Open **People → + People**. Add three students. Emails can be fake and local, for example `avery@example.com`, `jordan@example.com`, and `samir@example.com`. Choose a login and a password you will remember. Skip the email invitation if Canvas offers one. This sandbox does not send mail unless you configure it, and you do not need mail.
4. Open **Assignments → + Assignment**.
   - Name: **Later start time**
   - A short prompt is enough: “Should our school move the first bell later? Take a position and support it.”
   - Submission type: **Text Entry**, and also **File Uploads** if you want to try a PDF later
   - Points: 20
   - Add a simple Canvas rubric if you want the extension to import one. If the assignment has no Canvas rubric, Margin leaves the stack ready for the Rubric Shelf or an uploaded file.
   - Save and publish.

### Submit a few essays

For each student, use **Act as User** (from the People page, open the student’s menu) or sign in as that student in a private window. Open the assignment and paste one of the essays below. They are short on purpose. Submit, then stop acting as that user before you paste the next one.

**Avery Cole**

Our first bell should move to 8:30. I fall asleep in first period even when I go to bed on time, and the bus still gets me here before the sun is really up. A later start would not fix homework, but it would make the first class something I can stay in. The district would have to move sports later, and that is a real cost. It is still worth it if more of us are awake for the class that actually counts.

**Jordan Ellis**

I do not think a later start fixes the problem people say it fixes. Practice would end after dark in November, and my little brother would be home alone longer in the morning. The studies I have seen talk about sleep, and sleep matters, but our school already lets students retake a quiz. If the issue is being tired, the better change is less homework at night, not a new bell. A later start sounds kind and then just slides the same day over by an hour.

**Samir Patel**

The school should start later, and it should say why in the schedule itself. Right now first period is when attendance is taken and when the hardest class is parked, which means the students who ride the early bus lose the period that matters most. A start at 8:40 would give that bus a chance. Clubs can meet in the morning instead of assuming every afternoon is free. I know transportation costs money. The current schedule spends that same money to deliver us tired.

You now have one published course, three students, and three text submissions on a single assignment.

### Point the extension at the sandbox

1. In Margin Settings, add `canvas.docker` as a sandbox domain.
2. In the extension popup, add `canvas.docker` and allow the host permission.
3. Sign in to http://canvas.docker as the teacher or admin.
4. Open the assignment and pull it into Margin.

## Load the extension

```bash
pnpm ext:build
```

Chrome → `chrome://extensions` → Developer mode → Load unpacked → `extension/dist`.

On a Chromebook, the same unpacked folder works after you copy the repo or the built `extension/dist` onto the device.

## What this is not

- The mock and the Docker sandbox are not Canyons Canvas.
- They are not a place for real grades or real names.
- Docker Canvas is not the production install in Canvas’s “Production Start” wiki. Do not expose `canvas.docker` to the internet.
