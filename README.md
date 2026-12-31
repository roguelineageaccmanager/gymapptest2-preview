# Gym Tracker

A gym tracker that works offline on your phone, plus friends, leaderboards,
shared routines/themes and admin-published announcements for signed-in users.

- Web app: https://roguelineageaccmanager.github.io/gymapptest2/
- Android app: built by GitHub Actions and published as the `latest` release

The leaderboard places the avatar left and a plain name beside it. The rank icon
is on the right with a subtle fade immediately to its left. Board selection is
compact; rows have no outline and position numbers have no surrounding circles. Profile
banners remain available on member profiles. Graphite is the default palette;
explicit saved custom themes/colors remain intact. Workout editor exercises are numbered
in order; drag a numbered handle, or focus it and press Alt + Up/Down, to reorder.
See [the v4.7.0 update notes](docs/BIG_UPDATE.md).

The first sign-in after confirming a new account opens full-screen setup.
Search for your gym in Graz or choose **Home or another gym**.
Choose the units you log in, then
select plate sizes in the units printed on the plates. Skip this step if
you’re unsure. Preview an optional profile picture and tap **Save photo**
to upload it. Two short steps cover your routine, weight entry and rest timers.
If you close early, continue on the same device from **Settings → Your setup →
Resume quick setup**.

Profile pictures: in Settings, use **Edit picture** under your account.
JPEG, PNG and WebP uploads are cropped to a small square; **Remove picture**
restores initials. Only the owner and accepted friends can read pictures.

Tap a person in **Leaderboard** or **Friends** to open their profile. Profiles show
the aggregate stats, latest weight and exercise bests they already share with you;
they do not expose private workout history. Your own profile includes local stats.
Settings has **Edit picture** and **Edit banner**. Each opens its own image/color
editor; tap your display name to view your profile. A pencil beside it edits your display name or unique @username. Email stays in the full-screen **Account settings** page, alongside password changes, sign-out and deletion. Email changes require inbox confirmation; saved passwords remain masked. Manual sync remains in Leaderboard. Banner images are cropped to a 768×256 JPEG, stripped of metadata and
bounded to 180 KB. Banners save per account and appear on profiles and leaderboard
entries; only the owner and accepted friends can read them.

Rest-picture editing lives in **Plan → Rest day**. This built-in card edits only the
picture and does not count as a workout or change your schedule. New UI surfaces
follow the saved background, border and text colors, including profile stat cards.

Themes live in **Settings → Appearance → Theme**. Choose from 12 compact palettes,
customize it, then use **Save current theme**. Saved presets can be shared with
everyone signed in; the gallery appears in **Settings → Shared themes**.
Existing themes previously sent privately remain private.

## Friends in Preview

Open **Friends → Leaderboard** and tap the category to switch between strength rank, completed sets, workouts, gym time, best streak, body weight and your chosen exercises. **Completed sets** counts working sets from saved sessions through today. A finished left/right pair counts once. Warm-ups and incomplete pairs are excluded. Edits and deletions update the total on the next successful sync. A dash means the app has no published count. To join, use **Settings → Privacy & notifications → Join friends leaderboard**.

Tap **Training now** from the leaderboard or friends list, then select a friend to see their workout. Only accepted friends appear. The app marks a matching saved routine as **Planned routine** when live counts are unavailable. A missing match leaves just the workout name.

To share progress, open **Workout options → Share live progress** during a running session and confirm. This shares exercise names and completed and total working sets with accepted friends. Weights, reps and notes are excluded from the live update. Choose **Stop sharing progress** from the same menu to stop. Consent applies to this workout and page only. The last update expires after 18 seconds without a foreground update, or up to 90 seconds after a background update. The existing workout name can remain visible longer.

The [optional database migration](supabase/migrations/20261227084841_friend_workout_progress.sql) enables live progress. The leaderboard count uses the existing shared rank snapshot and works independently. Test the migration with the [local SQL checks](tests/integration/friend-workout-progress.sql) in a disposable database.

The [member summary migration](supabase/migrations/20261228201500_member_summary_batches.sql) limits profile and leaderboard calculations to requested accounts. The app batches up to 40 members per request. On older databases it filters the existing summary function by user ID before the API row limit applies. The original function remains available to older clients.

