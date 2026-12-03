# First-person Tidy Tapes room — working notes

Style target: **ligne claire** (European comic): one even dark-brown outline around
everything, flat cel colour inside, warm golden palette, hand-drawn textures.
Reference images: `/downloads/image-6dc68573.jpg`, `/downloads/image-4d9c4d35.jpg`.

## Commands (run in the workspace box)

    # re-import after changing textures / adding files
    timeout 60 ~/godot/Godot_v4.7.2-stable_linux.x86_64 --headless --import --path /tmp/Tidy-Game/godot

    # render the review shots (xvfb + software GL, ~15 s)
    export LIBGL_ALWAYS_SOFTWARE=1 GALLIUM_DRIVER=llvmpipe
    timeout 100 xvfb-run -a -s "-screen 0 1600x900x24" \
      ~/godot/Godot_v4.7.2-stable_linux.x86_64 --path /tmp/Tidy-Game/godot \
      --rendering-driver opengl3 --resolution 1600x900 -s res://fp/photo.gd

    # side-by-side against the reference
    cd /tmp/Tidy-Game/godot/fp && python3 tools/compare.py shots/01_room.png
    cp shots/*.png /downloads/fp/        # then tools read /downloads/fp/...

Shots land in `fp/shots/`: 01_room, 02_pile, 03_bench, 04_shelf, 05_macro.

## Files

- `style.gd` — palette, `toon()`, `outline()`, `outline_node()`
- `sh/toon.gdshader` — two-band cel `light()`, instance colour, alpha scissor
- `sh/outline.gdshader` — inverted hull, screen-constant width (`dist` scaled)
- `meshlib.gd` — `box`, `rounded_box`, `rounded_box_split`, `quad` (floor, +Y),
  `plane` (wall, +Z), `cylinder`, `cone`
- `cassette.gd` — 4 surfaces: body, opaque top, printed label decal, ink hull
- `room.gd` — the room, furniture, props, and `shots()`
- `tools/gen_tex.py`, `tools/compare.py`, `tex/*.png` (procedurally drawn)

## Gotchas found the hard way

- This build: **clockwise winding is front-facing**; `MeshLib._quad` fixes it up.
- Shader colours must be `srgb_to_linear()` or everything glows orange.
- `next_pass` outlines render nothing; a separate `MeshInstance3D` with
  `Style.outline_node()` works. MultiMesh ignores instance *shader params*
  (instance COLOR works).
- Cassette top must be an **opaque** surface plus the decal surface, otherwise
  the transparent decal leaves a black hole in the top face.
- `Environment.exposure_multiplier` does not exist (`tonemap_exposure`).
- `MeshLib.quad()` is the floor quad; walls/posters need `MeshLib.plane()`.

## State at 06:29

Frame is now filled: back-left tape shelf + boombox, left counter with drawers and
tapes, wall shelves, posters, stool, floor boxes, loose tape stacks on the floor,
sorting table with a dense pile, back-wall shelf right of the window, plants.
Lighting: warm sun through the window (2.0), warm ambient 0.58, cool sky fill 0.18,
floor bounce 0.20, LINEAR tonemap, saturation 1.06 / contrast 1.12.

## Still to fix (honest gap list vs the reference)

1. Composition: reference fills every edge with furniture; ours still has bare
   wall/floor areas. Needs taller shelf towers, a bench in frame, plants, boxes.
2. Ink weight on large furniture is still thinner than the reference.
3. Cassette shells are more saturated than the reference; labels could be bigger.
4. Ceiling reads hot orange; left wall still slightly grey in shadow.
5. Reference UI (progress bar 241/800, toolbar) is not built yet.

## 06:36 - outline solved with a screen-space ink pass
`sh/ink_post.gdshader` (canvas_item, `hint_screen_texture`) is added in
`room.gd _overlay()` as a full-screen ColorRect on CanvasLayer layer 1, below
the vignette/grain overlay. It Sobel-detects luminance edges and mixes toward
`ink`. One even line on every object, near or far, no hull gaps.

Tuning that works (do not drift far):
- thickness 1.8, low 0.04, high 0.14, strength 0.9
- `c = pow(c, 1/(2.2*gamma_fix))` after the screen sample - WITHOUT this the
  whole frame comes back too dark and over-saturated (double gamma).
- `Style.HULL_SCALE = 0.5` scales every inverted-hull width down so the hull is
  a backstop, not a second line. At 0.22 the silhouettes got too thin; at 1.0
  the hulls double up and give dotted edges on the cassette piles.

Known small defect: dotting along the top edges of tall cassette stacks
(hull + post-ink overlapping). Next: drop cassette hull width specifically,
or fade the ink where the luminance gradient is high-frequency.

## Next up
1. Game UI: 241/800 progress bar + bottom toolbar, ligne-claire styled.
2. Mute shell saturation slightly (cassette shells still a touch hot).
3. Ceiling still a little warm at the far corner.

## 06:38 - warm contrast restored + game HUD
- ink_post.gdshader now also does `saturation 1.16`, `contrast 1.20` after the
  gamma fix. Without them the post pass washed the palette out (parent flagged
  it). Do not remove: this is what keeps the golden wall / deep wood.
- `room.gd _hud()`: progress pill "241 / 800" top centre (cream panel, 4px ink
  border, orange fill) and a bottom toolbar of 5 coloured slots + key hints.
  HUD coords are in the ~1356x847 canvas space; toolbar at y=690 fits.
- Remaining: toolbar slots have no icons; toolbar eats floor foreground; dotting
  along the tops of cassette stacks.

## 07:01 - thin line, no tape ink, vivid palette (concept-match pass)
Target look changed: the three AI concept frames in /downloads
(tidy_tapes_fpv_room/hands/cabinet-*.png) are the reference now.

Ink system (final shape):
- `sh/ink_post.gdshader` is the only visible outline. Screen-space luminance
  Sobel + local-variance "busy" fade: where lots of small parts sit together
  (distant tape piles) ink goes to zero, so piles stop being a black mess.
  thickness 1.0, low 0.025, high 0.09, strength 0.82, busy_fade 1.0,
  busy_radius 3.5, variance 0.0015..0.0075.
  Then gamma fix + saturation 1.28 + contrast 1.12 (removing these washes the
  frame out - the parent flagged it once already).
- `Style.HULL_SCALE = 0.12`: inverted hulls are a whisper for silhouettes.
- Cassettes: `Style.outline(0.0)` - NO hull at all. Separation comes from
  `tex/cassette_side.png`, a multiplier texture with a dark seam at the bottom
  of each shell. Do not put ink back on tapes; that is what shimmered.

Anti-aliasing / smoothness:
- project.godot: `rendering/anti_aliasing/quality/msaa_3d=2` (4x MSAA).
- ALL fp/tex/*.png imports switched to `mipmaps/generate=true` (they were off -
  that was the distant grain).
- paper grain overlay (`overlay.png`, multiply) is at modulate alpha 0.28.

Cassette face texture (`tools/gen_tex.py`):
- label paper #f9efd6 with a transparent margin so the shell colour shows as a
  rim (this is what made piles read colourful instead of pale cream).
- hub window smaller, hub circles bigger/lighter so reels read.

Palette: SHELL is now 12 vivid colours; floor #a2653a, furniture #7d4626,
wall #fdf4e4, sky.png is a generated sunset with rooftop silhouettes.

HUD (`fp/hud.gd`, called from `room.gd _hud()`): cream rounded buttons with ink
borders - home/search top left, +/left/right top right, dark progress track with
orange fill "241/800", tool tray bottom right. Positions are computed from
`get_viewport().get_visible_rect().size`; do not hardcode right-side x.

## Next up (style only - mechanics deferred by the user)
1. Colour variety on the shelves: the concept has rows of coloured book spines,
   ours are dark tape rows. Add coloured spine blocks.
2. More plants / a pegboard tool wall (concept has one).
3. Window still slightly blown out; sky could be warmer.
4. Cassette picking is deferred to the end of the project by the user.

## Next up (from the density/palette round)
- Shelf tapes read as a pale cream band because the label paper covers most of the cassette face.
  Fix in tools/gen_tex.py: shrink the label paper to ~0.55 of the face so the shell colour shows as a wide rim.
  Then re-import (mipmaps stay on) and re-render.
- Add flat tape stacks that are actually visible from the hero camera angle.
- Right wall (right of the window) still empty: add a narrow shelf + posters.
- Drawer unit on the left still interpenetrates the left shelf carcass.

## 07:52 state
- Books now 0.22-0.345 m tall and placed at BOTH ends of every shelf level, tapes in the middle.
- Flat tape stacks per level raised to 9-16 so the shelf gap is not empty.
- Back shelf shortened to z1 = -1.0: it used to interpenetrate the left counter by 0.35 m.
- Added a second wall shelf high above the counter, two hanging plants, and a desk lamp
  on the side table (OmniLight3D, warm).
- Still open: shelf tape rows read as a band (tapes are 6 cm in a 37 cm gap);
  right of the window still bare; ink on big furniture slightly thin.

## 08:12 art-direction pivot (from the user's critique)
Applied and in the tree:
- ink_post: thickness 0.9, edge thresholds low 0.055 / high 0.155 (wood grain no longer
  inks), saturation 1.10, contrast 1.14, ink colour warm brown #1B120E.
- toon.gdshader: sampler filter_linear_mipmap_anisotropic.
- Environment: ACES tonemap, exposure 0.92, ambient #6a5560 @ 0.52, shadow_blur 2.6,
  sun 1.62. (Glow was tried and removed: it made llvmpipe far slower.)
- Cassette hero scale +25% (W 0.1255 / H 0.01575 / D 0.0798).
- BOOKS palette replaced with a warm retro set (no raw RGB primaries).
- _ao_quad() contact-shadow cards exist and are placed under table/stool/boxes/shelves;
  SSAO is unavailable on Compatibility so these plus the shadow map do the grounding.
- Hero camera: pos (-0.55,1.34,0.85) look (-1.9,0.95,-1.8) fov 52.

KNOWN PROBLEM: with the extra props + AO cards the scene no longer finishes a frame
inside a ~95 s llvmpipe run, so the corrected-exposure frame is NOT verified yet.
Next run: render, check exposure, then compare.

## 08:35 verified pivot frame
- Render recipe that works: edit fp/photo.gd to slice scene.shots() to the hero shot and
  set root.size to 1280x720 -> 24 s. Six shots at 1600x900 exceed 95 s and produce nothing.
- Exposure chain that finally read right: ACES, tonemap_exposure 0.86, sun 1.02,
  ambient #6a5560 @ 0.58, window sky emission 0.16.
- SHELL palette warmed/knocked back (rich, not neon): c8433a d9741f dfae2b 6ba33f 2f939a
  3d6cb0 7d55a8 d2687c c9bd97 4a3227 c25a33 93a03c.
- Remaining honest gaps: screen-space ink still inks some texture detail; the sun patch is
  a hard rectangle; the back wall right of the window is bare; organic props (plants,
  boombox, hands) are still primitive-built.

## 08:41 lighting/ink tune (verified frame)
- sun 0.88, ambient 0.64, ACES exposure 0.86, shadow_blur 2.6 -> the sun pool on the
  floor is no longer clipped white.
- ink thresholds low 0.062 / high 0.165 (sweet spot: furniture keeps its line, wood grain
  stops inking).
- IMPORTANT: the transparent AO cards are the reason renders hang. When the camera looks
  down they fill the frame, overdraw kills llvmpipe and the run times out before saving.
  Keep the hero camera high, or bake the contact shadows into the floor texture instead.
- Working render recipe: fp/photo.gd sliced to the hero shot, 1280x720 -> 23 s.

## round: depth ink + window sky (after the 8:53 critique)
- Depth ink works on Compatibility: QuadMesh child of the camera, shader `sh/ink_depth.gdshader`,
  `hint_depth_texture`, `extra_cull_margin = 16384`, `render_priority = 127`, quad scaled for FOV 52 / 16:9 at 0.5 m.
  Use raw depth + `fwidth(SCREEN_UV)`; `INV_PROJECTION_MATRIX` and `SCREEN_PIXEL_SIZE` are not available in a spatial shader.
  Do not add extra gamma: the pass draws ink over the graded image, it does not copy the screen.
- CanvasLayer Sobel pass (`sh/ink_post.gdshader`) is kept only as the colour grade, `strength = 0.0`.
- The window looked white for a long time. Cause: the sky plane used the toon ShaderMaterial, which washed the
  texture to white no matter the emission/lighting/glow values. Fix: unshaded `StandardMaterial3D`
  (`SHADING_MODE_UNSHADED`, `albedo_texture = sky.png`, `albedo_color = Color(0.86, 0.82, 0.78)`).
  `m_glow` must be typed `Material`, not `ShaderMaterial`, or the assignment throws and the render hangs.
- The window spill `SpotLight3D` sat 0.3 m from the wall and blew the frame and sill to white; moved to `z + 1.6`, energy 0.42.
- Glow calmed: intensity 0.10, bloom 0.0, hdr_threshold 1.8 (was 0.30 / 0.06 / 1.05) so bright areas keep their colour.
- Tape shell palette is `Style.SHELL` in `style.gd` (muted 24% toward luminance, 6% darker). The BOOKS palette is in `room.gd`.
- Ambient is `#6a5560` at 0.70; wall `#e3c49b`; sun 0.70 with `light_angular_distance = 2.2`, `shadow_blur = 2.0`; ACES exposure 0.80.
- Sun patch edge was stair-stepped from the shadow map texel size; `directional_shadow_max_distance = 9.0` with
  `shadow_blur = 3.0` gives clean straight edges at room scale (20 m was too coarse for a 6 m room).
- Shelf back panels `#7a4a30` (6b4029 read as a black hole under the table shelf). Ambient `#7d6450` at 0.76.
- `Style.SHELL` got a second mute pass (16% toward luminance, 3% darker) after the first one.

## update 27 (user's 5-point round)
- Wall is now `sh/wall.gdshader`: world-space warm spill around the window plus a warm falloff above y 1.85.
  `INV_VIEW_MATRIX * vec4(VERTEX,1)` gives the world position in fragment. next_pass outline is set by hand.
- Window frame + all skirting use `m_frame` = `Style.toon(WHITE, "wood_shelf.png", 0.6)` so they match the shelves.
- Camera: player at (0.35, 0, 1.95), yaw 183, `cam.position.y = 1.78`, pitch -0.17, FOV 72 (player.gd).
- `_pile(center, span_x, span_z, cols, rows, hmin, hmax)`; the sorting table uses 6x4 of 6-10, the counter 2x7 of 4-8.
- Single tapes on the table front are one MultiMesh at z = c.z + 0.52, y = 0.82 + H*0.5.
- Depth ink tightened: depth_low 0.005, depth_high 0.045, thickness 1.18. `get_viewport().screen_space_aa = SCREEN_SPACE_AA_FXAA` in `_ready`.
- The "solid black block" was the plant at (-3.2, 0, 2.1): at 1 m from the camera its dark leaves plus ink hulls read as a black slab. Removed.
- Terracotta pot: `m_terra = Style.toon("#b5583b", "", 1.0)`; with the brick texture it rendered as pure red.
- HUD tray swatches carry cassette / tape / pencil glyphs (`glyph()` kinds), drawn with panels + polygons.

## u28 (this round)
- Pot colour must be verified on the pot, not by eye: render once with `m_terra` albedo `#ff00ff`, use those magenta pixels as a mask, then measure the same pixels in the real render. An earlier "verified" reading was actually the orange sky.
- Unshaded albedo -> final pixel is NOT 1:1 (ACES + adjustment saturation). Measured: albedo (121,56,60)->(185,80,95); (186,64,26)->(233,102,15). Linear fit gave albedo `#743b2d` -> rendered (180,89,60) against target #B5583B (181,88,59).
- The "solid black block" bottom-left was a green cardboard box standing in an unlit corner: it rendered (25,25,4). Found it with a camera ray cast against every MeshInstance world AABB (`fp/where2.gd`), not by guessing coordinates. Fixed by removing that box and adding a shadowless warm bounce OmniLight (0.55, range 4.2) at (-2.75, 1.15, 1.15); the same pixels now read (170,96,30).
- toon.gdshader: added `ambient_floor` (0.13) added to EMISSION so surfaces facing away from the sun are never pure black.
- ink_depth.gdshader: ink alpha is gated by the underlying luminance (`lum_gate_lo/hi`), so the ink pass cannot fill a dark region into a solid block.
- Style.SHELL: the near-black `#473229` entry was replaced with `#8f6a4c` so no tape stack reads as a black slab.

## u30 (look-dev closing round)
- Sky: m_sky is a separate unshaded StandardMaterial3D (albedo_color white -> 0.80,0.72,0.58) so the drawn gradient survives the ACES tonemap; with albedo 1.0 the panes blow out to white. Measured after fix: pane top (253,240,186) vs #FFE8B3, pane bottom (239,179,94) vs #F7B267.
- Cassette face: the dark ring around the whole face plus a big cream label made stacks read dark with a barcode look. Keep only a small centre label + spool window; the shell colour shows around it.
- Cassette side: 128px, thin dark-brown separator at the bottom of each tape (8px) is what makes a stack readable.
- Shell palette: pastels -> retro mid-tones, then one more lift (first pass rendered too dark through the toon grade).
- Ink: #2C1B15 as srgb_to_linear (0.0252,0.011,0.0075), strength 0.74, smoothstep 0.020/0.100, thickness 1.30, FXAA on via project setting rendering/anti_aliasing/quality/screen_space_aa=1.
- Camera 01_room is now a more frontal eye-level shot: pos (0.35,1.46,1.80) look (-0.35,1.16,-3.0) fov 58. Boombox and clock are still out of frame.

## u31 (last look-dev round)
- Sky: +10% blend toward #FFD79A over the u30 texture (no albedo change). Measured pane top (255,230,176) vs target #FFE8B3.
- Camera 01_room: pos (-0.10,1.56,0.60) look (-0.95,1.05,-2.9) fov 55. Table + stacks fill the bottom third, ceiling out of frame, window kept.
- Shelf rows: pale shells read as white bands at distance. Added Style.SHELL_RICH (8 saturated colours) and swapped every Style.SHELL[...] in room.gd to it (remember to swap the .size() refs too, or you get out-of-bounds). Face decal label is now a narrow strip.
- Still open: shelf interior gaps read near-black; some labels still visible; shelves less dense than the concept.

## Assets phase — capability facts (tested, not assumed)
- No Blender binary; `pip index versions bpy` finds nothing for this Python 3.10 (current bpy wheels are cp313). bpy is NOT installable here.
- trimesh 5.2.2 (pip) authors .glb. Godot 4.7.2 imports it headless (`--headless --import`), toon.gdshader applies per material, and MultiMesh works on the imported mesh with per-instance colors. Verified in fp/shots/glb_test.png (test script: fp/asset_test.gd).
- A hand-written GLB with 2 primitives in ONE mesh crashes the Godot importer during reimport. Export each material as its own node/geometry instead (body + sticker), then bind materials in Godot.
- screen_space_aa (FXAA) does nothing in the Compatibility renderer: "Screen-space AA is only available when using Forward+ or Mobile renderer". Do not claim AA from that setting.
- Next-phase fix: the north (left) shelf back panel renders pure black; lift it to a dark warm brown (#4A3122) when new assets land.
