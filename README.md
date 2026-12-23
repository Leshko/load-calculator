# Load

A workout tracker for you and a few friends, running on your own server. Log workouts set by set, build routines, watch your numbers go up, and follow each other's training.

It started life as a plate-loading calculator ("what goes on the bar"), which is still in there.

## What it does

**Logging**
- Start an empty workout or a routine. For every set: weight and reps (or time, distance, added or assisted bodyweight, depending on the exercise).
- Last time's numbers are shown next to each set; tap to copy them in.
- Warm-up, failure and drop sets, RPE, supersets, notes per exercise.
- Rest timer per exercise, with a sound and a buzz when it ends.
- Works with no signal: the workout lives on the phone and uploads when you are back online.

**Routines**
- Plan exercises, sets and target numbers once; group routines in folders.
- Share a routine with a link; friends save their own copy.
- After a workout that drifted from the routine, one tap updates the routine.

**Exercises**
- 570+ built-in exercises with muscle groups and equipment. Add your own.
- Per exercise: progress charts, personal records, best weight at each rep count, full history.

**Progress**
- Personal records awarded automatically (heaviest weight, estimated 1RM, best set, most reps, longest, farthest).
- Weekly charts, week streak, calendar, sets per muscle group, this month against last.
- Body weight, body fat, tape measurements and progress photos.

**Friends**
- Feed of the people you follow, plus Discover. Likes, comments, notifications.
- Private profiles with follow requests. Any single workout can be kept private.

**Tools**
- Plate calculator: target weight in, plates per side out, using the bars and plates you own. It also works on its own, with no account, at `/calculator` (there is a button for it on the login screen, and a long-press shortcut on the Android app icon). Bars and plates are saved on the phone.
- lb or kg, miles or km, inches or cm, per person.
- Import your history from Hevy (CSV), and export everything as CSV at any time.

## Install on Unraid

1. Docker tab → **Add Container**.
2. Fill in:
   - **Name:** `load-calculator`
   - **Repository:** `ghcr.io/leshko/load-calculator:latest`
   - **Network Type:** `Bridge`
   - **WebUI:** `http://[IP]:[PORT:80]/`
   - **Add another Path, Port, Variable…** → **Port**: Container Port `80`, Host Port `8085` (any free port), `TCP`.
   - **Add another Path, Port, Variable…** → **Path**: Container Path `/data`, Host Path `/mnt/user/appdata/load`.
3. **Apply**, then open `http://<unraid-ip>:8085`.

> **The `/data` path is not optional.** Accounts, workouts and photos are stored there. Without it, everything is erased the next time the container is updated.

**Already running the old plate calculator container?** Edit it, add the `/data` path from step 2, and apply. Nothing else changes. Plates and bars you set up on a phone carry over to the new plate calculator on that phone.

### Any other Docker host

```bash
docker run -d --name load-calculator -p 8085:80 -v "$(pwd)/data:/data" --restart unless-stopped ghcr.io/leshko/load-calculator:latest
```

or `docker compose up -d` with the included `docker-compose.yml`.

## First run

1. Open the app. The first account created owns the server.
2. Profile → gear icon → **Invite a friend** gives you a link. Anyone with the link can create an account; make a new link whenever you like and the old one stops working.
3. As the owner you can also reset a friend's password or remove an account, in the same place.

### Getting it onto phones

For friends outside your house, and for "Add to Home Screen" with offline use, the app has to be reachable over **HTTPS**: put it behind a reverse proxy (Nginx Proxy Manager, SWAG) or a Cloudflare Tunnel pointing at port 8085. Over plain `http://<ip>` it still works in a browser on your home network, but phones will not install it or keep it available offline.

Then on the phone: open the address, Share → **Add to Home Screen** (iPhone) or menu → **Install app** (Android).

### Bringing your history from Hevy

In Hevy: Profile → Settings → Export & Import Data → **Export Workouts**. In Load: Profile → gear icon → **Choose Hevy CSV file**. Exercises are matched to the built-in library by name; anything unknown becomes a custom exercise. Importing the same file twice does not create duplicates.

## Backups and updates

- Everything lives in the `/data` folder: `load.db` (the database), `uploads/` (photos), `backups/` (a copy of the database per day, newest 14 kept).
- To back up, copy that folder. To move servers, move that folder.
- To update: Unraid → the container's icon → **Force update**. A new image is published on every push to `main`. Database changes are applied automatically at start-up.

Optional settings (environment variables): `PORT` (default `80`), `DATA_DIR` (default `/data`), `JWT_SECRET` (default: generated once and kept in `/data/jwt-secret`).

## What it does not do

A web app cannot do everything a native app can: there is no Apple Watch or Wear OS app, no lock-screen live activity, no Apple Health / Google Fit / Strava sync, and no exercise demonstration videos. The rest timer alerts while the app is on screen; phones may silence it when the app is in the background.

## Development

Two folders, one container:

- `web/` – the app (Angular). Screens in `src/app/pages`, shared pieces in `src/app/shared`, data and helpers in `src/app/core`.
- `api/` – the server (NestJS, SQLite through TypeORM). It serves the API under `/api` and the built app for everything else.

```bash
cd api && npm install && npm run start:dev
```

```bash
cd web && npm install && npx ng serve
```

The app is then on `http://localhost:4200`, talking to the server on port 3000.

Tests: `npm test` and `npm run test:e2e` in `api/`.

Changing the database: edit `api/src/db/entities.ts`, then `npm run migration:generate --name=what-changed` in `api/` and add the new class to `api/src/db/migrations/index.ts`. Migrations run at start-up; never edit one that has shipped.

Weights, distances and sizes are stored in metric (kg, metres, cm) and converted on screen. Times are stored as milliseconds since 1970 (UTC); weeks and days are worked out in the phone's own time zone.
