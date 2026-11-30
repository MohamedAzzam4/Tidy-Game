extends Node

const World := preload("res://world.gd")
const CassetteArt := preload("res://art/cassette_art.gd")
const Board := preload("res://board.gd")
const Repair := preload("res://repair.gd")
const Table := preload("res://table3d.gd")
const SAVE := "user://tidy-tapes.json"
const SKILL_NAMES := ["Defect scanner  [D]", "Slot guide  [click]", "Misfile finder  [M]",
	"Marquee pickup  [right drag]", "Match scan  [S]", "Match gather  [G]"]
const THRESHOLDS := [10, 20, 35, 40, 120, 200]
const CREAM := Color("#ffe8c2")
const GOLD := Color("#efbe7e")

@onready var board: Board = $Board
@onready var table: Node3D = $Table3D
@onready var hud: CanvasLayer = $HUD
@onready var repair: Repair = $HUD/Repair
var model: World
var view_origin := Vector2.ZERO
var top: Panel
var action_bar: Control
var title: Label
var progress: Label
var toast: Label
var toast_until := 0
var tray_ui: Panel
var tray_slots: Array[TextureRect] = []
var skills: Panel
var skill_buttons: Array[Button] = []
var settings_panel: Panel
var tray_batch: Label
var zoom_level := 1.0
var min_zoom := 0.35
var active: Dictionary = {}
var cooldowns: Dictionary = {}
var pending_click := 0
var touches: Dictionary = {}
var ignore_touch_release := false
var press_kind := ""
var press_id := -1
var press_point := Vector2.ZERO
var last_point := Vector2.ZERO
var started := false
var grabbed_offsets: Dictionary = {}
var hovered := -1
var last_hover_ms := 0
var sound: AudioStreamPlayer
var sounds: Dictionary = {}
var save_enabled := true

func _ready() -> void:
	var seed_override := -1
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--seed=") and arg.get_slice("=", 1).is_valid_int():
			seed_override = int(arg.get_slice("=", 1))
	save_enabled = seed_override < 0 and DisplayServer.get_name() != "headless"
	model = World.new()
	if save_enabled and FileAccess.file_exists(SAVE):
		var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(SAVE))
		if not data is Dictionary or not model.restore(data):
			model = World.new()
	if model.tapes.is_empty():
		model.generate(seed_override if seed_override >= 0 else randi())
	board.model = model
	board.sort_loose()
	sound = AudioStreamPlayer.new()
	add_child(sound)
	_build_hud()
	repair.finished.connect(_repaired)
	repair.ratcheted.connect(_play.bind("ratchet"))
	repair.dismissed.connect(_closed_repair)
	get_viewport().size_changed.connect(_layout)
	_layout()
	_fit()
	if model.settings.new_art:
		_opening_view()
	_refresh()
	_message("Match each cassette by both color and symbol.")

func _process(_delta: float) -> void:
	var now := Time.get_ticks_msec()
	if toast.visible and now >= toast_until:
		toast.hide()
	for index: int in active.keys():
		if now >= active[index]:
			active.erase(index)
			if index == 2:
				board.highlight_wrong = false
			if index == 4:
				board.highlight_combo = -1
			board.queue_redraw()
	if skills.visible:
		_update_skills()

func _fit() -> void:
	var screen := get_viewport().get_visible_rect().size
	min_zoom = minf((screen.x - 34) / World.SIZE.x,
		(screen.y - 96) / (World.SIZE.y * Table.SQUASH + 28))
	zoom_level = min_zoom
	view_origin = (screen - World.SIZE * _view_scale()) * 0.5 + Vector2(0, 21)
	_apply_view()

func _opening_view() -> void:
	var screen := get_viewport().get_visible_rect().size
	zoom_level = clampf(minf(screen.x / 1260.0, screen.y / 775.0), min_zoom, 2.0)
	view_origin = screen * 0.5 - Vector2(1400, 680) * _view_scale()
	_apply_view()

## The camera is orthographic and only 22 degrees off vertical, so the board plane maps
## to the screen as a plain affine scale. Every hitbox keeps using board coordinates.
func _view_scale() -> Vector2:
	return Vector2(zoom_level, zoom_level * Table.SQUASH)

