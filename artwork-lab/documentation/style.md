# Lat Pulldown style and geometry

Use [the reference sheet](../review/sources.html) for the existing ink, physical equipment, attachment and hand photos. The model uses millimetres. Positive X points to the athlete's right, Y toward the stack and Z up. The top-level scene is [model.mjs](../renderer/model.mjs).

## Drawing conventions

| Element | Specification |
| --- | --- |
| Proportions | Head approximately 226 mm tall, 154 mm across. Shoulder joints 384–404 mm apart. A 41 mm shoulder descent articulates the girdle. The trunk stays slightly reclined. Hips and thighs remain seated. |
| Head and face | Rounded crown, tapered chin and a single ear curve. Omit eyes, hair, mouth and expression. |
| Arms and legs | Fixed upper arm 322 mm and forearm 267 mm. Deltoid radius around 70 mm. Upper arm narrows to a 37 mm elbow. Forearm peaks near 46 mm and tapers to a 25 mm wrist. Thigh and calf contours follow fixed knee and ankle landmarks. |
| Hands | Wrist-to-contact length 67 mm. Four separate curling digit paths and an opposed thumb on a continuous palm. The local tangent of the 33 mm shaft sets the knuckle line. A half-turn exchanges the dorsal and palmar sides. |
| Muscle definition | Black tapered strokes over white skin. Preserve large uninterrupted white areas. Indicate the scapulae, back centreline, obliques, upper arms and calf sparingly. No circular joint seams. |
| Clothing | Charcoal shorts, narrow waistband, simple white footwear and grey soles. No logo or pattern. |
| Frame and shroud | Light cool grey tubing around a mid-grey cover. Material values centre on 198–215 for tube faces and 141–161 for casing faces, with darker recesses. Keep the athlete brighter. |
| Line weight | At 480 px, about 2.1 px for the silhouette and 1.4 px for main separators. The interior ink varies in width and tapers at both ends. |
| Cable | Follow the measured sheave pitch. A 7.6 mm drawing diameter makes the approximately 5 mm reference cable survive reduction. Keep a single continuous lead entering the stop. |
| Bar | One shallow central trough, two long sections and progressively downturned ends. Use matte graphite, a bright central swivel and restrained locator rings. Hardware geometry is independent of grip. |
| Padding | Fitted 252 × 456 mm saddle, top at 443 mm. Use a medium grey cushion with a darker lower seam. Paired cylindrical rollers with recessed ends hold the thighs. |
| Plates | Only a narrow selector opening on this model. Future full-size Olympic discs should follow their verified diameter, hub and sleeve, with separate storage and moving horns. No plate-loaded exercise was built. |
| Cameras | Rear 35° off centre at 23° elevation is the working compromise. The 28° alternative exposes slightly more hand but aligns the cable with an upright. The 39° view separates the line further and obscures more of the far hand. Front and side are inspection views. Orthographic fits pool the vertices of all six endpoints. The 8.4 m perspective study tests depth compression. The thumbnail reuses the full camera. |
| Grip camera | Centre the full bar at 60° down from horizontal. Compare 45°, 75° and a 9° horizontal offset. Use the same early point in the pull for each variant at 6.2% travel. The upper-body camera hides the machine shell, lower body and remote cable segment. It retains the hands, arms, shoulders, head, bar, swivel, stop and lead. The straight cut below the shoulder blades is deliberate. Foot and attachment inspections use separate visibility filters. |
| Export | Rasterize against transparent alpha. Lossless WebP. Zoomable primary studies are antialiased from 3,072 to 1,536 px. Exploration views reduce from 1,920 to 960 px. The 480 and 288 px files come from separate 1,536 px passes. Thumbnails use a 960 px input. No background keying. |
| Small sizes | Increase outer line weight 32% on exercise thumbnails and 64% on grip exports. Drop the finest minor anatomy marks. Do not compress contact spacing. Keep labels and provide enlarged inspection. |

## Comparing approaches

The three actual [styles](http://127.0.0.1:4275/artwork-lab/review/) use a common physical scene so that only the rendering treatment changes. A is a reconstruction of the earlier flat aesthetic. B uses the new articulated 3D surfaces with cel shading and outlines. C adds surface-following illustrative strokes and selective tone steps. It is the proposed hybrid. These are controlled alternatives within one renderer. The original source package was unavailable.

| Criterion | A · Flat ink | B · Cel shading | C · Illustrated |
| --- | --- | --- | --- |
| App resemblance | Strong flat graphic | Smooth mannequin | Closest to the original ink plus sculpted machine |
| Anatomy | Strokes explain the back | Shading loses small muscles | Selective contours and landmarks |
| Machine accuracy | Silhouette correct, recesses flatter | Strong volume cues | Controlled casing values separate cables |
| Grip accuracy | Shared shaft and hand IK | Same contact, weaker finger contrast | Same contact, explicit finger and thumb creases |
| Reuse | Shared components | Shared components | Shared components plus regional ink |
| Camera flexibility | 3D projection | 3D projection | 3D projection with depth-tested marks |
| Paired poses | Shared bounds | Shared bounds | Shared bounds |
| Transparency | Native alpha | Native alpha | Native alpha |
| Phone scale | Good on white | Grey tones merge after tint | Strongest shoulder and elbow contrast |
| Export quality | Clean high contrast | Some hard shade breaks | Selective reduction weights |
| Maintenance | Simple palette and ink anchors | Fewest drawn details | Requires checking ink against surface changes |
| App cost | Static WebP | Static WebP | Static WebP, no runtime rig |

A separate hand-traced vector drawing per pose was excluded because fixed contact points and body proportions would require duplicate corrections for each camera. The procedural ink paths in C are drawn once on the same surfaces. The 480 px direct sample shows stepped edges. The 1,536 and 2,048 px passes both yield smooth reductions. The review retains both samples. The smaller input is the default for app-sized files.
