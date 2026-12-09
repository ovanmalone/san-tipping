# The San Footy Tipping 2027

A free footy tipping comp for San staff. It works on any phone or computer, keeps everyone's scores in one central database, and fills in results automatically after each game.

**How it fits together**

| Part | What it does | Cost |
|---|---|---|
| GitHub Pages (`docs/` folder) | Hosts the web app | Free |
| Firebase Auth | Sign-in by emailed link or Google, no passwords | Free (Spark plan) |
| Firestore | Stores tips, results and the ladder; enforces tip lockout on the server | Free (Spark plan) |
| GitHub Actions (`scripts/sync.mjs`) | Every 15 min on game days, pulls results from [Squiggle](https://api.squiggle.com.au), scores the rounds and rebuilds the ladder | Free (public repo) |

Until you complete step 4, the app runs in **demo mode** with made-up games and tipsters.

---

## Setup (about 30 minutes, one time)

### 1. Create the Firebase project
1. Go to <https://console.firebase.google.com> → **Add project** → name it e.g. `san-tipping`. You can turn Google Analytics off.
2. Stay on the free **Spark** plan. Nothing here needs billing.

### 2. Turn on sign-in
1. **Build → Authentication → Get started**.
2. **Sign-in method → Email/Password**: enable it, and also enable **Email link (passwordless sign-in)**. Save.
3. **Add new provider → Google**: enable it and pick a support email. Save.
4. **Settings → Authorised domains → Add domain**: `YOUR-GITHUB-USERNAME.github.io`.

### 3. Create the database
1. **Build → Firestore Database → Create database**. Choose location **australia-southeast1 (Sydney)** and **production mode**.
2. Open `firestore.rules` in this repo and replace `you@example.com` with your email, in lower case. Add any other organisers' emails, e.g. `['you@x.com', 'helper@y.com']`.
3. In Firestore, open the **Rules** tab, paste in the whole file and click **Publish**.

### 4. Connect the app
1. **Project settings (gear icon) → General → Your apps → Web (`</>`)**. Register the app; you don't need Firebase Hosting.
2. Copy the `apiKey`, `authDomain`, `projectId` and `appId` values into `docs/config.js`.
3. In the same file, set `adminEmails` to the same list you used in the rules.

(The web config isn't secret. Security comes from the rules.)

### 5. Get a key for the results sync
**Project settings → Service accounts → Generate new private key**. This downloads a JSON file. Keep it private and **never commit it to the repo**.

### 6. Put the code on GitHub
1. Create a new **public** repository, e.g. `san-tipping`. Public repos get unlimited free Actions minutes. The code holds nobody's data.
2. Upload everything in this folder, including the hidden `.github` folder. (On a Mac, press Cmd+Shift+. in Finder to show it.)
3. **Settings → Secrets and variables → Actions → New repository secret**:
   - `FIREBASE_SERVICE_ACCOUNT`: paste the entire contents of the JSON file from step 5.
   - `CONTACT_EMAIL`: your email. It's sent to Squiggle as a courtesy so they can contact you if needed.
4. **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `/docs`** → Save.

### 7. First sync
**Actions → Sync AFL results → Run workflow**. After about a minute the log should show something like `games: 216 from Squiggle, 216 updated`. The 2027 fixture is now loaded.

### 8. Try it
1. Open `https://YOUR-GITHUB-USERNAME.github.io/san-tipping/`, sign in and pick a display name.
2. You'll be "waiting for approval". Open the **Admin** tab and approve yourself.
3. Share the link. As people join, approve them in **Admin**.
4. Tip for phones: open the link, then use **Share → Add to Home Screen** (iPhone) or **⋮ → Add to Home screen** (Android). It then opens like an app.

---

## Running the comp

- **Approvals**: new sign-ups wait in **Admin** until approved, so strangers who find the link can't join.
- **Bonus games**: in **Admin**, choose a round and set any game to ×2 or ×3. Tipsters see the badge on the Tips page.
- **Wrong or missing result**: enter the score by hand in **Admin**. Clear both boxes to go back to automatic.
- **After approving or removing people mid-season**, press **Recalculate ladder**.
- Admin changes reach the ladder at the next sync: within 15 minutes between 11am and 1am, or overnight otherwise. To update straight away, use **Actions → Sync AFL results → Run workflow**.

## Scoring

- 1 point per correct tip, multiplied for bonus games.
- Draw: 1 point to everyone who tipped that game, whichever team they picked.
- Margin game: the first game of each round. Margin error = the difference between "my team by N" and what that team actually won (or lost) by. If no margin is entered, the error is 100 for that round. Change `MISSING_MARGIN_ERR` in `docs/scoring.js` to adjust.
- Ladder order: points, then lowest total margin error.
- Tips lock at each game's scheduled start. This is enforced by the database rules, so it can't be beaten by fiddling with the page.
- Nobody can see anyone else's tip for a game until it starts.

## Good to know

- **Free-tier limits**: Firestore's free tier allows 50,000 reads a day. The sync uses roughly 15,000 on a game day and the app about 20 per page view, which is plenty for 10–50 tipsters.
- **Schedule keep-alive**: GitHub pauses scheduled jobs in repos with no commits for 60 days. The workflow makes a tiny commit about once a month so the sync keeps running.
- **Tests**: run `npm install` then `npm test` to check the scoring and sync logic.
- **Next season**: change `season` in `docs/config.js` and `SEASON` in `.github/workflows/sync.yml`.