func _apply_view() -> void:
	board.scale = _view_scale()
	board.position = view_origin
	if is_instance_valid(table):
		table.set_view(zoom_level, view_origin)
	board.queue_redraw()
	if board.labels != null:
		board.labels.queue_redraw()

func _zoom(factor: float, at: Vector2) -> void:
	var point := _world(at)
	zoom_level = clampf(zoom_level * factor, min_zoom, 2.0)
	view_origin = at - point * _view_scale()
	_bound_camera()

func _bound_camera() -> void:
	var screen := get_viewport().get_visible_rect().size
	var extents := World.SIZE * _view_scale()
	var near := Vector2(110, 124)
	view_origin = view_origin.clamp(near - extents, screen - near)
	_apply_view()

func _world(point: Vector2) -> Vector2:
	return (point - view_origin) / _view_scale()

func _input(event: InputEvent) -> void:
	if not is_instance_valid(repair) or repair.visible:
		return
	if event is InputEventKey and event.pressed and not event.echo:
		_key(event.keycode)
	elif event is InputEventMouseButton:
		if event.device == InputEvent.DEVICE_ID_EMULATION:
			return
		if event.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN] and event.pressed:
			if not _over_hud(event.position):
				_zoom(1.12 if event.button_index == MOUSE_BUTTON_WHEEL_UP else 1.0 / 1.12, event.position)
		elif event.button_index in [MOUSE_BUTTON_LEFT, MOUSE_BUTTON_RIGHT]:
			if event.pressed:
				_press(event.position, event.button_index == MOUSE_BUTTON_RIGHT, event.double_click)
			else:
				_release(event.position)
	elif event is InputEventMouseMotion:
		if event.device != InputEvent.DEVICE_ID_EMULATION:
			_move(event.position)
	elif event is InputEventScreenTouch:
		if event.pressed:
			touches[event.index] = event.position
			if touches.size() == 1:
				ignore_touch_release = false
				_press(event.position, false, event.double_tap)
			elif touches.size() == 2:
				_cancel()
				ignore_touch_release = true
		else:
			touches.erase(event.index)
			if not ignore_touch_release:
				_release(event.position)
	elif event is InputEventScreenDrag and touches.has(event.index):
		var old: Vector2 = touches[event.index]
		touches[event.index] = event.position
		if touches.size() == 2:
			var other: Vector2 = touches.values()[1] if touches.keys()[0] == event.index else touches.values()[0]
			var distance := old.distance_to(other)
			if distance > 4.0:
				board.position += (event.position - old) * 0.5
				_zoom(event.position.distance_to(other) / distance, (event.position + other) * 0.5)
		elif not ignore_touch_release:
			_move(event.position)

func _key(key: Key) -> void:
	match key:
		KEY_ESCAPE:
			pending_click += 1
			_cancel()
			skills.hide()
			settings_panel.hide()
		KEY_F: _fit()
		KEY_Q, KEY_MINUS, KEY_KP_SUBTRACT: _zoom(0.85, get_viewport().get_mouse_position())
		KEY_E, KEY_EQUAL, KEY_KP_ADD: _zoom(1.18, get_viewport().get_mouse_position())
		KEY_D: _use_skill(0)
		KEY_M: _use_skill(2)
		KEY_S: _use_skill(4)
		KEY_G: _use_skill(5)
		KEY_R:
			if press_kind.is_empty():
				var point := get_viewport().get_mouse_position()
				var slot := _tray_slot(point)
				_open_repair(model.tray[slot] if slot >= 0 else board.tape_at(_world(point)))

func _over_hud(point: Vector2) -> bool:
	return top.get_rect().has_point(point) or tray_ui.get_rect().has_point(point) \
		or (skills.visible and skills.get_rect().has_point(point)) \
		or (settings_panel.visible and settings_panel.get_rect().has_point(point))

func _tray_slot(point: Vector2) -> int:
	for i in tray_slots.size():
		if tray_slots[i].get_global_rect().has_point(point):
			return i
	return -1

