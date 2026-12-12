import { html } from '../core/dom.js';
import { APP_VERSION } from '../version.js';
import { openSheet } from './sheet.js';
import { hasPlanUpdateTour, openWhatsNew, PLAN_UPDATE_VERSION } from './tutorial.js';

export const PLAN_UPDATE_NOTES = [
  'Build routines in My workouts and place them on a repeating, dated or rotating schedule.',
  'Use Training for warm-ups, progression increments, the weight picker and Deload week.',
  'Try progress photo collaborator tags, and log drinks by volume in Meals.',
];

const previousPlanNotes = [
  'Change or swap days directly in Plan.',
  'Set up an empty schedule in a few taps.',
];

const controlsNotes = [
  'Keep Customize controls reachable while tours wait.',
  'Show exercise-removal Undo at the top.',
];

const appearanceControlNotes = [
  'Choose a wallpaper and button finish separately.',
  'Pin workout controls below sets or float them over the workout.',
];

const saveNotes = [
  'Simplified workout card buttons.',
  'Restored Glass styling when saving a workout.',
];

const iphoneNotes = [
  'Fixed iPhone wallpaper and bottom navigation while scrolling.',
  'Made iPhone form fields readable without Safari zooming in.',
  'Added Next field and Done typing above the iPhone workout keyboard.',
  'Added workout logging help by exercise.',
];

const cameraNotes = [
  'Fixed a flash when switching between dialogs.',
  'Fixed Meals camera interruptions and added Take photo to Gemini.',
];

const appearanceNotes = [
  'Animated stars work with Clear interface backgrounds.',
  'Keep outlines works with any surface style.',
  'Fixed Start workout contrast in clear themes.',
];

const previousUpdateNotes = [
  'Matched the barcode, nutrition label, and Create food screens.',
  'Fixed Add friend contrast in clear themes.',
];

