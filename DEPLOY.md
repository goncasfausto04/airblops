# Putting Airblops online (Supabase + Render + Vercel)

This guide takes you from the code on your computer to a game your colleagues can open with a link. It takes about 20 minutes, and everything runs on free plans.

When you are done:

- The game is at an address like `https://airblops.vercel.app`.
- The first time, each player **creates an account**: a username, a password typed twice, and the **team password**, which you choose in step 3. After that they log in with just their username and password. With "Stay logged in" ticked, the browser keeps them logged in for 30 days.
- Their username is their name in the game.
- Players on different computers can meet in the same match with a 4-character room code.
- If the server was asleep, the game opens on a "Waking up the game server…" screen with a timer and carries on by itself.

> **Already deployed the password-only version?** Your Render and Vercel setup stays as it is. Follow [Upgrading from the password-only version](#upgrading-from-the-password-only-version) instead.

## How the pieces fit

| Part | Runs on | What it does |
|---|---|---|
| Accounts database | **Supabase** | Stores usernames and password hashes (never the passwords themselves). |
| Game server (`server/`) | **Render** | Creates accounts and logs players in, then connects them in rooms. It is the only part that knows the team password and the database address. |
| Game page (`client/`) | **Vercel** | The game itself. It must know the Render server's address, which you give it as `VITE_SERVER_URL`. |

Set them up in that order: Render needs the database address, and Vercel needs the address Render gives you.

## Before you start

- A **GitHub** account, plus **Supabase**, **Render** and **Vercel** accounts. The easiest way is to sign up to all three with "Continue with GitHub".
- The team password you want your colleagues to use when they create an account.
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

## Step 2: Create the accounts database on Supabase

1. Open [supabase.com/dashboard](https://supabase.com/dashboard) and click **New project**. Create an organization first if it asks (the free plan is fine).
2. Fill in:
   - **GitHub (optional):** leave it empty. The game server creates its own table, so Supabase doesn't need the repository.
   - **Project name:** `airblops`.
   - **Database password:** click **Generate a password**, then **Copy**, and keep it somewhere safe; you need it in step 4 of this list. It must be made of **letters and digits only**: other characters, such as `@`, `#` or `/`, break the connection string unless you escape them.
   - **Region:** click **Need a specific region?** and pick Central EU (Frankfurt), the same region as the Render server. Plain "Europe" works too, a little slower.
   - **Data access:** untick **Enable Data API**. The game server talks to the database directly, so the public API isn't needed, and turning it off means the accounts table can't be reached through it.
   - **Advanced configuration:** leave as it is.
3. Click **Create new project** and wait a minute or two until the project is ready.
4. Click **Connect** at the top of the project page and choose the **Direct** tab ("Connection string"). Ignore the "Framework" tab and its "Database access requires the Data API" warning: that is for apps that use Supabase's client library, and the game server doesn't. Under **Direct**, choose the **Session pooler** method (type **URI**, if asked), then copy the string. It looks like this:

   ```
   postgresql://postgres.abcdefghijklmnop:[YOUR-PASSWORD]@aws-0-eu-central-1.pooler.supabase.com:5432/postgres
   ```

   Replace `[YOUR-PASSWORD]`, brackets included, with the database password from step 2. This is your **database URL**. Treat it like a password: anyone who has it can read and change the accounts.

   Use the **Session pooler** string, not "Direct connection". The direct address works only over IPv6, which Render's free plan can't reach.

You don't need to create any tables. The game server creates its table, `airblops_accounts`, the first time it connects.

> **Free Supabase projects pause after about a week without use.** If nobody plays for a week, the account screen says *"The account database is not responding"*. Open the Supabase dashboard and click **Restore project** on the paused project. Accounts are kept. Anyone who is already logged in can keep playing while the database is paused; only creating accounts and logging in need it.

## Step 3: Start the server on Render

1. Open [dashboard.render.com](https://dashboard.render.com) and click **New → Blueprint**.
2. Connect your GitHub account if asked, give Render access to the `airblops` repository, then select it.
3. Render reads [`render.yaml`](render.yaml) and shows one service, **airblops-server** (free plan, Frankfurt). Give the Blueprint any name, for example `airblops`.
4. Render asks for three values:

   | Key | What to enter |
   |---|---|
   | `GAME_PASSWORD` | The **team password**. People need it once, when they create an account. |
   | `DATABASE_URL` | Your database URL from step 2. |
   | `ALLOWED_ORIGINS` | Leave **empty** for now (see "Optional: lock the server to your site" below). |

5. Click **Deploy Blueprint** and wait for the service to show **Live**. The first deploy takes a few minutes.
6. Open the **airblops-server** service and copy its address at the top of the page, for example `https://airblops-server.onrender.com`. Render may add a suffix, as in `https://airblops-server-ab12.onrender.com`; always use the address it shows you. This is your **server URL**.
7. Check it: open `<server URL>/status` in your browser. You should see something like `{"ok":true,"protocol":3,"accounts":"ok",...}`. (`/health` gives the same answer and is what Render checks, but ad blockers such as uBlock Origin block that address on Render sites.)
   - If it shows `"accounts":"unavailable"`, the server can't reach the database. Check `DATABASE_URL` (see the troubleshooting table at the end).

> The server will not start without `GAME_PASSWORD` and `DATABASE_URL`. If the deploy fails and the log says one of them *is not set*, go to the service's **Environment** tab, add it, and save. Render deploys again.

## Step 4: Put the game page on Vercel

1. Open [vercel.com/new](https://vercel.com/new) and import the `airblops` repository. If it is not listed, click "Adjust GitHub App Permissions" and allow it.
2. On the **Configure Project** screen:
   - **Project Name:** this becomes the address, `https://<project-name>.vercel.app`.
   - **Framework Preset**, **Root Directory** (`./`) and **Build settings:** leave them as they are. [`vercel.json`](vercel.json) already sets them.
   - **Environment Variables:** add one.

     | Key | Value |
     |---|---|
     | `VITE_SERVER_URL` | Your server URL from step 3, such as `https://airblops-server.onrender.com`. Just the address, without `/status`. |

3. Click **Deploy**. It takes about a minute.
   - If the build fails with **"VITE_SERVER_URL is not set"**, the variable is missing. This check is on purpose: it stops a copy of the game that can't go online from being published. See the troubleshooting section below.
4. Click **Visit**, or copy the address from the project's **Domains**. You should see the **Create account** screen over the map.

## Step 5: Try it

1. Open your Vercel address. Under **Create account**, choose a username, type a password twice, enter the team password and press **Enter**. The menu appears, with your username as your callsign.
2. Under **Squadron room**, click **Host**. The status says `In room ABCD. Waiting for others…`.
3. On another computer (or in a private window), open the same address, create a second account, enter the code and click **Join**. Both sides now show `… with 1 other player`.
4. Both click **Play**. Bots fill the empty slots, and each player sees the other under their username.

To invite colleagues, send them three things: the Vercel address, the team password, and a room code.

> **"Waking up the game server…"** On the free plan, Render puts the server to sleep after about 15 minutes with nobody playing. The first person to open the game after that waits up to a minute. The game opens on a loading screen with a timer and carries on by itself once the server answers. Once someone is playing, the server stays awake.

---

## Upgrading from the password-only version

If Render and Vercel already run the earlier version (one shared password, no accounts), you only add the database. **Do the steps in this order**: the new server refuses to start without `DATABASE_URL`.

1. Create the Supabase project and copy the database URL ([step 2](#step-2-create-the-accounts-database-on-supabase)).
2. In Render, open **airblops-server → Environment**, click **Add Environment Variable**, enter `DATABASE_URL` with the database URL, and save. Render only asks for new Blueprint variables when the Blueprint is first created, so you have to add this one by hand. Render restarts the old version, which ignores it.
3. Commit and push the new code. Render and Vercel both redeploy. You don't need to change anything in Vercel.
4. Open `<server URL>/status` and check that it shows `"protocol":3` and `"accounts":"ok"`.

`GAME_PASSWORD` keeps its value and becomes the team password, which people now enter only when they create an account. Everyone creates an account the first time they open the new version. If you push before adding `DATABASE_URL`, the Render deploy fails and the previous version keeps running; add the variable and click **Manual Deploy → Deploy latest commit**.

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

If you later host the game somewhere else, such as the single-file version inside a Google app, add that page's address too. Otherwise its account screen says *"This site is not allowed to use the game server"*.

## Everyday tasks

**Change the team password.** In Render, open **airblops-server → Environment**, edit `GAME_PASSWORD`, save, and let Render deploy. Only new accounts need the new password. Changing it also **logs everyone out**, because login sessions are signed with a key made from `GAME_PASSWORD` and `DATABASE_URL`. Accounts are kept, and everyone logs in again with their own username and password. Changing `DATABASE_URL` (for example a new database password) logs everyone out in the same way.

**Someone forgot their password.** There is no reset by email. In Supabase, open **Table Editor → airblops_accounts**, delete that person's row, and let them create the account again. They can pick the same username.

**See who has an account.** Supabase → **Table Editor → airblops_accounts** lists usernames, when each account was created and when it last logged in. The `password_hash` column holds only a scrambled form of each password; nobody can read the passwords from it.

**Update the game.** Commit and `git push`. Render redeploys when `server/` or `shared/` change, and Vercel redeploys when `client/` or `shared/` change.

**Move to another Render address.** Change `VITE_SERVER_URL` in Vercel (Settings → Environment Variables), then **redeploy**. The address is built into the game when it is built, so saving the variable alone changes nothing.

## Single HTML file (Google app)

If the Google app only accepts one HTML file:

```bash
VITE_SERVER_URL=https://<your-server>.onrender.com npm run build:single --prefix client
```

Upload `client/dist-single/index.html`. It has the same loading and account screens and talks to the same Render server. If you set `ALLOWED_ORIGINS`, add the origin of the page that hosts the file. Inside an embedded app the browser may block storage, in which case players log in each time they open the game.

The game hasn't been tried inside the Google app yet. If mouse capture is blocked there, holding a mouse button and dragging still aims.

---

## Troubleshooting

| What you see | Why | Fix |
|---|---|---|
| Vercel build fails: *VITE_SERVER_URL is not set* (or *is not a valid URL*) | The variable is missing, mistyped, or not enabled for that environment (Production / Preview). | Vercel → Settings → Environment Variables: add or fix it for all environments. Then go to Deployments → ⋯ → **Redeploy**. |
| A redeploy ends with *Canceled by Ignored Build Step* | `vercel.json` skips client builds when only server files changed in the latest commit. | In the Redeploy dialog, untick **Use project's Ignore Build Step**. |
| Render deploy fails; the log says *GAME_PASSWORD is not set* or *DATABASE_URL is not set* | The value was left empty when the Blueprint was created, or added after it (Render doesn't ask again). | Render → airblops-server → Environment → add the variable → save. |
| Account screen: *The account database is not responding*; `/status` shows `"accounts":"unavailable"` | The Supabase project is paused (about a week without use), or `DATABASE_URL` is wrong. | In Supabase, click **Restore project** on the paused project. If it isn't paused, check `DATABASE_URL` in Render: the **Session pooler** string, with your real database password in place of `[YOUR-PASSWORD]`. Render's logs show `accounts-unavailable` with the database's error message. |
| The loading screen says *taking longer than usual* and never finishes | `VITE_SERVER_URL` points to the wrong address, or the Render service is down. | Open `<server URL>/status`. If it works, fix `VITE_SERVER_URL` in Vercel and redeploy. If it doesn't, check the service's logs in Render. |
| Loading screen: *Can't reach the game server*, with a note about ad blockers | Requests to the server fail at once, so the browser isn't sending them. Usually an ad or tracker blocker, sometimes a company network filter or no connection. | Turn the blocker off for the game's site (uBlock Origin: click its icon, then the big power button), or allow `onrender.com`. On a company network, ask IT. |
| *Wrong team password* when creating an account | The team password is the value of `GAME_PASSWORD` on Render. | Check it in Render → airblops-server → Environment. |
| Everyone was logged out at once | `GAME_PASSWORD` or `DATABASE_URL` changed. | Nothing to fix: accounts are kept, so everyone logs in again. |
| Account screen: *This site is not allowed to use the game server* | `ALLOWED_ORIGINS` doesn't include this page's address. | Add the exact address, such as `https://airblops.vercel.app` (no trailing slash), or empty the variable. |
| Account screen: *Too many wrong attempts from your network* | 20 wrong team passwords or logins within 10 minutes from one network. An office shares one address. | Wait up to 10 minutes. |
| Loading screen: *no game server configured* | This copy was built without `VITE_SERVER_URL`. | Rebuild with the variable set (see step 4, or the single-file command). |
| Room status stuck on *Connecting to the server…* | The server is waking up. | Wait up to a minute. If it never connects, check `<server URL>/status`. |

To run everything on your own computer first, see [README.md → Run it locally](README.md#run-it-locally).
