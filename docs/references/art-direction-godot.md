# Tidy Tapes — art direction

Owner: presentation pass, 2026-11-18. Status: built.
Engine: Godot 4.7.2, Compatibility renderer, orthographic tabletop camera.

## Pillars

| Pillar | Do | Don't | Serves |
|---|---|---|---|
| A bench you could touch | Every object has thickness, a side face and a contact shadow that hugs it. | Decals drawn on the wood, shadow ovals larger than the object. | The tabletop must read as a place, not a board. |
| Tape first | Cassettes own the highest chroma and the brightest value in any frame. | Wood, cabinets or UI competing with shell colors. | Sorting by color has to survive a crowded board. |
| Read at a glance | Color and symbol stay redundant; labels keep a 7:1 ink contrast. | Relying on hue alone, or detail that only works in a close-up. | 400+ tapes at play zoom. |

## Shape language

- **Cassette shell** — soft rounded rectangle, 104 × 72 board units, 8.9 thick, 1.2-unit bevel. The only rounded, hand-sized object on the table.
- **Cabinet** — square-shouldered walnut block, 20 tall, with 4 recessed shelf channels cut into the top. Crisp edges, no rounding: furniture, not toy.
- **Spine** — a filed tape stands on edge, 8.9 wide × 28 visible above the shelf lip. Narrow, vertical, countable one to eight.
- **Props** — one vertical brass accent (the lamp), one soft mass (the plant). Nothing taller than the lamp.

## Materials

All built with `StandardMaterial3D` in Godot; no imported textures.

| Surface | Albedo | Roughness | Metal | Rule |
|---|---|---|---|---|
| Shell plastic | `World.COLORS` 8-pack | 0.55 | 0.0 | Satin. Specular 0.45. The only saturated surfaces on the table. |
| Label paper | `#f3e6c4` | 0.88 | 0.0 | Brighter and rougher than the shell, so it looks like paper, not paint. |
| Ink glyph | `#3b2620` | 0.70 | 0.0 | Flat dark. Never tinted. |
| Reel / screw metal | `#bab3a2` | 0.35 | 0.85 | Metal appears only on parts smaller than 8 units. |
| Walnut table | `#6b4630` + grain | 0.70 | 0.0 | Value 0.28–0.38. Grain runs along X, 700-unit repeat. |
| Cabinet walnut | `#4e3323` | 0.75 | 0.0 | Deliberately darker than the table so furniture separates from bench. |
| Felt liner | `#38402f` | 0.96 | 0.0 | Recess floors only. Reads as depth without a shadow map. |
| Cutting mat | `#39463c` | 0.92 | 0.0 | Repair close-up ground. Grid in `#5a6a58` at 24-unit pitch. |

## Lighting

- Key: `DirectionalLight3D`, `#ffe9cc`, energy 1.45, from 52° above the far-left corner, shadows on, blur 1.6, max distance 2400.
- Fill: `DirectionalLight3D`, `#cfe0ff`, energy 0.42, from the near-right, **no shadows**. The neutral fill is what keeps the table from turning orange.
- Ambient: `Environment.ambient_light_source = COLOR`, `#9aa3b5`, energy 0.34. Compatibility has no ambient fallback, so the Environment node is mandatory, not optional.
- Tonemap AgX. Glow **off**: bloom is what made the old board look printed.
- Shadows stay small and attached: a real directional shadow at 1.6 blur, never a sprite oval.

## Camera

Orthographic, pitch 22° from vertical, no yaw. That is steep enough to keep rectangles reading as rectangles and shallow enough that a cassette's 8.9-unit thickness shows as a visible front edge. Ground squash is `cos 22° = 0.927`, so the board↔screen map stays affine and every existing hitbox keeps working.

## Legibility budget (measured at 1.0 zoom, 1280×800)

- Cassette on screen: **106 × 73 px**. Label: **38 × 19 px**. Glyph: **≈16 px** tall.
- Eight shell colors must stay distinct in hue *and* in value; the symbol is the redundancy that carries the last two pairs (orange/honey, teal/sky).
- Environment stays under 0.25 chroma so no wood pixel reads as a shell color.
- Cabinet names, progress and every instruction render in screen space at a fixed px size — never scaled by the table transform.
