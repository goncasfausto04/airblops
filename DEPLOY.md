# Putting Airblops online (Render + Vercel)

This guide takes you from the code on your computer to a game your colleagues can open with a link. It takes about 15 minutes, and everything runs on free plans.

When you are done:

- The game is at an address like `https://airblops.vercel.app`.
- Everyone who opens it is asked for the **game password** first, which you choose in step 2. Each browser remembers it after the first time.
- Players on different computers can meet in the same match with a 4-character room code.

## How the pieces fit

| Part | Runs on | What it does |
|---|---|---|
| Game server (`server/`) | **Render** | Checks the game password and connects players in rooms. The password is stored only here. |
| Game page (`client/`) | **Vercel** | The game itself. It must know the Render server's address, which you give it as `VITE_SERVER_URL`. |

Set up **Render first**, because Vercel needs the address Render gives you.

## Before you start

- A **GitHub** account, plus **Render** and **Vercel** accounts. The easiest way is to sign up to both with "Continue with GitHub".
- The game password you want your team to use.
- Vercel's free Hobby plan is meant for personal, non-commercial projects. If the game becomes an official company tool, check with your IT team about using a paid or company account.

---

## Step 1: Put the code on GitHub

1. On github.com, click **New repository**.
   - Name it `airblops` and choose **Private**.
   - Don't add a README, .gitignore or licence: the project already has them.
   - Click **Create repository**.
2. In a terminal, in the project folder, run:

   ```bash
   git add -A
   git commit -m "Airblops"
   git remote add origin https://github.com/<your-user>/airblops.git
   git push -u origin main
   ```

   If `git commit` says "nothing to commit", that's fine: go on to the next line. If git asks for a password, GitHub wants a **personal access token**, not your account password. You can create one under GitHub → Settings → Developer settings → Personal access tokens.

## Step 2: Start the server on Render

