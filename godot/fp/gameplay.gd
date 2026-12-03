extends Node
## Sprint 1 glue: builds AudioManager + TapeManager + Interaction on top of the
## baked room and wires the HUD (progress bar, home, zoom, station arrows) to
## them. Added at runtime by room.gd when build == false. Nothing here touches
## the baked room geometry, materials, camera framing or lighting.

var room: Node3D
var player: CharacterBody3D
var cam: Camera3D
var audio: Node
var manager: Node3D
var inter: Node
var bench: Node3D
var _hud_root: Control
var _tray: HBoxContainer

func setup(p_room: Node3D, p_player: CharacterBody3D, p_cam: Camera3D) -> void:
	room = p_room
	player = p_player
	cam = p_cam
	audio = load("res://fp/audio_manager.gd").new()
	audio.name = "AudioManager"
	add_child(audio)
	manager = load("res://fp/tape_manager.gd").new()
	manager.name = "TapeManager"
	add_child(manager)
	manager.setup(room, audio)
	bench = load("res://fp/repair_bench.gd").new()
	bench.name = "RepairBench"
	add_child(bench)
	bench.setup(manager, audio)
	inter = load("res://fp/interaction.gd").new()
	inter.name = "Interaction"
	add_child(inter)
	inter.setup(player, cam, manager, audio, room, bench)
	manager.progress_changed.connect(_on_progress)
	manager.row_completed.connect(_on_row_completed)
	bench.repair_started.connect(_on_repair_started)
	bench.repair_finished.connect(_on_repair_finished)
	_wire_hud()
	_build_tool_tray()
	_on_progress(manager.sorted_count, manager.tapes.size())

func _on_repair_started(_tape) -> void:
	if _tray != null:
		_tray.visible = true

func _on_repair_finished(_tape) -> void:
	if _tray != null:
		_tray.visible = false

## HUD tool tray: pencil / tweezers / marker, active only in repair mode.
func _build_tool_tray() -> void:
	_tray = HBoxContainer.new()
	_tray.name = "ToolTray"
	_tray.visible = false
	_tray.add_theme_constant_override("separation", 10)
	for kind in ["Pencil", "Tweezers", "Marker"]:
		var b := Button.new()
		b.name = kind + "Button"
		b.text = kind
		b.custom_minimum_size = Vector2(96, 44)
		b.pressed.connect(func(): bench.set_tool(kind.to_lower()))
		_tray.add_child(b)
	if _hud_root != null:
		_hud_root.add_child(_tray)
		_tray.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
		_tray.position.y -= 90
	else:
		var layer := CanvasLayer.new()
		layer.layer = 5
		room.add_child(layer)
		layer.add_child(_tray)
		_tray.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
		_tray.position.y -= 90

func _on_row_completed(row_idx: int) -> void:
	audio.play_chime()
	manager.ripple(row_idx)

func _on_progress(sorted_now: int, total: int) -> void:
	if _hud_root == null:
		return
	var fill: Control = _hud_root.find_child("Fill", true, false)
	var lab: Label = _hud_root.find_child("CountLabel", true, false)
	if fill != null:
		fill.size.x = (430.0 - 12.0) * float(sorted_now) / float(maxi(total, 1))
	if lab != null:
		lab.text = "%d/%d" % [sorted_now, total]

func _wire_hud() -> void:
	_hud_root = _find_hud(room)
	if _hud_root == null:
		push_warning("gameplay: HUD root not found; buttons stay visual only")
		return
	_connect_button("HomeButton", inter.go_home)
	_connect_button("ZoomIn", inter.zoom_in)
	_connect_button("ZoomOutButton", inter.zoom_out)
	_connect_button("StationLeft", func(): inter.station_step(-1))
	_connect_button("StationRight", func(): inter.station_step(1))
	# the search loupe becomes the Slot Guide: pulse the held tape's home rows
	_connect_button("SearchButton", func(): manager.pulse_group_rows(inter.held))

func _connect_button(want: String, action: Callable) -> void:
	var b: Control = _hud_root.find_child(want, true, false)
	if b == null:
		push_warning("gameplay: HUD button missing: " + want)
		return
	b.mouse_filter = Control.MOUSE_FILTER_STOP
	b.gui_input.connect(func(ev: InputEvent):
		if ev is InputEventMouseButton and ev.pressed and ev.button_index == MOUSE_BUTTON_LEFT:
			action.call()
			b.accept_event())

func _find_hud(n: Node) -> Control:
	if n is Control and n.name == "HudRoot":
		return n
	for c in n.get_children():
		var hit := _find_hud(c)
		if hit != null:
			return hit
	return null
