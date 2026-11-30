# Tidy Tapes

A native Godot 4.7 project ported from the [tidy-tapes branch at `8148ac4`](https://github.com/MohamedAzzam4/Tidy-Game/tree/8148ac4ab225d9ad025494b47cd074ae186438a3). The project uses GDScript and the Compatibility renderer.

Import `project.godot` in Godot and press **F5**. Match tapes by color and symbol. Either of the two rows with the correct label accepts the tape. A wrong row also accepts a tape. Use **Check** or the check mark on a cabinet for feedback.

| Control | Action |
| --- | --- |
| Left-drag a tape or seated spine | Pick it up, file it, or move it on the table |
| Left-drag empty table or Space + drag | Pan |
| Wheel, Q/E, or the zoom buttons | Zoom |
| F or Fit | See the whole table |
| Double-click or drop on the tray | Carry a tape |
| Drag a tray slot or the tray header | Take out one tape or file a batch |
| R over a damaged tape | Use the repair bench |
| Right-drag | Pan, then select up to five tapes after Marquee Pickup unlocks |
| D / M / S / G | Use unlocked skills |
| Esc | Cancel or exit the current tool |
| Touch drag / two-finger pinch | Drag or pan / zoom and pan |

Godot stores progress in its local app data. Browser saves from the Phaser version require a separate migration. Pass `-- --seed=123` to replay a seed without touching the local save. This example runs the smoke checks after the project has imported its textures:

```powershell
& 'C:\Users\LOQ\Downloads\Godot_v4.7.2-stable_win64_console.exe' --headless --path . --script res://tests/smoke.gd -- --seed=123
```

`assets/board-art.png` contains static artwork baked from the branch's cassette and texture generators. The lamp, walnut grain, rim, and lighting assets come from the same branch's art pack.

## Workbench artwork

The default view opens at working zoom. Press **F** to see the full seeded board. **Settings > Workbench art** switches between the mesh artwork and classic sprites.

Open `art/cassette.tscn` to edit the shared 3D cassette. Shell color and printed symbol are separate properties. The board uses six rendered poses per combination to keep the 2D layout, tape hitboxes, and shelf seats intact. After editing the mesh, use a graphical Godot session to rebuild and import the atlas.

```powershell
& 'C:\Users\LOQ\Downloads\Godot_v4.7.2-stable_win64_console.exe' --path . --script res://art/bake_cassettes.gd
```
