# English and German localization plan

Start with stable message keys and a small formatter around English and German message catalogs. Set the document language on boot and language change. Preserve English as the fallback. Reuse device locale for the first choice when desired, with an explicit optional preference such as German (Austria) or English. Keep the existing onboarding flow.

| Surface | Examples and migration |
| --- | --- |
| App shell and accessibility | `index.html`, sheet titles, aria-labels, tooltips, update banner and offline recovery. Move visible labels and accessible names together. Keep a small standalone dictionary for recovery, which runs without app imports. |
| Shared actions and units | Cancel, Back, Save, Confirm, Skip, Reps, Sets and kg. Reuse keys only when the grammar and intent match. Keep proper names and unit identifiers separate from their displayed labels. |
| Plurals and sentences | Workout counts, history summaries and Gym Dates. Use `Intl.PluralRules` for message variants and named placeholders. Translate the full sentence so word order can change. |
| Dates and clocks | `js/core/dates.js` hardcodes English weekdays and months. Use `Intl.DateTimeFormat` and relative time formatting for display. Keep YYYY-MM-DD persistence, Monday-based rotation indexes, and stopwatch strings stable. |
| Decimal input and output | Use `Intl.NumberFormat` consistently for weights, food and metrics. Accept verified German decimal commas in localized numeric input without confusing grouping or comma-separated custom plate lists. Keep storage and synchronization numeric. |
| Exercise names | Key translations by canonical exercise ID and add locale-specific search aliases. Keep logs, movement grouping, attachment IDs, import/export schema and deep links stable. Store display labels only where user-entered names already belong. |
| Notifications and native | Use the recipient’s locale for server push and Android channels. Translate permission explanations and accessibility labels alongside delivery copy. Preserve the stable channel identifiers. |

Begin with Settings and shared actions. Add Today and workouts after measuring wrapping at 320, 360, 390 and 430 px. Then add exercise display and search, social and messages. Test German compound words, zero/one/many messages, decimal precision, DST boundaries, multilingual history lookup, fallback keys and offline startup. Do not translate user-entered routine or exercise labels automatically.

