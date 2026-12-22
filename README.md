# Load Calculator

"What goes on the bar." Enter a target weight and it shows which plates to load on each side, using only the plates you own.

- Pick a bar (or "No bar") with the quick buttons above the target weight.
- One-sided bars (the built-in "One-sided" weighs nothing; tick "One-sided" on any bar in settings) put every plate on one side instead of in pairs.
- Type a target and get a picture of the loaded bar, plates per side, and the closest weight possible when it can't be hit exactly.
- The settings screen (gear icon) holds the unit (lb or kg), your bars (name and weight) and your plates (how many you own, both sides combined, and their colors).
- Settings are saved in the browser (localStorage).
- Installable as an app on a phone (PWA) and works offline.

## Files

It is a static site with no build step:

- `index.html` – the whole app (HTML, CSS and JavaScript)
- `manifest.json`, `icon-192.png`, `icon-512.png` – app install info and icons
- `sw.js` – service worker that caches the app for offline use. Bump `CACHE_NAME` when you change files so phones pick up the new version.

## Run locally

Open `index.html` in a browser, or serve the folder (the service worker only runs over http):

```
npx serve .
```

## Docker

Every push to `main` builds an image (amd64 and arm64) and publishes it to `ghcr.io/leshko/load-calculator:latest`. It is a small nginx container that serves the app on port 80.

```
docker run -d --name load-calculator -p 8085:80 --restart unless-stopped ghcr.io/leshko/load-calculator:latest
```

or `docker compose up -d` with the included `docker-compose.yml`. Then open `http://<server>:8085`.

### Unraid

1. Docker tab → **Add Container** (at the bottom).
2. Fill in:
   - **Name:** `load-calculator`
   - **Repository:** `ghcr.io/leshko/load-calculator:latest`
   - **Network Type:** `Bridge`
   - **WebUI:** `http://[IP]:[PORT:80]/`
   - **Add another Path, Port, Variable…** → **Port**: Container Port `80`, Host Port `8085` (any free port), Connection Type `TCP`.
3. **Apply.** Open it from the container's icon → WebUI, or `http://<unraid-ip>:8085`.

No volumes are needed: your plates and settings are saved in each phone's browser, not on the server.

To update after a new push, click the container's icon → **Force update** (or turn on auto-updates with the CA Auto Update plugin).

Installing it to a phone's home screen as an app (and offline use) needs HTTPS, for example through a reverse proxy or Cloudflare tunnel. Over plain `http://<ip>` the calculator still works in the browser.

## Netlify

Also deployed on Netlify at https://warm-gaufre-854a91.netlify.app. Publish directory is the repo root; there is no build command.