Preview also has **Friends** and **Gym dates** tabs. Signed-in users can open **Announcements** from the header.
The Friends section shows next-workout summaries beside each friend. The leaderboard opens on **Strength rank**, sorted by the same overall strength score shown in Stats. Rank scores publish after sync with score sharing enabled; older clients show no rank until an updated device syncs. Total weight lifted is no longer a profile tile or leaderboard category. Exercise weights and body-weight logs remain available for logging and rank calculations.
Use **Plan → Share routines** to select individual routines or all current routines.
**Announcements** contains posts from server-appointed app admins. Admins can publish,
edit and remove their own posts; signed-in members can read them. The role is
separate from strength ranks and cannot be granted through account metadata.
Chat, replies and chat-notification controls are removed from updated clients;
existing server history remains for older installed versions. Updated devices
unsubscribe from old chat delivery. Historical chat setup notes are archival.
Choose **Settings → pencil → Display name** to edit the name shown on your profile
and leaderboard; unique @usernames still identify accounts and find friends.

A **Preview update available** banner appears above the page headers. **Update**
starts the update and shows its progress. **Later** dismisses the banner for that
build, which remains available under App & updates in Settings. The banner uses
the saved update and button colors.
**Patch notes** under the update row opens release changes, including previous-release notes.

**Rest timers** can be turned off in Settings → Training, separately per account.
Turning them off hides the rest bar and disables its sound/vibration; your workout
stopwatch and set logging still work. The Android APK shows an ongoing notification
for a started workout with its routine, set progress, selected exercise and elapsed
time (or the current rest countdown), plus the next exercise and scheduled workout.
At the end of rest, a separate **Rest ready** alert uses your chosen sound/vibration.
Choose **Plan → Rest alert** for Beep, Chime, Bell or Silent, Preview sound and a
separate Vibrate switch. These choices save per account. Android notification
channel settings can override sound/vibration; notification permission is required. Tap it to reopen the workout. Allow Android's
notification prompt when starting a workout. Finish/Cancel removes the notification;
viewing a routine alone does not create one. The website retains its in-app running
bar. Notification visibility/dismissal and sleeping-device scheduling follow Android
settings; this is not an exact-alarm reminder. No sensor or location access is used.

## What's where

Create a routine in **Plan**, then open it from **Today**. On a rest day,
**Train anyway** lets you pick any routine with exercises. The saved workout card
lets you reopen the log and shows when it has synced to your account. Cancelling a workout keeps the previous saved values.

Find **Stair Climber**, **Incline Treadmill Walk** and other timed cardio under
**Conditioning → Machine** in the exercise library. These entries default to a
10-minute target. Enter the actual time in seconds (for example, 720 for 12 minutes).
Cardio duration appears in Analytics and is excluded from strength LP.

**Calendar** keeps its monthly view by default. Choose **Settings → Appearance →
Calendar view → Compact years** for one small activity band per year, with seven
weekday rows and month labels. Filled squares are dates you logged a workout;
rest days and bypasses do not become gym-attendance squares. Tap a square or use
**Choose date** for a larger date control. The view saves per account and works
offline. **Jump to today** has been removed.

Tap the **streak** on any main page for current/best values, the gym/rest/bypass
breakdown and rules. A logged workout or bypass starts a streak; planned rest
days then add calendar days. Missing a scheduled workout breaks the streak only
after that day ends. Rest credits use your current weekly plan. Without an
assigned weekly plan, only logged/bypassed dates count. Historical logs are
unchanged; existing best-streak records remain a lower bound. Streaks refresh
when the local date changes or you return to the app.

