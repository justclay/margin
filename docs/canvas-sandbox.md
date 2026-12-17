# A Canvas sandbox on your PC

This is a local, throwaway Canvas for the Chrome extension work in week 3. It is not Canyons’ Canvas at `canyons.instructure.com`, and it is not a production server. Do not put real student work in it.

Margin does not talk to this Canvas yet. The point of the sandbox is a course, a few fake students, and a few essays you can click through in a browser.

The steps follow Instructure’s own Docker development guide in the [canvas-lms](https://github.com/instructure/canvas-lms) repository (`doc/docker/developing_with_docker.md` and `script/docker_dev_setup.sh`). That setup changes. If a command below fails, trust the copy of the guide in the commit you cloned.

## What the machine needs

- Docker Desktop, or Docker Engine plus the Compose plugin
- A quad-core CPU helps
- **8 GB of RAM or more** given to Docker. Less than that and the first boot usually dies mid-compile
- A lot of disk. Instructure’s quick-start wiki asks for about 150 GB free because the images, gems, and compiled assets are large. The first build also takes a long time

Give Docker the memory in its settings before you start. On Docker Desktop that is Settings → Resources → Memory.

## Install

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

## Make a fake course

Sign in as the admin you created.

1. Go to Admin (or the account courses page) and add a course named **Language Arts 11 — Sandbox**.
2. Open the course, then **Settings**, and set the course to **Published** if it is not already.
3. Open **People → + People**. Add three students. Emails can be fake and local, for example `avery@example.com`, `jordan@example.com`, and `samir@example.com`. Choose a login and a password you will remember. Skip the email invitation if Canvas offers one. This sandbox does not send mail unless you configure it, and you do not need mail.
4. Open **Assignments → + Assignment**.
   - Name: **Later start time**
   - A short prompt is enough: “Should our school move the first bell later? Take a position and support it.”
   - Submission type: **Text Entry**, and also **File Uploads** if you want to try a PDF later
   - Points: 20
   - Leave the Canvas rubric empty for now, or add a simple one if you want something for the extension to see. Margin’s own shelf is separate until week 3.
   - Save and publish.

## Submit a few essays

For each student, use **Act as User** (from the People page, open the student’s menu) or sign in as that student in a private window. Open the assignment and paste one of the essays below. They are short on purpose. Submit, then stop acting as that user before you paste the next one.

**Avery Cole**

Our first bell should move to 8:30. I fall asleep in first period even when I go to bed on time, and the bus still gets me here before the sun is really up. A later start would not fix homework, but it would make the first class something I can stay in. The district would have to move sports later, and that is a real cost. It is still worth it if more of us are awake for the class that actually counts.

**Jordan Ellis**

I do not think a later start fixes the problem people say it fixes. Practice would end after dark in November, and my little brother would be home alone longer in the morning. The studies I have seen talk about sleep, and sleep matters, but our school already lets students retake a quiz. If the issue is being tired, the better change is less homework at night, not a new bell. A later start sounds kind and then just slides the same day over by an hour.

**Samir Patel**

The school should start later, and it should say why in the schedule itself. Right now first period is when attendance is taken and when the hardest class is parked, which means the students who ride the early bus lose the period that matters most. A start at 8:40 would give that bus a chance. Clubs can meet in the morning instead of assuming every afternoon is free. I know transportation costs money. The current schedule spends that same money to deliver us tired.

You now have one published course, three students, and three text submissions on a single assignment. That is the sandbox the extension will need.

## What this is not

- It is not connected to Margin. The Canvas domain in Margin’s settings can stay `canyons.instructure.com`.
- It is not a place for real grades or real names.
- It is not the production install in Canvas’s “Production Start” wiki. Do not expose `canvas.docker` to the internet.

When the extension exists, it will be pointed at `http://canvas.docker` on this machine, not at the school.