1. Open [dashboard.render.com](https://dashboard.render.com) and click **New → Blueprint**.
2. Connect your GitHub account if asked, give Render access to the `airblops` repository, then select it.
3. Render reads [`render.yaml`](render.yaml) and shows one service, **airblops-server** (free plan, Frankfurt). Give the Blueprint any name, for example `airblops`.
4. Render asks for two values:

   | Key | What to enter |
   |---|---|
   | `GAME_PASSWORD` | The password everyone must type to play. |
   | `ALLOWED_ORIGINS` | Leave **empty** for now (see "Optional: lock the server to your site" below). |

5. Click **Deploy Blueprint** and wait for the service to show **Live**. The first deploy takes a few minutes.
6. Open the **airblops-server** service and copy its address at the top of the page, for example `https://airblops-server.onrender.com`. Render may add a suffix, as in `https://airblops-server-ab12.onrender.com`; always use the address it shows you. This is your **server URL**.
7. Check it: open `<server URL>/health` in your browser. You should see something like `{"ok":true,"protocol":2,...}`.

> The server will not start without `GAME_PASSWORD`. If the deploy fails and the log says `GAME_PASSWORD is not set`, go to the service's **Environment** tab, add it, and save. Render deploys again.

## Step 3: Put the game page on Vercel

1. Open [vercel.com/new](https://vercel.com/new) and import the `airblops` repository. If it is not listed, click "Adjust GitHub App Permissions" and allow it.
2. On the **Configure Project** screen:
   - **Project Name:** this becomes the address, `https://<project-name>.vercel.app`.
   - **Framework Preset**, **Root Directory** (`./`) and **Build settings:** leave them as they are. [`vercel.json`](vercel.json) already sets them.
   - **Environment Variables:** add one.

     | Key | Value |
     |---|---|
     | `VITE_SERVER_URL` | Your server URL from step 2, such as `https://airblops-server.onrender.com`. Just the address, without `/health`. |

3. Click **Deploy**. It takes about a minute.
   - If the build fails with **"VITE_SERVER_URL is not set"**, the variable is missing. This check is on purpose: it stops a copy of the game that can't go online from being published. See the troubleshooting section below.
4. Click **Visit**, or copy the address from the project's **Domains**. You should see the password screen over the map.

## Step 4: Try it

1. Open your Vercel address. Type the game password and press **Enter**. The menu appears.
2. Under **Squadron room**, click **Host**. The status says `In room ABCD. Waiting for others…`.
3. On another computer (or in a private window), open the same address, type the password, enter the code and click **Join**. Both sides now show `… with 1 other player`.
4. Both click **Play**. Bots fill the empty slots.

To invite colleagues, send them three things: the Vercel address, the game password, and a room code.

> **"Waking up the game server…"** On the free plan, Render puts the server to sleep after about 15 minutes with nobody playing. The first person to open the game after that waits up to a minute. The password screen says so and continues on its own. Once someone is playing, the server stays awake.

---

## Optional: lock the server to your site

The password already keeps strangers out of the game. Setting `ALLOWED_ORIGINS` also stops other websites from using your Render server.

1. In Render, open **airblops-server → Environment** and set `ALLOWED_ORIGINS` to your game's address. Use the exact address, with no trailing slash:

   ```
   https://airblops.vercel.app
   ```

   To include Vercel's preview deployments, add a pattern after a comma. `*` stands for one part of the address:

   ```
   https://airblops.vercel.app,https://airblops-*.vercel.app
   ```

2. Save. Render restarts the server.

If you later host the game somewhere else, such as the single-file version inside a Google app, add that page's address too. Otherwise its password screen says *"This page is not allowed to use the game server"*.

## Everyday tasks

**Change the password.** In Render, open **airblops-server → Environment**, edit `GAME_PASSWORD`, save, and let Render deploy. The next time each person opens the game, they are told that the password has changed and asked for the new one. Anyone in a room at that moment is told to reload the page.

**Update the game.** Commit and `git push`. Render redeploys when `server/` or `shared/` change, and Vercel redeploys when `client/` or `shared/` change.

**Move to another Render address.** Change `VITE_SERVER_URL` in Vercel (Settings → Environment Variables), then **redeploy**. The address is built into the game when it is built, so saving the variable alone changes nothing.

## Single HTML file (Google app)

If the Google app only accepts one HTML file:

```bash
VITE_SERVER_URL=https://<your-server>.onrender.com npm run build:single --prefix client
```

Upload `client/dist-single/index.html`. It has the same password screen and talks to the same Render server. If you set `ALLOWED_ORIGINS`, add the origin of the page that hosts the file.

The game hasn't been tried inside the Google app yet. If mouse capture is blocked there, holding a mouse button and dragging still aims.

---

## Troubleshooting

| What you see | Why | Fix |
|---|---|---|
| Vercel build fails: *VITE_SERVER_URL is not set* (or *is not a valid URL*) | The variable is missing, mistyped, or not enabled for that environment (Production / Preview). | Vercel → Settings → Environment Variables: add or fix it for all environments. Then go to Deployments → ⋯ → **Redeploy**. |
| A redeploy ends with *Canceled by Ignored Build Step* | `vercel.json` skips client builds when only server files changed in the latest commit. | In the Redeploy dialog, untick **Use project's Ignore Build Step**. |
| Render deploy fails; the log says *GAME_PASSWORD is not set* | The password was left empty when the Blueprint was created. | Render → airblops-server → Environment → add `GAME_PASSWORD` → save. |
| Password screen: *Could not reach the game server* (after about a minute of "Waking up…") | `VITE_SERVER_URL` points to the wrong address, or the Render service is down. | Open `<server URL>/health`. If it works, fix `VITE_SERVER_URL` in Vercel and redeploy. If it doesn't, check the service's logs in Render. |
| Password screen: *This page is not allowed to use the game server* | `ALLOWED_ORIGINS` doesn't include this page's address. | Add the exact address, such as `https://airblops.vercel.app` (no trailing slash), or empty the variable. |
| Password screen: *Too many wrong passwords from your network* | 20 wrong attempts within 10 minutes from one network. An office shares one address. | Wait up to 10 minutes. |
| Password screen: *no game server configured* | This copy was built without `VITE_SERVER_URL`. | Rebuild with the variable set (see step 3, or the single-file command). |
| Room status stuck on *Connecting to the server…* | The server is waking up. | Wait up to a minute. If it never connects, check `<server URL>/health`. |

To run everything on your own computer first, see [README.md → Run it locally](README.md#run-it-locally).