func _press(point: Vector2, right: bool, double_click: bool) -> void:
	if not press_kind.is_empty():
		return
	var tray_slot := _tray_slot(point)
	if not right and tray_slot >= 0 and model.tray[tray_slot] >= 0:
		_begin("tape", model.tray[tray_slot], point)
		return
	if not right and tray_batch.get_global_rect().has_point(point) and not model.tray.all(func(id: int) -> bool: return id < 0):
		_begin("batch", -1, point)
		return
	if _over_hud(point):
		return
	skills.hide()
	settings_panel.hide()
	var at := _world(point)
	var id := board.tape_at(at)
	if right or Input.is_key_pressed(KEY_SPACE):
		_begin("marquee" if right and model.unlocked_count >= 40 else "pan", -1, point)
	elif id >= 0:
		if double_click:
			pending_click += 1
			if model.carry(id):
				_play("tuck")
				_changed()
			else:
				_message("The carry tray is full.")
			return
		_begin("tape", id, point)
	else:
		_begin("pan", -1, point)

func _begin(kind: String, id: int, point: Vector2) -> void:
	press_kind = kind
	press_id = id
	press_point = point
	last_point = point
	started = false
	board.hover_id = -1
	board.hover_time = 0.0

func _move(point: Vector2) -> void:
	if press_kind.is_empty():
		_hover(point)
		return
	if not started and point.distance_to(press_point) >= 5.0:
		started = true
		pending_click += 1
		if press_kind == "tape":
			if board.selected.has(press_id):
				board.held.assign(board.selected)
			else:
				board.selected.clear()
				board.held.append(press_id)
		elif press_kind == "batch":
			for id in model.tray:
				if id >= 0:
					board.held.append(id)
		for i in board.held.size():
			var id := board.held[i]
			var tape := model.tapes[id]
			if press_kind == "batch":
				grabbed_offsets[id] = Vector2(i * 26, i * 7)
			elif model.tray.has(id):
				grabbed_offsets[id] = Vector2.ZERO
			elif tape.row >= 0:
				grabbed_offsets[id] = World.seat(tape.row, tape.slot) - _world(press_point)
			else:
				grabbed_offsets[id] = tape.pos - _world(press_point)
	if not started:
		return
	if press_kind == "pan":
		board.position += point - last_point
		_bound_camera()
	elif press_kind == "marquee":
		board.selection = Rect2(_world(press_point), _world(point) - _world(press_point)).abs()
		board.queue_redraw()
	else:
		for id in board.held:
			board.held_positions[id] = _world(point) + grabbed_offsets[id]
		board.preview = Vector2(-1, -1)
		var row := _row_at(point)
		if row >= 0:
			for id in board.held:
				if not model.blocks(model.tapes[id]):
					var slot := model.nearest_slot(row, _preferred_slot(row, _world(point)), id)
					if slot >= 0:
						board.preview = World.seat(row, slot)
					break
		board.queue_redraw()
	last_point = point

func _hover(point: Vector2) -> void:
	var now := Time.get_ticks_msec()
	if now - last_hover_ms < 24:
		return
	last_hover_ms = now
	var id := -1 if _over_hud(point) else board.tape_at(_world(point))
	if model.settings.motion and model.settings.hover and id >= 0 and id != hovered and model.tapes[id].row < 0 \
		and now >= board.hover_guard and (point - last_point).length() > 6:
		board.hover_id = id
		board.hover_time = 0.22
		board.hover_guard = now + 350
	hovered = id
	last_point = point

func _release(point: Vector2) -> void:
	if press_kind.is_empty():
		return
	var at := _world(point)
	if not started:
		if press_kind == "tape":
			_defer_click(press_id)
		elif press_kind == "pan":
			_board_click(at)
	elif press_kind == "marquee":
		board.selected.clear()
		var candidates: Array[int] = []
		var center := board.selection.get_center()
		for id in model.tapes.size():
			var tape := model.tapes[id]
			if tape.row < 0 and not model.tray.has(id) and board.selection.has_point(tape.pos):
				candidates.append(id)
		candidates.sort_custom(func(a: int, b: int) -> bool:
			return center.distance_squared_to(model.tapes[a].pos) < center.distance_squared_to(model.tapes[b].pos))
		board.selected.assign(candidates.slice(0, 5))
	elif not board.held.is_empty():
		_drop(point)
	_cancel()

