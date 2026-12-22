# Load Calculator

"What goes on the bar." Enter a target weight and it shows which plates to load on each side, using only the plates you own.

- Set the bar weight and unit (lb or kg).
- List your plates with how many you own (both sides combined); change their colors, add or remove weights.
- Type a target and get a picture of the loaded bar, plates per side, and the closest weight possible when it can't be hit exactly.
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

## Deploy

Currently deployed on Netlify at https://warm-gaufre-854a91.netlify.app. Publish directory is the repo root; there is no build command.