export function showPatchNotes(onTour = openWhatsNew) {
  return openSheet({ title: 'Patch notes', className: 'patch-notes-sheet', settleHistory: true, body: html`
    ${hasPlanUpdateTour() ? html`<section class="release-notes"><h3>v${PLAN_UPDATE_VERSION} ${APP_VERSION === PLAN_UPDATE_VERSION ? '' : 'preview'}</h3><ul>${PLAN_UPDATE_NOTES.map(note=>html`<li>${note}</li>`)}</ul></section>` : ''}
    <section class="release-notes"><h3>v5.5.2</h3><ul>${previousPlanNotes.map(note=>html`<li>${note}</li>`)}</ul></section>
    <details class="release-notes"><summary>v5.5.1</summary><ul>${controlsNotes.map(note=>html`<li>${note}</li>`)}</ul></details>
    <details class="release-notes"><summary>v5.5.0</summary><ul>${appearanceControlNotes.map(note=>html`<li>${note}</li>`)}</ul></details>
    <details class="release-notes"><summary>v5.4.13</summary><ul>${saveNotes.map(note=>html`<li>${note}</li>`)}</ul></details>
    <details class="release-notes"><summary>v5.4.12</summary><ul>${iphoneNotes.map(note=>html`<li>${note}</li>`)}</ul></details>
    <details class="release-notes"><summary>v5.4.11</summary><ul>${cameraNotes.map(note=>html`<li>${note}</li>`)}</ul></details>
    <details class="release-notes"><summary>v5.4.10</summary><ul>${appearanceNotes.map(note=>html`<li>${note}</li>`)}</ul></details>
    <details class="release-notes"><summary>v5.4.9</summary><ul>${previousUpdateNotes.map(note=>html`<li>${note}</li>`)}</ul></details>
    <details class="release-notes"><summary>v5.4.8</summary><ul>
      <li>Bigger Gemini chat and cleaner meal estimates.</li>
      <li>Simplified the Meals header and faded overflowing exercise titles.</li>
    </ul></details>
    <details class="release-notes"><summary>v5.4.7</summary><ul>
      <li>Sign in to log meals and weigh-ins.</li>
      <li>Made Gemini easier to find and favorites easier to search.</li>
    </ul></details>
    <details class="release-notes"><summary>v5.4.6</summary><ul>
      <li>Talk with Gemini using text, a photo, or both.</li>
      <li>Review portions before logging and save foods as favorites.</li>
    </ul></details>
    <details class="release-notes"><summary>v5.4.5</summary><ul>
      <li>Rebuilt the exercise library and simplified choosing versions.</li>
      <li>Search finds standard lifts, gym shorthand and common nicknames.</li>
      <li>Added wrist, cable and dumbbell variations with clearer names.</li>
    </ul></details>
    <details class="release-notes"><summary>v5.4.4</summary><ul>
      <li>Added machine and cardio exercises.</li>
      <li>Fixed loading stars and pure-black dialogs.</li>
      <li>Tighter calendars with rank badges on the top edge.</li>
      <li>Simplified the Add food menu.</li>
    </ul></details>
    <details class="release-notes"><summary>v5.4.3</summary><ul>
      <li>Cleaner workout calendars and meal controls.</li>
      <li>Stars without Glass and smoother star animation during workouts.</li>
      <li>Fixed startup colors and crowded friend cards.</li>
      <li>Rank calculator now shows endurance for high-rep sets.</li>
    </ul></details>
    <details class="release-notes"><summary>v5.4.2</summary><ul>
      <li>Pick a Glass theme to start with animated stars and outlines. Both can be turned off in Customize → Background.</li>
      <li>Paired sets show a round number between the smaller L and R labels. Check both sides to finish the round and start your rest timer. Use Match to copy the weight and reps only if both sides did the same work.</li>
      <li>Enter the weight of one dumbbell. A goblet squat or pullover with a shared dumbbell uses one entry.</li>
      <li>Pull-ups and dips use your saved weigh-in in the volume calculation. Log just added kg, or enter the assistance on an assisted machine. Planks are measured in seconds, with your weigh-in shown for context.</li>
      <li>Search Recline Curl for Incline Dumbbell Curl. Try a sample set and preview Glass in the update tour below.</li>
    </ul></details><details class="release-notes"><summary>v5.4.1</summary><ul>
      <li>Dumbbell exercises say kg, 1 dumbbell: enter the weight of one dumbbell.</li>
      <li>The News and Updates tabs no longer get a box around them with outlines on.</li>
    </ul></details><details class="release-notes"><summary>v5.4.0</summary><ul>
      <li>Plan by week: in Plan, choose By week and pick a workout or Rest for each day. Step ahead with the arrows to plan the coming weeks, and copy the week before in one tap.</li>
      <li>The week in Plan is lined up neatly, with the date inside each day in By week.</li>
      <li>Settings → About has an Install APK button in the browser version.</li>
    </ul></details><details class="release-notes"><summary>v5.3.1</summary><ul>
      <li>Rotation plans: in Plan, switch Weekly schedule to Rotation and list your workouts in order (for example Push, Pull, Rest). It repeats from your last logged workout, so training on a rest day or skipping one moves the rest of the week with you.</li>
    </ul></details><details class="release-notes"><summary>v5.3.0</summary><ul>
      <li>Friends has a new home: who is training right now, friend requests and your next gym date sit above the leaderboard, with your own place next to its title.</li>
      <li>Announcements moved to the megaphone at the top of Friends.</li>
      <li>Friends are sorted by strength rank, and a green dot shows who trained today.</li>
      <li>Invite a friend to a gym date straight from their profile.</li>
      <li>Stats tabs switch much faster, and exercise details open and scroll smoothly.</li>
      <li>A more compact layout: smaller headings, tighter cards and shorter rows.</li>
      <li>Start workout on Today asks once before the timer starts, so it is never started by accident.</li>
      <li>Change setup is redesigned: versions in one list with their equipment, attachment and arm mode as clear toggles.</li>
      <li>Done sets show a filled check, and Edit plan is a small pencil button in the workout header.</li>
      <li>Stars show on light themes too.</li>
      <li>The toast is a small glass card, and with stars on, glass surfaces let the stars through.</li>
      <li>Pull down at the top of Friends to refresh.</li>
      <li>Settings is sorted into groups: Account, Customization, Training, Privacy and notifications, Backup and About.</li>
      <li>Gym date comments have a limit so nobody can flood a date.</li>
      <li>Messages that arrive on their own wait their turn instead of piling up. The update tour replaces the "new version" message.</li>
      <li>The update tour is faster and smoother.</li>
      <li>The workout screen follows your theme: clear cards with outlines, falling stars, and a frosted header.</li>
      <li>The rest time sits next to each exercise name. On one-arm exercises the rest starts after both sides, not after the first.</li>
      <li>Toasts are frosted glass and stack neatly: an older one tucks behind the new one.</li>
      <li>New look for Add exercise (search icon, equipment tags), Add food (big tiles), confirm dialogs (red delete button) and friend profiles (Invite to gym date next to Remove).</li>
      <li>Starting a workout that still needs an attachment shows one clear message instead of two.</li>
      <li>Smaller "!" on the Plan tab, lighter bottom bar in clear mode, and the muscle chips in Weekly sets per muscle have no fill.</li>
    </ul></details><details class="release-notes"><summary>v5.2.0</summary><ul>
      <li>Animated stars: a slow star field behind the app, with thin outlines around every card. Turn them on in Settings → Customize → Background (with Glass surfaces and Clear interface backgrounds), or tap Try the stars in the update tour.</li>
      <li>Customize is one page with four tabs: Theme, Background, Colors and Calendar. Calendar and This week moved in there, and every group explains itself in one line.</li>
      <li>A short tour of what’s new shows once after this update. Replay it from Patch notes.</li>
      <li>Meals: the AI reads nutrition labels and barcodes, and the new camera screen has a frame, a round shutter and a flashlight.</li>
      <li>Plan: weekly sets per muscle, a deload week switch, drag workouts into a new order, and one switch for warm-up sets or weight increases on a whole workout.</li>
      <li>Plan explains its “!” marks: a note above your week and above each workout says what to pick, and the Attachment field pulses until you choose one.</li>
      <li>Friends: answer Later on a gym date when you’re coming after the others, and comment under a date.</li>
      <li>Today: an evening check-in reminds you of water and checklist items still open. Tap its time to change it or turn it off.</li>
    </ul></details><details class="release-notes"><summary>v5.1.2</summary><ul>
      <li>Warm-up sets line up with your working sets: same columns for the weight, reps and check. Everything in a warm-up row sits on one line, and “Skip warm-up” sits next to the exercise note.</li>
      <li>Change setup is on every exercise that has other setups: pick another version (like Smith or chest press JM Press), the attachment, the grip, or one or both arms. A swap replaces the exercise; sets you already ticked stay.</li>
      <li>A swap made in a routine now also replaces the exercise in a workout you had already opened.</li>
      <li>New exercises rest 3:00 by default.</li>
      <li>The exercise header is tidier: rest time next to the muscle, then setup and target on one line.</li>
      <li>Friends’ calendars show the rank they had on each workout day, like your own calendar (once they have this version).</li>
      <li>Your own profile shows your workout calendar too, like other people see it.</li>
      <li>Meals: a past day keeps the goal it had, so changing your goal (like for a bulk) does not change how earlier days compare.</li>
      <li>Messages stay on screen: long ones (like moving or removing an exercise with a long name) show two lines and lead with what changed, and older messages no longer slide off the edge.</li>
      <li>Long exercise names scroll without the big scrollbar.</li>
      <li>JM Press has two versions to pick: Smith machine and chest press machine.</li>
      <li>Friends shows a small dot for requests, like Plan, with a cleaner icon.</li>
      <li>“Lying Hamstring” in routines and workouts is now Lying Leg Curl, so it has a rank. The partner stretch that had that name is now called Lying Hamstring Stretch. This rename no longer stops your plan from syncing.</li>
      <li>Jumping between tabs slides past every tab in between, and the slide is smoother. While signed in, syncing no longer cuts the slide off.</li>
      <li>Calendar days are all the same size, also next to days with a rank and workout time.</li>
    </ul></details><details class="release-notes"><summary>v5.1.1</summary><ul>
      <li>Update in the app again: tap Update and Android asks to install. No trip to GitHub. (Once more from GitHub for this version, then it’s automatic.)</li>
      <li>Meals show on every profile, your own included. Someone’s meals appear once they log food in an up-to-date app.</li>
      <li>More cable fly versions: seated, decline bench, and one-arm low-to-high and high-to-low.</li>
      <li>Single-Arm Bayesian Cable Curl added. Search also finds Smith Incline Chest Press, Plate-Loaded Dip Machine, Chest Press JM Press, Recline Curl and Side-Lying Rotations.</li>
    </ul></details><details class="release-notes"><summary>v5.1.0</summary><ul>
      <li>Profiles are public: tap anyone on the leaderboard to see their stats, plan and meals, and add them as a friend. Turn off Public profile in Settings to keep yours to friends.</li>
      <li>Gym dates: plan a day and time with the new picker. Each date shows who’s going, who said maybe and who can’t.</li>
      <li>Notifications, on by default: new versions of the app, and when friends plan to train.</li>
      <li>Announcements have News and Updates tabs with unread dots, and each post shows who wrote it.</li>
      <li>Auto warm-ups match your equipment: plates per side, the bar on Smith and barbell, and cable stack steps.</li>
      <li>The calendar shows your rank on each training day. Today previews your workout, meals and water.</li>
      <li>Messages stack instead of covering each other, and the new app tour walks through every tab.</li>
      <li>AI reads nutrition labels and meal photos, and you check every value before logging. Changing days in Meals slides smoothly.</li>
      <li>Barcode scans read small and shiny barcodes better. Products missing from the database are saved under their barcode for next time, and wrong calorie values are corrected.</li>
    </ul></details><details class="release-notes"><summary>v5.0.3</summary><ul>
      <li>Added Plate-Loaded Wide Row, Stack Calf Raise, and Side-Lying Dumbbell External Rotation. The last defaults to 2 sets of 12–20 reps per arm.</li>
      <li>Search also recognizes Straight Plate-Loaded Leg Press, Low-Cable Shrug, and more exercise names from the new split.</li>
    </ul></details><details class="release-notes"><summary>v5.0.1</summary><ul>
      <li>Tap a compact Plan row to edit that exercise. Enter weights directly while logging a workout.</li>
      <li>Take a food photo directly in Diet Scan or choose one from your library. Food photos are processed on your device.</li>
      <li>Today’s workout fits in a shorter card. Friends shows the next workout with the day first.</li>
      <li>Rank glints are visible with clear interface backgrounds. Larger LP totals sit at the right, and editors and details animate as they open.</li>
    </ul></details><details class="release-notes"><summary>v5.0.0</summary><ul>
      <li>Set calorie and macro goals in Diet, keep a meal diary and scan a food photo on your device.</li>
      <li>Auto warm-up suggests a weight for your exercise and remembers your edits. Timed sets have a count-up stopwatch.</li>
      <li>Save exercise notes, change attachments during a workout and compare sets with the same setup.</li>
    </ul></details><details class="release-notes"><summary>v4.9.11</summary><ul>
      <li>Sync keeps protected routines and exercises while applying independent schedule edits.</li>
      <li>Weekly plan changes preserve earlier rest days and streaks. Today and Calendar refresh from your account when opened.</li>
      <li>Use Sync schedule in Plan to retry a cloud sync and see any errors.</li>
    </ul></details><details class="release-notes"><summary>v4.9.9</summary><ul>
      <li>Working and warm-up sets use smaller circles and checkmarks with the same tap area.</li>
      <li>Unranked muscles and knees are transparent. Ranked muscles keep their colors.</li>
      <li>Social transitions show Friends between Leaderboard and Announcements.</li>
      <li>Today shows the next fourteen days by default.</li>
    </ul></details><details class="release-notes"><summary>v4.9.0</summary><ul>
      <li>Customize the wallpaper, glass surfaces, navigation and calendar from Settings.</li>
      <li>The workout header floats above the set list. Working and warm-up sets have transparent fields and round completion controls.</li>
      <li>Scrollbars use a slim thumb and a clear track.</li>
      <li>Short swipes work across Stats and Friends, and friend requests can show up while you are on other tabs.</li>
    </ul></details><details class="release-notes"><summary>v4.8.9</summary><ul>
      <li>Stats has a glass silhouette behind the muscle colors.</li>
    </ul></details><details class="release-notes"><summary>v4.8.8</summary><ul>
      <li>Switching tabs inside Stats and Friends does less rendering work.</li>
    </ul></details><details class="release-notes"><summary>v4.8.7</summary><ul>
      <li>Stats and Friends tabs slide more slowly, and rank details open with a short animation.</li>
      <li>Swipe left from Announcements to return to Friends.</li>
      <li>Split days and Train anyway use a refreshed routine picker. The Quick workout option has been removed.</li>
    </ul></details><details class="release-notes"><summary>v4.8.6</summary><ul>
      <li>Exercise search prioritizes names and aliases, matches partial words, and handles simple typos.</li>
      <li>T-Bar Row has separate landmine and chest-supported setups. Grip choices save with supported rows and their workout logs.</li>
      <li>Plate-loaded pulldowns display as Lat Pulldown in a workout. Existing setups keep their history and LP.</li>
      <li>Page headers use a simpler layout. Buttons respond to taps, and workouts and dialogs close with a short animation.</li>
      <li>Set entry reuses unchanged exercise rows, and tab slides do less layout work.</li>
    </ul></details><details class="release-notes"><summary>v4.8.5</summary><ul>
      <li>The rank calculator opens in a dialog and stays visible during Stats refreshes.</li>
      <li>Friends, Announcements and Stats tabs keep their size as you switch. Pages scale from small phones to desktop browsers.</li>
      <li>Sheets and navigation float above the screen edge. Adjust the glass effect under Appearance.</li>
      <li>Exercise ranks follow the weekly split. Rank details show the scoring set and how each side was counted.</li>
      <li>The bodygraph groups obliques with abs. Exercise history remains available when your split changes.</li>
    </ul></details><details class="release-notes"><summary>v4.8.2</summary><ul>
      <li>Start quick workouts without a weekly plan, and save them as routines.</li>
      <li>Today shows the last saved workout and its sync status. Timed sets retain their last values, cancelled workouts discard their draft values, and history shows warm-ups separately.</li>
      <li>Cardio machines track seconds, including Stair Climber, Incline Treadmill Walk, and other conditioning machines.</li>
      <li>Recent exercises are easier to add. Cable exercises now offer compatible attachments, with None to clear a choice.</li>
      <li>The leaderboard animates when you open it or switch boards. Friend profiles make shared bodygraphs easier to find, and glutes and abductors share one region.</li>
      <li>Phone announcements wrap long text. Settings has a compact grid with six new themes.</li>
      <li>Signup gives clearer duplicate-email and resend feedback. Display names sync to the account dashboard.</li>
    </ul></details><details class="release-notes"><summary>v4.8.1</summary><ul>
      <li>Redesigned exercise library with muscle/equipment filters. New custom-exercise creation removed.</li>
      <li>LP keeps attachment best sets separate and uses reviewed lifting-data references for selected variants.</li>
      <li>Announcements replaces Chat. App admins can publish posts; members can read them.</li>
      <li>Simpler profile headings and rounded selection highlights using your saved colors.</li>
      <li>Choose a movement, then equipment and a supported one-arm or one-leg version.</li>
      <li>Cuffs, cable straps, lifting straps, handles, ropes and bars save with compatible exercise setups.</li>
      <li>Ten more single-leg machine versions, including leg-press calf raises.</li>
      <li>Warm-up sits beside Equipment when there is no side choice. X removal asks for confirmation and keeps Undo.</li>
      <li>Cleaner confirmation dialogs, update notices and status messages.</li>
      <li>Friends can share muscle ranks, body graphs and exercise rank calculations.</li>
      <li>Rounded leaderboard rows fade from the user banner on the left and rank colour on the right.</li>
      <li>Corrected shared-dumbbell and kettlebell load units, walking-lunge ranks and band exclusions.</li>
    </ul></details><details class="release-notes"><summary>v4.8.0</summary><ul>
      <li>Exercises are grouped by movement. Choose one arm/leg or both; changing the version updates its name immediately.</li>
      <li>Existing workout history stays with its original version. Separate working and warm-up sets are preserved.</li>
      <li>Exercise descriptions and Details buttons are removed.</li>
      <li>Plain leaderboard names, a smaller board selector, and a subtle fade just left of the rank icon. No gold podium highlighting, row outline or position circles.</li>
      <li>Rank emblems evolve through divisions 4 to 1.</li>
      <li>Rank calculator now lives inside Your rank.</li>
      <li>Explore a larger bodygraph with distinct traps, mid-back, lats, abs and obliques, six ab sections, segmented quads and labelled forearms. Front/Back controls stay visible.</li>
      <li>Graphite is the default palette. First-use screens and typography match the current app style.</li>
    </ul></details><details class="release-notes"><summary>v4.7.0</summary><ul>
      <li>Leaderboard rank icons appear on the right, with borders matching each member’s strength rank.</li>
      <li>Rank borders stay consistent when switching leaderboard categories.</li>
      <li>Workout exercises show their order as 1, 2, 3…; the separate Order button is removed.</li>
      <li>Drag a numbered handle to reorder, or use Alt + Up/Down with the keyboard.</li>
    </ul></details><details class="release-notes"><summary>v4.6.0</summary><ul>
      <li>Streaks count planned rest days after your streak starts.</li>
      <li>Tap the streak for your current/best streak and a gym/rest-day breakdown.</li>
      <li>Compact yearly activity calendar in Settings → Appearance → Calendar view.</li>
      <li>Calendar no longer has a Jump to today button.</li>
    </ul></details><details class="release-notes"><summary>v4.5.2</summary><ul>
      <li>Exercise search stays in place when you add a movement.</li>
      <li>Order controls move exercises without dragging; Add exercises jumps straight to search.</li>
      <li>Undo a reps/seconds change to restore your previous custom target.</li>
      <li>Routine recovery preserves rest choices and timed target units.</li>
    </ul></details><details class="release-notes"><summary>v4.5.1</summary><ul>
      <li>Themed pickers for rest timers, reps/seconds and equipment, with clear selected choices.</li>
      <li>Cleaner exercise controls with touch, keyboard and Back support.</li>
      <li>Custom rest times and targets stay intact when reopening or cancelling a picker.</li>
    </ul></details><details class="release-notes"><summary>v4.5.0</summary><ul>
      <li>1,024 exercises with aliases, equipment filters and offline instructions.</li>
      <li>27 plate-loaded machine options and corrected machine rank calculations.</li>
      <li>Divisions 4 to 1 and LP from Iron through Diamond.</li>
      <li>Log dead hangs and holds in seconds, with separate duration history.</li>
    </ul></details><details class="release-notes"><summary>v4.4.6</summary><ul>
      <li>Display name and @username together in Settings, with a pencil to edit either.</li>
      <li>Full-screen Account settings with email and password changes.</li>
      <li>Email confirmation stays in your inbox; saved passwords stay hidden.</li>
    </ul></details><details class="release-notes"><summary>v4.4.5</summary><ul>
      <li>Leaderboard opens first in Friends.</li>
      <li>Choose a display name for chat in Account settings.</li>
      <li>Chat notifications show the sender’s profile picture.</li>
      <li>Smoother page transitions and no automatic Calendar jump.</li>
    </ul></details><details class="release-notes"><summary>v4.4.4</summary><ul>
      <li>Remove exercises from Stats and restore them later.</li>
      <li>Ouroboros notification symbol using the existing GitHub artwork.</li>
      <li>Neighboring pages appear while swiping between tabs.</li>
    </ul></details><details class="release-notes"><summary>v4.4.3</summary><ul>
      <li>Chat swipes no longer drag the whole page or switch tabs.</li>
    </ul></details><details class="release-notes"><summary>v4.4.2</summary><ul>
      <li>Original bodygraph restored with corrected back proportions.</li>
      <li>Improved five-finger hands.</li>
      <li>Customizable body color and coordinated theme presets; fixed rank colors stay unchanged.</li>
      <li>Front traps and outer upper arms use their existing Back and Biceps ranks.</li>
      <li>Only exercises in the current weekly split count toward ranks; old logs stay saved.</li>
      <li>Smoother moving rank highlights, including the selected ladder tier.</li>
      <li>Chat reactions, owned-message editing and contained swipe replies.</li>
      <li>Food and drink controls removed for now.</li>
    </ul></details><details class="release-notes"><summary>v4.4.1</summary><ul>
      <li>Compact weekly schedule without the extra heading; warm-up controls above working sets.</li>
      <li>Repaired the full body silhouette and softened muscle outlines.</li>
      <li>Moving rank gradients and simpler Stats headers.</li>
      <li>Strength rank replaces Weight lifted and opens first on the leaderboard.</li>
      <li>Swipe left on a chat message to reply.</li>
      <li>Full-width Cancel workout button with clear spacing.</li>
    </ul></details><details class="release-notes"><summary>v4.4.0</summary><ul>
      <li>Chat hold animation, cleaner taps and keyboard-safe typing with long histories.</li>
      <li>Removed Gym Dates and refreshed first-use and account screens.</li>
      <li>Full emoji picker with search, categories and keyboard emoji support.</li>
      <li>Friends-only comments on progress pictures.</li>
      <li>Cleaner weekly plan and exercise controls.</li>
      <li>Equal leaderboard rows and profile-picture sizes.</li>
      <li>Cleaner bodygraph outlines with five fingers on each hand.</li>
    </ul></details>
    <details class="release-notes"><summary>v4.3.1</summary><ul>
      <li>Shinier fixed-color gradients on rank cards and badges.</li>
      <li>Simpler Analytics: body weight and exercise records, without Training analytics.</li>
      <li>Consecutive chat messages share an avatar and name, with a slimmer themed scrollbar.</li>
    </ul></details>
    <details class="release-notes"><summary>v4.3.0</summary><ul>
      <li>Stats opens on Your rank, with fixed Iron-to-Challenger tiers and brighter badges.</li>
      <li>Bodygraph has a compact rank-order guide; removed rank color customization.</li>
      <li>Compact chat rows, a smaller composer and contained scrolling that opens at the latest messages.</li>
      <li>Automatic score sharing, with sharing controls in Settings.</li>
      <li>Optional warm-up sets, separate from working sets and strength records.</li>
      <li>Discord-style reactions on friends-only progress pictures.</li>
      <li>Fixed square fills escaping the rounded sets controls.</li>
    </ul></details>
    <details class="release-notes"><summary>v4.2.1</summary><ul>
      <li>Saved routines are preserved when upgrading.</li>
      <li>Unexpected exercise removals stop syncing instead of replacing a fuller plan.</li>
      <li>Automatic private plan recovery copies before changes.</li>
      <li>Common exercise name variants share one history and leaderboard result.</li>
      <li>Corrected calf and rear-delt muscle ranks.</li>
    </ul></details>
    <details class="release-notes"><summary>v4.2.0</summary><ul>
      <li>Stats now matches Friends: shared underline tabs, compact rank rows and neutral cards.</li>
      <li>Smaller overall rank card and subtler rank colors; saved customization still applies.</li>
      <li>Nine original rank badges, from Spark to Zenith, with a new color picker.</li>
      <li>Optional web chat alerts, including installed iPhone and iPad apps on iOS 16.4 or later.</li>
      <li>Improved offline updates and tighter chat/device cleanup.</li>
      <li>Stats keeps your place during background updates and pending sign-in confirmation.</li>
    </ul></details>
    <details class="release-notes"><summary>v4.1.0</summary><ul>
      <li>Rebuilt Stats: ranked front/back bodygraph and expandable muscle cards.</li>
      <li>Nine exercise and muscle ranks, with progress to the next tier.</li>
      <li>Tap a muscle or lift for completed-set records and estimated 1RM history.</li>
      <li>Training analytics with volume, sets, strength and period filters.</li>
      <li>Rank calculator with searchable exercises; previews do not change history.</li>
      <li>Custom rank colors, metallic/flat finish and a new Crimson theme.</li>
      <li>Progress pictures stay in their own Stats tab.</li>
    </ul></details>
    <details class="release-notes"><summary>v4.0.1</summary><ul>
      <li>Friends show their next workout and day beside their name.</li>
      <li>New sound picker with a preview for each sound.</li>
      <li>Progress pictures in Stats, shared only with accepted friends.</li>
      <li>Shared routines moved to Plan; shared themes moved to Settings.</li>
      <li>Simpler workout lists without exercise/set counts.</li>
      <li>Optional Android chat notifications, including when the app is closed. Enable Chat messages in Settings.</li>
    </ul></details>
    <details class="release-notes"><summary>v4.0.0</summary><ul>
      <li>Chat opens first, with profile pictures and tappable profiles.</li>
      <li>Hold messages to reply, copy text or delete your own.</li>
      <li>Cleaner chat bubbles, date separators and smaller timestamps.</li>
      <li>Account settings opens in its own menu.</li>
      <li>Rest-ready notifications and next exercise/workout in the ongoing Android notification.</li>
      <li>Choose a rest sound and vibration in Plan → Rest alert.</li>
      <li>Popups use your saved button and text colors.</li>
    </ul></details>
    <details class="release-notes"><summary>v3.10.0</summary><ul>
      <li>Profile views with shared stats, pictures and image banners.</li>
      <li>Separate picture and banner editors.</li>
      <li>Rest-day pictures moved to Plan.</li>
      <li>Chat stays above the Android keyboard.</li>
    </ul></details>`, actions: [{ label: 'Tour of this update', value: 'tour', tone: 'secondary' }, { label: 'Done', value: true }],
  }).then((choice) => { if (choice === 'tour') void onTour(); return choice; });
}