func _cancel() -> void:
	press_kind = ""
	press_id = -1
	started = false
	board.held.clear()
	board.held_positions.clear()
	grabbed_offsets.clear()
	board.selection = Rect2()
	board.preview = Vector2(-1, -1)
	board.queue_redraw()

func _board_click(at: Vector2) -> void:
	board.guide = -1
	board.selected.clear()
	for unit in 16:
		var check_at := World.cabinet_pos(unit) + Vector2(220, 18)
		if check_at.distance_to(at) <= 13.0:
			_verify(unit)
			break
	board.queue_redraw()

func _defer_click(id: int) -> void:
	pending_click += 1
	var ticket := pending_click
	await get_tree().create_timer(0.32).timeout
	if ticket == pending_click and not repair.visible:
		_tape_click(id)

func _tape_click(id: int) -> void:
	var combo: int = model.tapes[id].combo
	if model.tapes[id].row >= 0 or model.tray.has(id):
		board.guide = -1
		board.queue_redraw()
		return
	if active.has(5):
		if not model.carry(id):
			_message("The carry tray is full.")
			return
		var count := 1
		for i in model.tapes.size():
			if not model.tray.has(-1):
				break
			var tape := model.tapes[i]
			if tape.combo == combo and tape.row < 0 and not model.blocks(tape) and model.carry(i):
				count += 1
		active.erase(5)
		cooldowns[5] = Time.get_ticks_msec() + 60000
		_message("%d matching tapes moved to the tray." % count)
		_play("tuck")
		_changed()
	elif active.has(4):
		board.highlight_combo = combo
		board.queue_redraw()
	elif model.unlocked_count >= 20:
		board.guide = combo
	board.queue_redraw()

func _row_at(point: Vector2) -> int:
	if _over_hud(point):
		return -1
	var at := _world(point)
	var nearest := -1
	var distance := INF
	for row in 64:
		var rect := World.row_rect(row)
		if rect.has_point(at):
			return row
		var dy := absf(at.y - rect.get_center().y)
		if dy < distance and Rect2(rect.position - Vector2(8, 10), rect.size + Vector2(16, 20)).has_point(at):
			nearest = row
			distance = dy
	return nearest

func _preferred_slot(row: int, at: Vector2) -> int:
	return clampi(roundi((at.x - World.seat(row, 0).x) / 24.0), 0, 7)

func _drop(point: Vector2) -> void:
	var at := _world(point)
	var row := _row_at(point)
	var filed := 0
	var carried := 0
	var blocked := 0
	var cabinet_awarded := false
	var row_awarded := false
	var previous_progress := model.unlocked_count
	var row_was_complete := row >= 0 and model.verified(row)
	for id in board.held:
		var tape := model.tapes[id]
		if tray_ui.get_rect().has_point(point):
			if model.carry(id):
				carried += 1
		elif row >= 0:
			var slot := _preferred_slot(row, at)
			if model.blocks(tape):
				blocked += 1
				continue
			var seated := model.file(id, row, slot)
			if seated >= 0:
				board.animate(id, board.held_positions[id], World.seat(row, seated), true, filed * 0.11)
				filed += 1
		elif World.BENCH.has_point(at) and board.held.size() == 1 and tape.defect != "":
			_open_repair(id)
		elif not _over_hud(point) and press_kind != "batch":
			var loose: Vector2 = board.held_positions[id].clamp(Vector2(46, 30), World.SIZE - Vector2(46, 30))
			if _clear_table(loose):
				model.take_out(id)
				tape.pos = loose
	if row >= 0 and filed > 0 and model.verified(row) and not row_was_complete:
		if not model.awarded_rows.has(row):
			model.awarded_rows.append(row)
		row_awarded = true
	if row >= 0 and filed > 0:
		var unit := floori(row / 4.0)
		if model.cabinet_verified(unit) and not model.awarded_cabinets.has(unit):
			model.awarded_cabinets.append(unit)
			cabinet_awarded = true
	if cabinet_awarded or row_awarded:
		_milestone(row, cabinet_awarded, filed)
	elif filed > 0 or carried > 0:
		_play("tuck")
	if model.unlocked_count > previous_progress and not row_awarded:
		for i in THRESHOLDS.size():
			if previous_progress < THRESHOLDS[i] and model.unlocked_count >= THRESHOLDS[i]:
				_message("New skill: %s" % SKILL_NAMES[i])
	if blocked > 0:
		_message("Repair the damaged tape at the bench first. Press R while pointing at it.")
	elif tray_ui.get_rect().has_point(point) and carried < board.held.size() and model.tray.find(-1) < 0:
		_message("The carry tray is full.")
	elif row >= 0 and filed == 0:
		_message("That row is full.")
	board.selected.clear()
	_changed()
	if filed > 0 and model.complete():
		_message("All tapes are home. The shop is tidy!", 9500)
		_play("cabinet")