**Stats** opens on **Your rank**. The fixed ladder runs from Iron to Challenger,
with fixed tier colors and emblems that evolve through divisions 4 → 1. **Bodygraph** separates traps, mid-back, lats, abs and obliques, with six visual ab sections and both front/back views. Regional breakdowns do not change overall scoring.
**Analytics** keeps body weight and exercise records; **Progress** has friends-only pictures
with a full searchable Unicode emoji picker and friends-only comments. Comments load 30 at a time, allow authors to delete their own posts, and are limited to 1,000 characters and 20 per minute. **Your rank → Rank calculator** previews ranks without changing history; it no longer occupies a separate Stats tab.
Only exercises in routines assigned to the current weekly split contribute to ranks. Removing an exercise or unassigning its routine leaves its logged history available in Analytics.
The neutral body color is editable in **Settings → Appearance → Bodygraph** and coordinates with the built-in themes. Rank colors follow the same fixed palette for every account. Tier names follow
[Riot’s tier ladder](https://support.riotgames.com/en-us/league-of-legends/gameplay/ranked-tiers-divisions-and-queues); emblems and strength thresholds are Gym Tracker’s own.

Scores share automatically by default. Use **Settings →
Leaderboard scores** to refresh scores or disable sharing; opt-out also blocks
uploads from older app versions.

In **Plan → Training → Defaults**, choose whether automatic warm-ups apply to
the first lift or every lift. Workouts keep previously programmed warm-up counts
even when automatic warm-ups are off. Warm-up rows save separately from working
sets and are excluded from strength ranks, records and working-set volume.
Older clients cannot silently discard this data.


| Path | What it is |
|---|---|
| `index.html`, `css/app.css` | The page shell and its one stylesheet |
| `js/main.js` | Start-up: loads data and wires up every page |
| `js/core/` | Helpers: safe HTML rendering, storage, dates, tabs and the back button |
| `js/domain/` | Pure logic with no UI: plans, logs, merging, gym dates, backup. This is the unit-tested part. |
| `js/ui/` | One file per screen: today, plan, calendar, stats, crew (announcements, leaderboards and friends), settings, workout |
| `js/cloud/` | Supabase: account, sync, friends, announcements and progress |
| `vendor/supabase.js` | Pinned supabase-js, copied in by `npm run vendor`, so no code is loaded from a CDN |
| `sw.js` | Offline support for the web version |
| `supabase/migrations/` | Database changes, in order. `supabase/schema.sql` is generated from them. |
| `tools/build-apk.sh` | Wraps the web app as an Android app (Capacitor) |

The app has **no build step**. Edit a file, reload, done. npm is only needed for tests.

## Data and privacy

- **Without an account,** everything stays on the phone: workouts, plan, weigh-ins and settings.
- **Account appearance:** theme, custom colors, workout initials and leaderboard choices save with your account and follow you across devices. Each account has its own local preference cache. Offline changes and color resets sync when connected; switching accounts never copies appearance settings between them. Rest-day pictures continue syncing with the plan. Account preferences use the existing authenticated account metadata service, with requests bound to the account token captured when they start.
- **With an account,** your plan, workout history (with each set, date and duration, and the food and drink logged before or after a workout), last-used weights, bypass days and weigh-ins sync to your account so you can use several devices. Only you can read them. Deletions sync too. The format is shared with the previous app version, so old and new versions can be used on the same account, with one exception: food and drink logged with a workout (from 3.1.0) is removed again by any device still on 3.0.0 when it syncs, so update every phone and browser to 3.1.0 to keep it.
- **Friends** are people whose request you accepted. You find someone by their exact username, so the list of users can't be browsed. Friends can see:
  - your username;
  - stats you choose to share: strength rank, number of workouts and training time (the database computes these from your synced history, so they update after every synced workout and show when you trained and for how long), your streak, and how many routines and exercises your plan has;
  - routines you choose to share;
  - the name and date of your next scheduled workout, without your full plan or history;
  - your latest weigh-in when you enable sharing in Settings. Accepted friends can see that entry. Your weigh-in history stays private.
- **Gym dates** are visible only to your friends, or only to the friends you pick. A date can be cancelled but not changed, so a reply always refers to the time and place it was given for. If someone is a friend of your friend but not yours, they appear only as a number ("+2"), never by name.
- **Ending things:** you can decline or cancel requests, remove friends and block people. A removed or blocked person immediately loses access, and their replies to your gym dates (and yours to theirs) are removed; a blocked person can't find you or send requests again. Username searches are limited to 30 an hour, and friend requests to 20 a day. A blocked person gets no error message: their requests just never arrive (they could still notice that nothing happens).
- **Age:** creating an account requires confirming you are 14 or older, or that a parent or guardian agreed.
- **Deleting your account** (Settings → Account settings → Delete account) removes your account, everything stored for it in the cloud, and its entries in the sign-in audit log.
- **Limits:** each account can store up to 1 MB of plan, 8 MB of workout history, 20,000 weigh-ins and 50 shared routines, and post 20 gym dates a day (30 upcoming at once), far more than real use.
- **Signing out** ends the session on this device only; "Sign out on all devices" ends it everywhere (e.g. after losing a phone; other devices stop within the hour their current access lasts, and the app says so if the request fails).
- **Signing in** happens only through the app's own form (or the code in a reset email). A link with someone else's session is ignored. Workouts on the phone that belong to no account join the account you sign in to through the form; if they belong to another account, or the sign-in did not come from the form, the app names the account and asks first.
- **Shared phone:** when you sign out you can remove your data from the phone (only after it reached your account, unless you accept losing what didn't). If a different account signs in, the app asks before mixing anyone's workouts, and nothing syncs until that is answered.
- **Live updates** carry only gym-date changes your friendship allows you to see; who replied to a date is never broadcast.

All of this is enforced by row-level security in the database, not just by the app. The [database tests](tests/integration/database.test.js) check the access allowlist, workout progress and member summary visibility.

**Hosting limit:** the web app is served from `roguelineageaccmanager.github.io`, an
origin shared by every GitHub Pages site of that account. Any other page published
there can read the web app's stored data, including the sign-in token. Publish
nothing else under that account, or move the app to its own domain. The Android
app is not affected.

## Database setup

**New Supabase project:** paste `supabase/schema.sql` into the SQL Editor and run it.
Then put the project URL and the publishable key in `cloud-config.js`, and set the
Auth Site URL and redirect URL to the deployed web address.

**Existing project (the live app):** migrations are applied by GitHub Actions, not
by hand. `.github/workflows/supabase-deploy.yml` runs on every push to `main` that
changes `supabase/migrations/` or `supabase/templates/`, and can be started by hand
with *dry run* to see what it would do. It:

1. links the project and reads which migrations it has already recorded;
2. records the migrations that were applied by hand before this workflow existed
   (`supabase/applied-before-ci.txt`) and forgets the old name of the renamed one
   (`supabase/renamed-migrations.txt`), so nothing is applied twice;
3. applies the remaining migrations in order (`supabase db push`, via
   `tools/deploy-db.sh`);
4. sets the password-reset email (`supabase/templates/recovery.html`, which
   contains the code the Android app asks for) through the Management API.

One-time setup by the project owner: create a GitHub environment called
`production` (Settings → Environments), add required reviewers, limit it to the
`main` branch, and add these **to the environment**, not to the repository, so
only approved jobs can read them:

| Name | Kind | Value |
|---|---|---|
| `SUPABASE_ACCESS_TOKEN` | secret | A personal access token (Supabase → Account → Access tokens) |
| `SUPABASE_DB_PASSWORD` | secret | The database password |
| `SUPABASE_PROJECT_REF` | variable | `aiiyombsmvlbhifxgkhp` |

The seven new migrations, applied in this order:

1. `20261024000000_friendships.sql` closes a security hole and adds unfriending and blocking:
   - It **fixes a hole that let anyone make themselves an accepted friend of any user** and read their data.
   - It adds decline, cancel, unfriend and block, and a limit of 20 requests a day.
   - It removes duplicate requests (where A asked B and B also asked A), keeping the accepted one.
2. `20261024000001_privacy.sql` adds the privacy rules described above.
   - Weight sharing starts **off** for everyone.
   - Friends see plan counts and stats only from people who share stats.
   - New accounts need the age confirmation, which the new app sends.
   - Older app versions can no longer look up usernames to add friends, create accounts, or read friends' weights directly, so release the new app together with this migration.
3. `20261024000002_gym_dates.sql` adds gym dates.
4. `20261024000003_policy_performance.sql` speeds up the original row-level security policies and removes table rights the app never uses.
5. `20261024000004_storage_limits.sql` limits how much one account can store (existing rows are not checked).
6. `20261024000005_plain_text.sql` keeps markup from other people away from the original app, which shows names unescaped: shared routines containing `< > " \`` are refused (existing ones are deleted; the owner's own routine stays), and a rest picture that is not image data is dropped. Your own routine and workout names stay exactly as typed, because both apps identify routines and workouts by name. This app also turns markup into look-alikes (such as ‹ ›) in routines it shares, and, when this phone's data may come from someone else (after a sign-out, a restored backup file, or data that belonged to no account or to another one), defuses tag-like markup ("<" before a letter) in text that the account does not already have, in every routine, exercise, workout and lift that differs from the account's copy (a defused name that is already taken gets a number; drafts and a running workout follow; only routines, exercises and workouts the account actually shows count as its text, never deletion records or ids; a routine the account deleted is dropped rather than renamed). Names like "Arms <3", quotes and anything the account already has stay as they are. Deletion records (workouts, days, routines) are never taken from a backup file.
7. `20261024000006_verify_access.sql` checks once, on the deploy that applies it, that the live database has no row-level security policies (by name), API-callable functions (by signature), API-readable views or live-update tables beyond those these migrations define, for example ones added in the dashboard. If it finds any it stops and lists them: drop them, or add them to the migration on purpose, then run the deploy again. Changes made in the dashboard later are not checked.

After the first deploy, check for friendships created through the hole. In
particular, look for `accepted` rows that nobody remembers accepting:

```sql
select f.created_at, a.username as requester, b.username as target
from friend_requests f join profiles a on a.id = f.requester_id join profiles b on b.id = f.target_id
where f.status = 'accepted' order by f.created_at;
```

The app keeps working before the migrations are applied. Gym dates then show
"Gym dates are not available yet" instead.

## Development

```bash
npm ci                          # test tooling only
npx playwright install chromium # browser for the end-to-end tests (once)
npm run serve                   # http://127.0.0.1:4173 (uses cloud-config.js, i.e. the live project)
npm run lint
npm test                        # unit tests (pure logic + project consistency)
npm run test:db                 # disposable PostgreSQL in memory, no Docker or credentials
npx supabase start              # local Supabase in Docker for end-to-end and Android tests
npm run test:e2e                # browser tests (Pixel 7 viewport) against the local database
npm run test:android            # builds the APK, boots an Android emulator, runs tests/android
```

`npm run test:db` applies the migrations to a fresh PGlite database and runs `supabase/verify-access.sql` and the SQL tests under `tests/integration/`. It provides local substitutes for Supabase roles, Auth and Vault objects and skips the `pg_net` extension. This checks SQL behavior without exercising hosted Auth, Realtime or notification delivery.

The end-to-end and Android tests require local Supabase so they cannot create test accounts on the live project.

For account work, start in `js/ui/settings.js` for the forms and
`js/cloud/sync.js` for sign-in and sync. Supabase Auth owns credentials and
session creation, and the hosted Email provider setting controls whether signup
returns a session immediately. The app reads handles and display names from
`public.profiles`. A private database trigger mirrors display names into Auth
metadata for Studio's Users tab.

`npm run test:android` needs the Android SDK (`platform-tools`, `emulator`,
`system-images;android-35;google_apis;x86_64`) and JDK 21. It builds the APK
pointed at the local database, installs it on a headless emulator and drives the
real app through its WebView with Playwright.

After adding a migration, run `npm run schema` to regenerate `supabase/schema.sql`.
Bundle changes into public `MAJOR.MINOR.0` releases, for example `5.6.0` → `5.7.0`. Keep work local between releases. Show update offers for bundled versions and keep routine cache refreshes silent.

After changing any file the app loads, run `npm run sw-hash` in the repository you intend to publish. New runtime files belong in the offline file list in `sw.js`. For a display-version bump, edit `js/version.js` and the `VERSION` in `sw.js`. The command generates the worker fingerprint and the matching `Version` file. Commit both with the assets they describe, and verify them with `npm run sw-hash -- --check`.

The browser offers a build after its worker has downloaded and verified the complete offline shell. Finish any workout and close other preview tabs or the second preview phone before applying it. If the running app cannot open its update controls, save your work and use the recovery page. It loads independently of the cached app and leaves browser data in place. [Refresh Preview](https://roguelineageaccmanager.github.io/gymapptest2-preview/refresh-preview.html)

Run the loopback update browser suite with `npx playwright test -c playwright.updates.config.js`. It can run with no Supabase instance. Set `GYM_UPDATE_LEGACY_REPO` to an unmodified prior checkout to include the legacy recovery case. `GYM_UPDATE_SIBLING_REPO` can point at the other environment's checkout for the same-origin isolation case.
`tests/unit/project.test.js` fails if they disagree.

## Android signing

Earlier versions were signed with `android-signing/debug.keystore`, which was
committed to this public repository, so anyone could sign an app that Android
accepted as an update. That key is removed and treated as compromised.

Releases are now signed with a private EC (P-256) key, protected by a random
password, that exists only in GitHub secrets, and the APK is no longer debuggable. The new key is introduced by **APK signature
key rotation**: the old key signs a statement that the new key replaces it, so
installed apps update without a reinstall, and on Android 9 and newer the old key
can no longer sign updates afterwards. In the rotation the old key keeps only
what an update needs: it loses rollback, shared user id and account
authentication. It keeps the permission capability, because the app declares a
signature permission (added by androidx) and Android refuses the update without
it (tested on Android 15). So an app signed with the public key could still be
granted that one permission, which guards only androidx's internal,
non-exported receivers.

Android 6 to 8 do not understand rotation: there the APK still carries the old
key's signature, so updates keep working, but so would a forged update signed
with the public key. That residual risk ends only when those phones are retired.

One-time setup by the repository owner:

1. Create an EC (P-256) certificate for the backup on your own computer. It asks
   for a pass phrase that protects the private key: choose a strong one and keep
   it apart from the key, which stays offline. RSA certificates are refused.
   `openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -keyout backup-key.pem -out backup-cert.pem -days 3650 -subj /CN=Tracker-backup`
   (in Git Bash on Windows, prefix it with `MSYS_NO_PATHCONV=1`)
2. In the `production` environment (see Database setup) add:
   - secret `ADMIN_GH_TOKEN`: a fine-grained token for this repository with
     *Environments*, *Secrets* and *Variables* read/write, used once to store the key;
   - variable `KEYSTORE_BACKUP_CERT`: the contents of `backup-cert.pem`.
3. Run **Actions → Set up Android release signing (run once)**. It creates the
   key and the rotation proof (`tools/create-release-key.sh`), stores them as the
   `production` secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
   `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` and `ANDROID_SIGNING_LINEAGE_BASE64`
   and the repository variable `ANDROID_CERT_SHA256` (the public fingerprint), and
   uploads a backup encrypted to your certificate as a 1-day artifact. It refuses
   to run again unless *replace existing* is ticked.
4. Within a day (GitHub then deletes it), download the backup and keep it,
   still encrypted, outside the repository folder next to `backup-key.pem`.
   Then delete the artifact and the `ADMIN_GH_TOKEN` secret, and revoke the
   token itself (GitHub → Settings → Developer settings). To check the backup
   without writing the key to disk (it asks for the pass phrase):
   `openssl cms -decrypt -binary -inform DER -in release-key-backup.p7m -inkey backup-key.pem | tar -tzv`
   should list `release.keystore`, `lineage.bin` and `key-info.txt` (which holds
   the keystore password). Unpack it only when the key is needed, and never
   inside the repository. Without the key no future update can be installed over the app.

Each release then runs in three jobs: an unprivileged job builds an unsigned APK
(every Gradle dependency checked against `tools/android/verification-metadata.xml`,
the Gradle download against its checksum); the signing job (`production`
environment) signs it with `tools/sign-apk.sh`; the publish job re-checks the
signer and uploads the `latest` release. Automatic releases start after Tests passes on `main`; the existing manual
**Build Android APK → Run workflow** path can publish an owner-authorized release.

## Credits

Inter typeface: see `fonts/LICENSE-Inter.txt`. The repository does not declare a
licence for the app code itself.

In Stats, open an exercise and choose **Remove from Stats** to hide it from the
exercise list, muscle ranks and overall/shared rank. Logged workouts stay saved.
Use Undo, or **Stats → Analytics → Hidden exercises**, to restore it. This saves
with the account and is independent of shared theme presets.

Tab swipes reveal the adjacent page while dragging; the preview cannot receive
input and a cancelled swipe keeps the current tab. Chat retains its reply gesture.
Android workout and rest-ready notification symbols reuse the repository’s
ouroboros artwork as a white alpha glyph. Regenerate density variants with
`python tools/render-notification-icons.py` (Pillow required); launcher artwork is
separate.

Calendar opens at the top without jumping after a swipe. There is no **Jump to today** button. Page swipes settle smoothly while social panels stay stationary. Reduced-motion settings are respected.

The exercise catalogue contains 1,043 distinct versions, organised into 655
movement results. Choose equipment and a supported version under each movement;
compatible cuff, strap, handle, rope and bar attachments are available in the editor.
Choose **Equipment** or **Version** to update the setup immediately; per-side
sets, warm-ups, rest and notes are preserved. Past logs and records stay attached
to the version performed. Exercise descriptions and Details controls are removed.
Muscle/equipment filters and search aliases work offline.
See [movement/equipment picker and larger-library research](docs/MOVEMENT_EQUIPMENT.md).
See [movement versions, bodygraph and UI update](docs/EXERCISE_REDESIGN.md).
See [exercise library coverage and licensing](docs/EXERCISE_LIBRARY.md).

Ranked lifts, muscle ranks and overall rank show divisions **4 → 3 → 2 → 1**
from Iron through Diamond, with 100 LP per division. Master and higher have no
numbered divisions. Load conventions normalize per-side and per-dumbbell inputs; completed left/right pairs use the weaker side. Stretching,
cardio and unsupported timed/body-only movements retain history without a
load-based rank. See [rank divisions](docs/RANK_DIVISIONS.md) and [ranking policy and catalogue audit](docs/RANKING_REWORK.md).

Choose **Equipment → plate-loaded machine** in the exercise picker for 23
movement results covering 27 machine families, including presses, rows/pulldown, leg machines, calves, arms,
pullover and abdominal crunch. Each supports its own load-based rank/LP.
Nine independent-arm press/row/pulldown versions can be selected within these
families when supported by the actual machine. Machine leverage varies; use
consistent added-plate logging on the same machine.

Dead hangs and static holds default to **Seconds** for new sets. Change **Measure**
in the routine editor for custom holds or explicit Reps overrides. Working sets,
warm-ups, drafts and saved history keep their units; old rep logs stay as reps.
Timed sets have separate duration records and do not add strength LP or lifting
volume. See [timed-set compatibility](docs/TIMED_SETS.md).

LP tracks each exercise, side mode, attachment and grip separately. In Stats, use the rank calculator to compare setups at the same load and reps. For bilateral plate-loaded rows, enter the total on both sides. See [how LP is calculated](docs/RANK_CALIBRATION.md) and [the setup-by-setup audit](docs/RANK_SETUPS.csv).

Plan’s exercise library uses paired Muscle/Equipment filters, searchable movement cards and a reset action. New custom-exercise creation is removed; previously saved custom exercises and history remain usable.

### Meals

Tap a meal's score to compare food quality with your protein, carbohydrate and fat goals for that day. Use **+** beside the meal you want to log. In **Add food**, tap a recent food, favorite or recipe to review its portion, or use **+** to repeat the portion. Choose **Create food** to enter nutrition values manually. Tap **Carbs** to adjust carb cycling.

The app compares fiber, saturated fat, salt and added sugar with [FDA Daily Values](https://www.fda.gov/food/nutrition-facts-label/daily-value-nutrition-and-supplement-facts-labels) scaled to the meal's share of 2,000 kcal. The reference amounts are 28 g fiber, 20 g saturated fat, 2.3 g sodium (equivalent to 5.75 g salt) and 50 g added sugar. Fiber earns credit up to its reference. The other three earn full credit up to their references, then decrease linearly to zero at twice those amounts. This is the app's own estimate of nutrient balance. It cannot assess a whole diet or individual health needs.

With macro goals and complete macros, each nutrient known for every food contributes 12.5% and the macro match covers the rest. The macro match adds the smaller of the meal and target energy shares for each macro. The app rounds the final score once. Doubling a whole meal leaves its score unchanged. Blank amounts are unknown and total sugars never substitute for added sugars.

**Macros** means only the macro comparison is available. **Quality** means the app used fiber and at least two other nutrients without a macro comparison. Tap a dash to fill in missing values or set goals. Scores are calculated on the device. Diary CSV files now include optional label values and older exports still import.

Food and recipe snapshots stay available locally under the active account or guest profile. Goals offers JSON backup/restore and CSV diary export/import. Previous BLS entries keep their original values per 100 g, including liquids reported by weight.

**Gemini**, **Barcode**, **Meal scan** and **Scan label** require an online account and a Gemini connection. Tapping an unavailable tool shows a message and keeps you in the picker. **Create food** is manual. A photo stays on this device until you tap **Scan** or send it in chat. Check the portions, macros and score before logging. **Settings → Privacy & notifications → Share with Gemini** includes recent foods and portions with meal scans and Gemini chats by default. This preference is saved per account on this device. Barcode and label scans do not include recent foods.

A barcode scan reads visible package details. If the photo has no nutrition table, the app checks your previously saved food for that code or asks for a label photo. Past entries keep their original nutrient values.

For drinks, enter the amount consumed in ml. A 1 L carton gives ten portions of 100 ml. If you drank 250 ml, choose that amount to log 2.5 portions. The diary scales energy and nutrients to this volume. Water in Daily Goals is tracked separately.

BLS data attribution and conversion details are in [the bundled notice](vendor/BLS-NOTICE.txt). Open Food Facts product data is offered under the [ODbL](https://world.openfoodfacts.org/terms-of-use).

### Android distribution and Play Protect

Direct Android builds link to the official GitHub release page. Set `ANDROID_DISTRIBUTION=play` for a Play-managed build. That variant opens the Play listing and skips GitHub update checks. Signing and the package ID are shared across the two build configurations.

For a warning, record the wording, stage, phone and Android version, installation source, version code and APK SHA-256. A browser download warning occurs before Android opens the APK. The unknown-source permission screen names the installing application. An incompatible update can report a conflicting package or downgrade. A Play Protect classification identifies Play Protect and warns about the app itself. Leave protections enabled. For a suspected false positive on the verified binary, use **File a Play Protect appeal** in [Google's developer guidance](https://developers.google.com/android/play-protect/warning-dev-guidance).

## Logging exercise loads in the preview

- **Machine steps.** With the scroll wheel enabled, tap a stack weight and choose **Step**. Pick a preset or enter the difference between adjacent markings in **Custom step**. Tap **Apply** in Pick weight to save it for this exercise at this gym. Pending automatic warm-ups and enabled progression suggestions follow the new steps. An exact list of pins takes priority. Use **Enter manually** for an unusual load.
- **Dumbbells.** Enter the weight of one dumbbell. If you held two 12 kg dumbbells, enter 12 kg. If the exercise shows L and R, enter the reps or seconds each side performed and check both to complete one set. Use **Match** when the other side used the same weight and rep count. For a goblet squat or two-handed dumbbell pullover, enter the one shared dumbbell’s weight once.
- **Barbells, cables and machines.** Enter the bar plus all plates, or the number shown on the stack. For plate-loaded machines, enter the total plates used on the working side or sides. For a unilateral exercise, record each side separately.
- **Pull-ups, chin-ups and dips.** Enter reps and extra weight only. Bodyweight-only sets can leave added weight blank. On a machine-assisted version, enter the machine’s assistance. Volume uses the latest weigh-in on or before the workout date, plus added weight or minus assistance. Band-assisted versions let you record the band in a set note.
- **Planks and other holds.** Enter seconds and any added weight. For bodyweight holds, history can also show the weigh-in attached to that workout. Holds and cardio are tracked by duration, separately from kg × reps volume.
