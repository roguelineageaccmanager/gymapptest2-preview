# Gym Tracker UI guide

Follow this recipe when building or changing a screen. Start from the shared components in `css/app.css` and the nearest existing screen. Use Plan → Schedule for date rows, Meals for cards and text actions, and the sign-in form for a primary action with secondary links.

| UI role | Use | Appearance |
| --- | --- | --- |
| Page canvas | Existing page layout | Inherits the selected wallpaper or `--page-bg` |
| Section | `.card` | One surface per group. Use spacing or a separator inside it |
| Main action | `.btn.btn-primary` | `--selected-bg` with `--selected-ink`. Keep one prominent action per task or sheet |
| Secondary action | `.btn.btn-soft`, `.btn.btn-secondary`, or `.icon-btn` | Uses the saved control colors and finish |
| Text action | `.link-btn` or `.btn.btn-ghost` | Clear background and a visible focus ring |
| Section switcher | `.app-section-tabs` with the app's tab behavior | Shared track. Only the active tab gets a fill |
| Tappable data row | `.row.row-btn` and `.row-main` | Flat inside the parent. Align values and chevrons to the end |
| Text, number and select fields | `.input` | Shared `--form-fill` and `--form-edge` from the saved input color. Keep the fill in Clear themes so editable fields stay recognizable |
| Workout set fields | Compact weight, reps and seconds controls in `.sets` | Clear background, optional Keep outlines edge and a visible focus ring |
| Dialog | `openSheet()` in `js/ui/sheet.js` | Shared surface, scrolling content, and fixed header and action areas |

Use the shared palette from `js/ui/theme.js` for the whole screen and its dialogs. Keep `--text` for primary labels and `--muted` for supporting text. Use semantic color sparingly for ranks, progress, and errors. Set button styles by explicit component class. Broad rules targeting native `button` elements can put button fills on tabs, links and list rows.

Use spacing and surface contrast to separate cards and rows. Remove decorative white or light divider lines and outlines wherever the content is still easy to scan. Keep the keyboard focus indicator. Preserve visible highlights for Today, selected tabs, checked and completed states, progress, and the main action in every theme, including Clear and light Glass. A highlight can be a theme-colored fill, a badge, or a checkmark.

Use Clear interface backgrounds for decorative surface fills and Keep outlines for optional edges on grouped controls. Use the user's Button glow for primary actions. Preserve the slide through intervening tabs when jumping across the bottom bar. Animate newly inserted rows briefly, using the existing motion preference, without reanimating a whole list.

## Copyable card pattern

```html
<section class="card" aria-labelledby="example-title">
  <header class="card-head">
    <h2 id="example-title">Section title</h2>
    <button type="button" class="link-btn">Edit goal</button>
  </header>
  <button type="button" class="row row-btn">
    <span class="row-main"><b>Item name</b><small>Supporting detail</small></span>
    <span class="row-end">Value</span>
  </button>
</section>
```

In app code, render dynamic content with the shared `html` template helper. Use a single shared page gutter, about 12–16 px of card padding and 8–12 px between controls. Align headers and row text to the same edge. Give long labels room to wrap and keep the tappable area about 44 px tall. Use the existing focus indicator and check keyboard restoration when closing dialogs.

## Before shipping

- Check the real screen at 320 px and around 390 px with Graphite, a colored theme, and a light or clear/glass theme.
- Check tabs, text links, and rows for unintended fills, outlines, and shadows. Open the dialog and check the same controls there.
- Check long titles, selected and disabled states, mobile keyboard focus, and that dialog content and actions remain reachable.
- Run `npx playwright test -c playwright.ui.config.js --workers=1` for the preview appearance smoke tests, followed by lint and unit tests. Run `npm run sw-hash` after changing files the app ships.