func _milestone(row: int, cabinet: bool, filed: int) -> void:
	var run := model
	if model.settings.motion:
		await get_tree().create_timer(0.34 + (filed - 1) * 0.11).timeout
	if model != run or not model.verified(row) or model.complete():
		return
	if model.settings.motion:
		board.row_pulses[row] = 0.65
		board.queue_redraw()
	if cabinet:
		_message("Cabinet complete: %s" % World.NAMES[floori(row / 4.0) % 8])
		_play("cabinet")
	else:
		_message("A row complete.")
		_play("chime")

func _clear_table(point: Vector2) -> bool:
	if World.LAMP.grow(22).has_point(point) or World.BENCH.has_point(point):
		return false
	for unit in 16:
		if Rect2(World.cabinet_pos(unit), World.CABINET).grow(12).has_point(point):
			return false
	return true

func _verify(unit: int = -1) -> void:
	var wrong := 0
	var waiting := 0
	for tape in model.tapes:
		if unit >= 0 and (tape.row < 0 or floori(tape.row / 4.0) != unit):
			continue
		if tape.row < 0:
			waiting += 1
		elif tape.row % 32 != tape.combo:
			wrong += 1
	if wrong > 0:
		_message("%d %s in the wrong row." % [wrong, "tape is" if wrong == 1 else "tapes are"])
	elif unit >= 0:
		var filled := 0
		for row in range(unit * 4, unit * 4 + 4):
			filled += 8 - model.rows[row].count(-1)
		_message("Everything in this cabinet matches." if filled else "This cabinet is empty.")
	elif waiting > 0:
		_message("%d tapes are still waiting to be filed." % waiting)
	else:
		_message("All tapes are home. The shop is tidy!")
		_play("cabinet")

func _use_skill(index: int) -> void:
	if model.unlocked_count < THRESHOLDS[index]:
		_message("Unlocks after filing %d tapes." % THRESHOLDS[index])
		return
	if index == 0:
		board.highlight_defects = not board.highlight_defects
		_message("Defect scanner %s." % ("on" if board.highlight_defects else "off"))
	elif index == 1 or index == 3:
		_message("Click a cassette to highlight both matching rows." if index == 1 else "Right-drag to pick up to five tapes.")
	else:
		var now := Time.get_ticks_msec()
		if now < cooldowns.get(index, 0):
			_message("That skill is recharging.")
			return
		active[index] = now + 15000
		cooldowns[index] = now + 60000
		if index == 2:
			board.highlight_wrong = true
			_message("Misfiled tapes are highlighted for 15 seconds.")
		else:
			_message("Click a tape to %s matching tapes." % ("highlight" if index == 4 else "gather"))
	board.queue_redraw()

func _open_repair(id: int) -> void:
	if id < 0 or model.tapes[id].defect == "":
		_message("Point at a damaged tape and press R.")
		return
	var tape := model.tapes[id]
	repair.mesh_art = model.settings.new_art
	# Take the tape off the table while it is being worked on; it comes back in _repaired.
	board.repairing = id
	board.sync_all()
	repair.open(id, tape.defect, tape.combo)
	skills.hide()
	settings_panel.hide()

