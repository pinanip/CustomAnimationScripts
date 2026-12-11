# CustomAnimationScripts

Custom scripts and extensions for Adobe After Effects, built to speed up hand-drawn (frame-by-frame) animation workflows.

## Contents

| File | Type | What it does |
| --- | --- | --- |
| [`LineArtFill.jsx`](LineArtFill.jsx) | Dockable ScriptUI panel | Builds an editable flat-color fill underneath a line-art layer |

---

## LineArtFill.jsx

### What it does

Coloring hand-drawn line art drawing by drawing is slow. `LineArtFill.jsx` automates the setup. You select a line-art layer (for example a PNG sequence) in your main comp and click **Build fill**. The script generates a fill precomp that sits directly beneath the line art and follows it.

The fill is made from After Effects' own **Paint Bucket** effect, so nothing is baked. Every color, fill point and seal stays editable after the build.

It supports:

- **A body fill**: one flat color flooded inside the character's outline.
- **Separately colored regions** (for example `Shirt` and `Shorts`), each with its own color control.
- **A hollow "racket hole"**: an area cut out of the body so whatever is behind the character shows through.
- **Gap closing**: the Minimax effect plus hand-drawn "seal" masks close gaps in the line art so the paint bucket doesn't leak.
- **A color check mode** that temporarily paints each region in a contrasting debug color, so you can spot leaks and misplaced points.

### Requirements

- Adobe After Effects (ScriptUI panel support)
- A footage layer (image sequence, video, etc.) containing the line art, placed in a comp

### Installation

1. Copy `LineArtFill.jsx` into After Effects' `Scripts/ScriptUI Panels` folder:
   - Windows: `C:\Program Files\Adobe\Adobe After Effects <version>\Support Files\Scripts\ScriptUI Panels`
   - macOS: `/Applications/Adobe After Effects <version>/Scripts/ScriptUI Panels`
2. Restart After Effects and open the panel from the **Window** menu (`LineArtFill.jsx`).

Alternatively, run it once as a floating window with **File > Scripts > Run Script File...** (no install needed).

### Quick start

1. In your main comp, select the line-art layer (only that layer).
2. In the **Build** section of the panel, choose the fill color, region names and options, then click **Build fill**.
3. A new comp named `Fill L<n> - EDIT HERE` is created, and a layer for it is inserted directly beneath your line art in the main comp, trimmed to the line art's in and out points. Open the edit comp.
4. Place the fill points for the regions (and the racket hole, if used) on each drawing.
5. Draw seal masks on the **Body Fill (auto)** layer wherever the line art has gaps, then click **Sync seals to region layers**.
6. Use **Check colors** to verify the result and **Prev / Next drawing** to step through the drawings.
7. Change the final colors at any time with the color controls on the **FILL CONTROLS** layer.

### Panel reference

**1. Build** (select the line-art layer in the main comp first)

| Option | Default | Meaning |
| --- | --- | --- |
| Fill color # | `FFA0E6` | Starting color for the body and all regions, as a 6-digit hex value |
| Regions | `Shirt, Shorts` | Comma-separated names; each one gets its own fill layer and color control |
| Racket hole (hollow) | on | Cuts a hollow area out of the body fill |
| Clip regions to body outline | off | Uses the body fill as an alpha matte for the region fills |
| Body gap | 8 | Amount (px) the line art is expanded to close small gaps before the body fill |
| Tolerance | 15 | Paint Bucket tolerance for the body and region fills |
| Racket gap | 6 | Gap-closing amount (px) for the racket hole |
| Region gap | 6 | Gap-closing amount (px) for region fills |
| Region grow | 9 | Amount (px) a region fill is grown back out after gap closing, so it tucks under the line art |

**2. Review**

- **Prev drawing / Next drawing**: jump the time indicator to the previous or next drawing (the next change of the source frame shown by the selected layer, or by the body fill layer if nothing is selected).
- **Check colors ON / OFF**: toggles the debug colors on the regions. Must be used inside a `Fill ... EDIT HERE` comp.

**3. Points**

Each region and the racket hole is filled from a Paint Bucket "Fill Point" that you move per drawing. The point holds its value until the next keyframe, and an area is hidden entirely while its point is off-screen (the default).

- **Selected area/racket OFF from here**: sets a keyframe at the current time that moves the selected layer's fill point off-screen, turning that area off from this drawing onward.
- **Add extra area to selected region**: duplicates the selected region layer (named `... (extra)`) with cleared keyframes, so a region can have more than one separate area, such as two disconnected patches of the same color.

The body fill needs no per-drawing points. It uses a fixed fill point at (10, 10) near the top-left corner, so keep that spot on the background.

**4. Seals**

Seals are Pen-tool masks drawn on the **Body Fill (auto)** layer that close gaps in the line art.

- **Limit selected seal to this drawing**: keys the selected seal mask so it only exists for the current drawing, using hold keyframes. Use this so a seal drawn for one drawing doesn't affect the others.
- **Sync seals to region layers**: turns all body masks into seals (renaming `Mask n` to `Seal n`) and creates expression-linked copies of them on every region layer, so the regions use the same seals.

### What gets built

Inside the `Fill L<n> - EDIT HERE` comp, from top to bottom:

| Layer | Purpose |
| --- | --- |
| `FILL CONTROLS` | Guide null holding the color controls: `Body color`, one `<Region> color` per region, and the `Check colors` checkbox |
| `REFERENCE line art` | Locked guide copy of the line art for reference; not rendered |
| `Cutout template (duplicate me)` | Disabled shape layer using Silhouette Alpha; duplicate, enable and reshape it to knock a hole out of the fills beneath it |
| `<Region> Fill` (one per region) | Paint Bucket fill for that region, with its own seal masks |
| `Racket Hole Matte` (optional) | Hidden layer used as an inverted alpha matte on the body to make it hollow |
| `Body Fill (auto)` | Seal stroke, gap closing, Paint Bucket fill, shrink back and edge choke for the main body color |

Every copy of the line art in the edit comp is driven by expressions that follow the original layer's anchor point, position, scale, rotation and time remapping. If you move, scale, rotate or retime the line art in the main comp, the fill follows.

### Notes and limitations

- Keep the fill layer **directly beneath** the line-art layer in the main comp. The expressions find the line art as the layer just above the fill precomp.
- Don't rename the main comp or the `EDIT HERE` comp, because the expressions refer to them by name.
- Build requires exactly one selected footage layer in the active comp. Each build creates a new, uniquely named edit comp.
- The whole build is one undo step.
- Fill colors must be entered as 6-digit hex values (for example `FFA0E6`).

## License

See [LICENSE](LICENSE).