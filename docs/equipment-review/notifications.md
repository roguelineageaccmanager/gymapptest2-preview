# Notification audit

| Feature | Present in Preview | Recommendation |
| --- | --- | --- |
| Scheduled workout | Workout schedule and Today surfaces. No reminder job found for upcoming sessions. | Offer opt-in reminders tied to dates and local time after validating the existing native scheduling path. |
| Rest timer | In-app session timer, configurable sound/vibration, Android WorkoutStatus bridge for ongoing workout/rest state. | Verify background and process-restart behavior in a signed test APK. Reuse its timer and alarm identifiers. |
| Meals | Foreground time checks and once-per-owner/day tracking in `js/ui/diet.js`. Can show a browser notification if permission is granted. | Label limitations for closed browsers. Avoid a second reminder when foreground delivery already happened. |
| Supplement checklist | Android evening checklist bridge also checks unfinished water. Upcoming time recalculated from local settings. | Keep a single evening summary. Verify completed tasks remove pending reminders and timezone change reschedules them. |
| Weigh-in | Optional prompt after a workout in `js/ui/session.js`. | Keep the existing opt-in context. Add scheduled weigh-ins only if testing shows a need. |
| Missed workout | No separate missed-workout notification found. | Low priority. Provide an in-app reschedule action before pushing anything. |
| Friend invitations | Gym Date push queue and Firebase delivery path in Supabase, with web foreground and service-worker routing. | Test accepted, canceled and modified dates and logout token cleanup. Use one notification per date and revision. |
| Quiet hours | No shared quiet-hours policy found. | Add an optional local-time policy before enabling more categories. Define rest timer and user-triggered exceptions explicitly. |

1. Inventory native channel/notification IDs, Firebase tags and per-account storage keys. The Preview checkout references Android service sources through `tools/build-apk.sh`, but those Java files are absent here. Native delivery, permissions and exact alarm behavior require the signed test app or native source checkout.
2. Reuse existing permission flows. Request permission after a user action, handle denial and revoked permission, and link to device settings where supported. Test Android 13+, installed iOS web app, Chromium, and an unsupported browser.
3. For scheduled reminders, use an account and occurrence key, cancel obsolete alarms, and deduplicate on retries. Test two tabs, device restart, sign-out/other account, reschedule and crash recovery.
4. Save the intended wall-clock policy separately from instants. Recompute pending times after timezone/DST changes and verify both repeated and skipped hours. Gym Dates are shared events and should keep their scheduled instant.
5. Pilot only planned workouts once rest, evening checklist and invitation delivery pass. Defer missed workouts and additional meal or weigh-in pushes until there is evidence of demand.