func _repaired(id: int) -> void:
	var tape := model.tapes[id]
	board.repairing = -1
	model.take_out(id)
	tape.defect = ""
	tape.pos = World.RETURN
	tape.rotation = 0.04
	var screen := get_viewport().get_visible_rect().size
	if zoom_level < 0.8:
		zoom_level = 0.8
	var destination := screen * Vector2(0.54, 0.53) - World.RETURN * _view_scale()
	if model.settings.motion:
		create_tween().tween_method(_set_view_origin, view_origin, destination, 0.7) \
			.set_trans(Tween.TRANS_SINE)
	else:
		view_origin = destination
		_apply_view()
	# The same tape flies from the bench back onto the table; it never pops into place.
	board.animate(id, World.BENCH.position + Vector2(180, 92), World.RETURN, false)
	_message("Repaired tape returned beside the bench.")
	_play("chime")
	_changed()

func _closed_repair() -> void:
	# Backing out leaves the tape where it was: put it straight back on the table.
	board.repairing = -1
	board.sync_all()
	_message("Back at the table.")

func _set_view_origin(value: Vector2) -> void:
	view_origin = value
	_apply_view()

func _changed() -> void:
	board.sort_loose()
	board.sync_all()
	_refresh()
	board.queue_redraw()
	if save_enabled:
		var temp := SAVE + ".tmp"
		var file := FileAccess.open(temp, FileAccess.WRITE)
		if file != null:
			file.store_string(JSON.stringify(model.save_data()))
			var write_failed := file.get_error() != OK
			file.close()
			if write_failed or DirAccess.rename_absolute(temp, SAVE) != OK:
				_message("Could not save your progress.")
		else:
			_message("Could not save your progress.")

func _build_hud() -> void:
	top = _panel(Vector2(1280, 52))
	top.add_theme_stylebox_override("panel", _style(Color("#512e24"), Color("#845138"), 0))
	action_bar = Control.new()
	action_bar.size = Vector2(512, 52)
	action_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top.add_child(action_bar)
	tray_ui = _panel(Vector2(306, 102))
	skills = _panel(Vector2(277, 280))
	settings_panel = _panel(Vector2(207, 239))
	var serif := SystemFont.new()
	serif.font_names = PackedStringArray(["Georgia", "Liberation Serif", "Noto Serif"])
	serif.font_weight = 700
	title = _label(top, Vector2(23, 7), Vector2(180, 38), "Tidy Tapes", 28)
	title.add_theme_font_override("font", serif)
	progress = _label(top, Vector2(545, 9), Vector2(190, 34), "", 21)
	progress.add_theme_font_override("font", serif)
	progress.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_button(action_bar, Vector2(0, 8), Vector2(37, 36), "−", func(): _zoom(0.8, get_viewport().get_visible_rect().size / 2.0))
	_button(action_bar, Vector2(42, 8), Vector2(37, 36), "+", func(): _zoom(1.25, get_viewport().get_visible_rect().size / 2.0))
	_button(action_bar, Vector2(84, 8), Vector2(60, 36), "Fit", _fit)
	_button(action_bar, Vector2(153, 8), Vector2(77, 36), "Check", func(): _verify())
	_button(action_bar, Vector2(239, 8), Vector2(96, 36), "Skills", func(): skills.visible = not skills.visible; settings_panel.hide())
	_button(action_bar, Vector2(344, 8), Vector2(147, 36), "Settings", func(): settings_panel.visible = not settings_panel.visible; skills.hide())
	tray_ui.add_theme_stylebox_override("panel", _style(Color("#865231"), Color("#d2a375"), 13))
	tray_batch = _label(tray_ui, Vector2(14, 4), Vector2(278, 27), "Carry tray", 20)
	tray_batch.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	tray_batch.add_theme_font_override("font", serif)
	for slot in 5:
		var tile := Panel.new()
		tile.mouse_filter = Control.MOUSE_FILTER_IGNORE
		tile.position = Vector2(14 + slot * 56, 36)
		tile.size = Vector2(50, 48)
		tile.add_theme_stylebox_override("panel", _style(Color("#462a20"), Color("#ab754c"), 6))
		tray_ui.add_child(tile)
		var thumbnail := TextureRect.new()
		thumbnail.position = Vector2(1, 1)
		thumbnail.size = tile.size - Vector2(2, 2)
		thumbnail.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		thumbnail.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		thumbnail.mouse_filter = Control.MOUSE_FILTER_IGNORE
		tile.add_child(thumbnail)
		tray_slots.append(thumbnail)
	_label(skills, Vector2(13, 7), Vector2(248, 27), "Sorting skills", 18)
	for i in SKILL_NAMES.size():
		skill_buttons.append(_button(skills, Vector2(12, 40 + i * 37), Vector2(253, 32), "", _use_skill.bind(i)))
	_label(settings_panel, Vector2(13, 7), Vector2(150, 27), "Settings", 18)
	for i in 4:
		var key: String = ["sound", "motion", "hover", "new_art"][i]
		var caption: String = ["Sound", "Motion effects", "Hover nudge", "Workbench art"][i]
		var toggle := CheckButton.new()
		toggle.text = caption
		toggle.button_pressed = model.settings[key]
		toggle.position = Vector2(12, 40 + i * 36)
		toggle.size = Vector2(181, 30)
		toggle.toggled.connect(_setting.bind(key))
		settings_panel.add_child(toggle)
	_button(settings_panel, Vector2(12, 189), Vector2(181, 36), "New game…", _confirm_new_game)
	toast = _label(hud, Vector2.ZERO, Vector2(650, 48), "", 18)
	toast.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toast.add_theme_stylebox_override("normal", _style(Color("#30241e"), Color("#a77b51"), 12))
	skills.hide()
	settings_panel.hide()
	hud.move_child(repair, -1)

