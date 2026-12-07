# PS Training HUB

Static front end (no build) for the Classera Partner Success hub. Data and login live in a Google Apps Script web app backed by a Google Sheet.

## Deploy on Vercel
1. Import this repo in Vercel. Framework preset: **Other**. No build command, output directory empty (root).
2. Add the custom domain you want (for example `hub.classera.com`) and send the DNS record to the domain team.

## Configure
Edit `config.js`:
- `API_URL`: the Apps Script `/exec` URL (already set).
- `RECAPTCHA_SITE_KEY`: reCAPTCHA v2 site key (public). Put the secret key in Apps Script, Project Settings, Script properties, as `RECAPTCHA_SECRET`.

Set `API_URL` to `"mock"` to run with sample data (login `demo` / `demo`).

## Files
- `index.html`, `styles.css`, `app.js`: the app
- `favicon.svg`: tab icon
- `vercel.json`: security headers

## Guide "What's new" (automatic)
After every push to `main` that changes `learn/`, the workflow `.github/workflows/guide-screens.yml` runs `scripts/guide-screens.mjs`. It opens the Hub with sample data, takes screenshots of the Training Requests pages and adds a dated entry to `learn/guides/changelog.json`. The guide page shows the entries under **What's new** (English and Arabic). The entry title is the commit title; add a line starting with `AR:` to the commit message to set the Arabic title. Screenshots of entries older than the latest 20 are removed. To capture another page, add one line to `SHOTS` in the script.
