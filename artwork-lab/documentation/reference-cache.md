# Optional reference sheet cache

The GitHub checkout includes original drawings, the live review, app comparison images and [machine source index](../references/provenance.json). The third-party photographs, demonstration clips and manufacturer models remain outside version control. The local review needs none of those files to display the new art. The separate reference sheet hides unavailable images and keeps the source links.

Read [the user's source requirements](../handoff/01-visual-sources.txt). To repeat the investigation, use **Download references** on [Machine Types](https://roguelineageaccmanager.github.io/gymapptest2-preview/machine-types.html) and **Download all briefs** on [Icon Briefs](https://roguelineageaccmanager.github.io/gymapptest2-preview/icon-briefs.html). Cache the two JSON downloads in `artwork-lab/references/private/`. The existing repository also contains [machine records](../../machine-types.html) under script ID `references` and [the briefs implementation](../../docs/exercise-art/briefs.js).

For the [reference sheet](../review/sources.html), use these paths relative to that private directory. Keep source rights and attribution with your local copies. Check each link for availability before relying on it.

| Private filename | Evidence |
| --- | --- |
| `machine/ref.jpg` | [MNLC primary photograph](https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dw59a92b75/product/MNLC/selection_700_lat_machine_related_2.jpg) |
| `machine/packshot.jpg` | [Second manufacturer photograph](https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dw2dd28d23/product/MNLC/packshot_1_1_white.jpg) |
| `hands/starting.jpg`, `hands/bottom.jpg`, `hands/underhand.gif`, `hands/wide-start.jpg`, `hands/grips.jpg` | The [anatomical evidence table](../documentation/anatomy.md) links each filename to its source. |
| `machine/inspection.png` | Optional local inspection of the [manufacturer planning file](https://www.technogym.com/marketing-support/download/57F73A65-57DC-4C66-B20B-3F6F592D2263). The [measurement notes](../documentation/machine.md) record the relevant coordinates. |

The optional [library audit](../references/check.mjs) expects the 96-record `GymTracker-Machine-Types.json` and downloaded direct images under `library/<sanitized-code>.photo`. It checks for a locally retrieved source page under `library/<sanitized-code>.url`. Replace characters outside ASCII letters, digits and hyphens with underscores. The script rewrites the provenance index and a private contact sheet. Run it only after populating the cache. The exercise inventory export is `GymTracker-Icon-Briefs.json`.