func _setting(enabled: bool, key: String) -> void:
	model.settings[key] = enabled
	_changed()
	if key == "new_art":
		board.sync_visibility()
		board.queue_redraw()

func _confirm_new_game() -> void:
	settings_panel.hide()
	var dialog := ConfirmationDialog.new()
	dialog.title = "New game"
	dialog.dialog_text = "Start a new shop? This replaces the current run."
	hud.add_child(dialog)
	dialog.confirmed.connect(func():
		_cancel()
		var settings_snapshot := model.settings.duplicate()
		model = World.new()
		model.generate(randi())
		model.settings = settings_snapshot
		board.model = model
		board.animations.clear()
		board.row_pulses.clear()
		board.selected.clear()
		board.guide = -1
		board.highlight_combo = -1
		board.highlight_defects = false
		board.highlight_wrong = false
		pending_click += 1
		active.clear()
		cooldowns.clear()
		_fit()
		if model.settings.new_art:
			_opening_view()
		_changed()
		_message("A new stack of tapes is ready.")
		dialog.queue_free())
	dialog.canceled.connect(dialog.queue_free)
	dialog.popup_centered()

func _layout() -> void:
	var screen := get_viewport().get_visible_rect().size
	top.size.x = screen.x
	action_bar.position.x = screen.x - action_bar.size.x
	progress.position.x = (screen.x - progress.size.x) / 2.0
	tray_ui.position = screen - tray_ui.size - Vector2(17, 17)
	skills.position = top.position + Vector2(top.size.x - skills.size.x - 20, 59)
	settings_panel.position = top.position + Vector2(top.size.x - settings_panel.size.x - 20, 59)
	toast.position = Vector2(maxf(12, (screen.x - toast.size.x) / 2.0), 78)
	if is_equal_approx(zoom_level, min_zoom):
		_fit()
	else:
		_apply_view()

