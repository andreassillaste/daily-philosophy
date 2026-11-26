# Daily Philosophy

A different philosophy quote every day from 1 November to 31 December 2026 (61 days, no repeats). Installs on your phone's home screen like an app, and works offline.

Under each quote you can also **reflect**: write a few lines, and Claude answers with one question that helps you think further. You get one reply back, then the day's conversation rests until tomorrow. Reflections are saved on your phone only.

## Files
- `index.html`: the app itself, with all 66 quotes built in
- `manifest.webmanifest`: the app's name, icon and colors, so phones can install it
- `sw.js`: the offline script, which saves the app on the phone after the first visit
- `icons/`: the home-screen icons
- `worker/worker.js`: the small backend for reflections. It runs on Cloudflare, not GitHub

## How reflections work
```
your phone ──reflection──▶ Cloudflare Worker ──+ API key──▶ Claude
           ◀──one reply───                    ◀────────────
```
The app on GitHub Pages is public: anyone can read its code, so the API key can't live there. The Worker is a tiny server that keeps the key as a secret, checks that the request came from this site, adds the key and passes the message to Claude. Until you paste the Worker's address into `REFLECT_URL` in `index.html`, the reflect button stays hidden and the app works as before.

## Turn on reflections
1. **Get a Claude API key.** At platform.claude.com, add a few dollars of credit (each reflection costs well under a cent), then create a key under Settings → API keys. Treat it like a password: never paste it into `index.html` or anywhere on GitHub.
2. **Create the Worker.** Make a free account at cloudflare.com. Go to **Workers & Pages**, create a Worker from the "Hello World" starter, name it `daily-philosophy`, and deploy it. Click **Edit code**, replace everything with the contents of `worker/worker.js`, and deploy again.
3. **Add the key as a secret.** In the Worker's **Settings → Variables and Secrets**, add one with type **Secret**, name `ANTHROPIC_API_KEY`, and your key as the value.
4. **Connect the app.** Copy the Worker's address (it looks like `https://daily-philosophy.yourname.workers.dev`). On GitHub, open `index.html`, click the pencil icon, paste the address between the quotes in `const REFLECT_URL = "";`, and commit.
5. **Try it** on your phone. If reflecting shows an error, open the Worker in Cloudflare and check **Logs**: the real error from Claude appears there.

If your site lives somewhere other than `https://andreassillaste.github.io`, add a plain-text variable `ALLOWED_ORIGINS` to the Worker with that address.

## Put it online (GitHub Pages, free)
1. Create a free account at github.com if you don't have one.
2. Click **+**, then **New repository**. Name it `daily-philosophy`, set it to **Public**, and click **Create repository**.
3. On the new repo page, click **uploading an existing file**. Drag in everything in this folder, including the `icons` folder. Then click **Commit changes**.
4. Go to **Settings**, then **Pages**. Under "Branch", choose `main` and `/ (root)`, then click **Save**.
5. Wait about a minute. Your app will be at `https://YOUR-USERNAME.github.io/daily-philosophy/`.

## Install it on your phone
- **iPhone:** open the link in **Safari**, tap **Share**, then **Add to Home Screen**.
- **Android:** open the link in **Chrome**, tap the **⋮** menu, then **Install app** (or **Add to Home screen**).

Open it once while you're online. After that, it works with no connection.

## Updating it later
Edit the files and upload them again. Then change `VERSION` in `sw.js` (for example `"v1"` to `"v2"`), so phones download the new version instead of using the saved one. Phones pick up the update the next time the app is opened, or the time after that.