func _refresh() -> void:
	progress.text = "Shelved %d / %d" % [model.filed_count(), model.tapes.size()]
	for i in 5:
		var id := model.tray[i]
		if id < 0:
			tray_slots[i].texture = null
		elif model.settings.new_art:
			tray_slots[i].texture = CassetteArt.thumbnail(model.tapes[id].combo)
		else:
			var classic := AtlasTexture.new()
			classic.atlas = Board.ATLAS
			classic.region = Board.FRAMES["legacy-tape-face-%d" % model.tapes[id].combo]
			tray_slots[i].texture = classic


func _update_skills() -> void:
	var now := Time.get_ticks_msec()
	for i in SKILL_NAMES.size():
		var button := skill_buttons[i]
		var unlocked: bool = model.unlocked_count >= THRESHOLDS[i]
		button.disabled = not unlocked
		if not unlocked:
			button.text = "%s · %d" % [SKILL_NAMES[i], THRESHOLDS[i]]
		elif active.has(i):
			button.text = "%s · %ds" % [SKILL_NAMES[i], ceili((active[i] - now) / 1000.0)]
		elif now < cooldowns.get(i, 0):
			button.text = "%s · %ds" % [SKILL_NAMES[i], ceili((cooldowns[i] - now) / 1000.0)]
		else:
			button.text = SKILL_NAMES[i]

func _message(value: String, milliseconds: int = 3500) -> void:
	toast.text = value
	toast.show()
	toast_until = Time.get_ticks_msec() + milliseconds

func _panel(dimensions: Vector2) -> Panel:
	var panel := Panel.new()
	panel.size = dimensions
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	panel.add_theme_stylebox_override("panel", _style(Color("#2e211c"), Color("#986442"), 12))
	hud.add_child(panel)
	return panel

func _label(parent: Node, at: Vector2, dimensions: Vector2, value: String, font_size: int) -> Label:
	var label := Label.new()
	label.position = at
	label.size = dimensions
	label.text = value
	label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	label.add_theme_color_override("font_color", CREAM)
	label.add_theme_font_size_override("font_size", font_size)
	parent.add_child(label)
	return label

func _button(parent: Control, at: Vector2, dimensions: Vector2, value: String, action: Callable) -> Button:
	var button := Button.new()
	button.position = at
	button.size = dimensions
	button.text = value
	button.add_theme_color_override("font_color", CREAM)
	button.add_theme_stylebox_override("normal", _style(Color("#4b3428"), Color("#896142"), 7))
	button.add_theme_stylebox_override("hover", _style(Color("#674833"), GOLD, 7))
	button.add_theme_stylebox_override("pressed", _style(Color("#35291e"), GOLD, 7))
	button.pressed.connect(action)
	parent.add_child(button)
	return button

func _style(fill: Color, edge: Color, radius: int) -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color = fill
	style.border_color = edge
	style.set_border_width_all(1)
	style.set_corner_radius_all(radius)
	return style

func _play(kind: String) -> void:
	if not model.settings.sound or DisplayServer.get_name() == "headless":
		return
	if not sounds.has(kind):
		var frequencies: Array = {"tuck": [155.0], "ratchet": [235.0], "chime": [660.0, 880.0], "cabinet": [440.0, 554.37, 659.25, 880.0]}[kind]
		var stream := AudioStreamWAV.new()
		stream.mix_rate = 22050
		stream.format = AudioStreamWAV.FORMAT_16_BITS
		var duration := 0.045 if kind == "ratchet" else (0.065 if kind == "tuck" else 0.28 + frequencies.size() * 0.055)
		var samples := PackedByteArray()
		samples.resize(int(stream.mix_rate * duration) * 2)
		for sample in samples.size() / 2:
			var t := float(sample) / stream.mix_rate
			var amplitude := 0.0
			for i in frequencies.size():
				var dt := t - i * 0.052
				if dt >= 0.0:
					amplitude += sin(TAU * frequencies[i] * dt) * exp(-dt * (64.0 if kind == "ratchet" else (45.0 if kind == "tuck" else 14.0))) * minf(dt * 450.0, 1.0)
			samples.encode_s16(sample * 2, roundi(clampf(amplitude * (0.10 if kind == "ratchet" else 0.22), -1, 1) * 32767.0))
		stream.data = samples
		sounds[kind] = stream
	sound.stream = sounds[kind]
	sound.play()
