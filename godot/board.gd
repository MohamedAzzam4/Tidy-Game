extends Node2D
## Presentation layer for the tabletop.
##
## The 2D layout stays authoritative: `World`/`layout.gd` still own every position,
## hitbox and seat. This node projects the same board coordinates through an affine
## transform that matches the 3D camera, drives one Cassette3D per tape, and draws only
## the overlays (preview ghost, marquee, row highlights) in board space.

const World := preload("res://world.gd")
const CassetteArt := preload("res://art/cassette_art.gd")
const Cassette3D := preload("res://art/cassette3d.tscn")
const Table := preload("res://table3d.gd")
const ATLAS := preload("res://assets/board-art.png")
const FRAMES := preload("res://assets/art_frames.gd").FRAMES
const WOOD := preload("res://assets/tidy-art/walnut-tile.png")
const RIM := preload("res://assets/tidy-art/table-rim.png")
const LAMP := preload("res://assets/tidy-art/lamp-brass.png")
const POOL := preload("res://assets/tidy-art/lamp-pool.svg")
const HALO := preload("res://assets/tidy-art/bulb-halo.svg")
const SHADOW := preload("res://assets/tidy-art/contact-shadow.svg")
const CREAM := Color("#ffe9bf")

# A loose cassette sits with its shell bottom on the walnut; the filed pose stands it on
# edge and sinks it so only the narrow spine clears the shelf lip.
const REST_Y := 4.466
const LIFT_Y := 34.0
const FILED_Y := 3.0
const FILED_DEPTH := 0.36
const HOVER_LIFT := 1.8

var tapes_root: Node3D
var table: Node3D
var labels: Node2D

var loose_order: Array = []
var held: Array[int] = []
var held_positions: Dictionary = {}
var animations: Dictionary = {}
var selected: Array[int] = []
var selection := Rect2()
var guide := -1
var preview := Vector2(-1, -1)
var highlight_combo := -1
var highlight_defects := false
var highlight_wrong := false
var hover_id := -1
var hover_time := 0.0
var hover_guard := 0
# The tape currently on the repair bench is off the table: the player must not be able to
# grab a tape that is lying in the repair view.
var repairing := -1
var row_pulses: Dictionary = {}
var frame_styles: Dictionary = {}

var _model: World
var model: World:
	get:
		return _model
	set(value):
		_model = value
		_rebuild()

func _ready() -> void:
	table = get_node_or_null("../Table3D")
	labels = get_node_or_null("../Labels")
	if labels != null and "board" in labels:
		labels.board = self
	tapes_root = Node3D.new()
	tapes_root.name = "Tapes"
	if table != null:
		table.add_child(tapes_root)


# --- cassette instances ------------------------------------------------------

func _rebuild() -> void:
	if tapes_root == null or _model == null:
		return
	for child in tapes_root.get_children():
		child.queue_free()
	for id in _model.tapes.size():
		var tape: Dictionary = _model.tapes[id]
		var node := Cassette3D.instantiate()
		node.shell_color = floori(int(tape.combo) / 4.0)
		node.symbol = int(tape.combo) % 4
		tapes_root.add_child(node)
		node.name = "Tape%d" % id
	sync_all()
	queue_redraw()


func _node(id: int) -> Node3D:
	if tapes_root == null or id < 0 or id >= tapes_root.get_child_count():
		return null
	return tapes_root.get_child(id) as Node3D


## Push every tape that is not currently animated to its resting pose.
func sync_all() -> void:
	if _model == null:
		return
	for id in _model.tapes.size():
		if animations.has(id):
			continue
		_sync(id)
	sync_visibility()


## "Workbench art" off falls back to the original flat renderer; the 3D world hides whole.
func sync_visibility() -> void:
	var three_d := _model != null and bool(_model.settings.new_art)
	if tapes_root != null:
		tapes_root.visible = three_d
	if table != null:
		table.visible = three_d
	if labels != null:
		labels.visible = three_d
		labels.queue_redraw()


func _sync(id: int) -> void:
	var node := _node(id)
	if node == null:
		return
	var tape: Dictionary = _model.tapes[id]
	var angle: float = tape.rotation
	var position := Vector3.ZERO
	var rotation := Vector3(0, -angle, 0)
	var scale := Vector3.ONE
	var visible := true
	if held.has(id):
		var point: Vector2 = held_positions.get(id, tape.pos)
		position = Vector3(point.x, REST_Y + 7.0, point.y)
	elif _model.tray.has(id):
		visible = false
	elif id == repairing:
		visible = false
	elif int(tape.row) >= 0:
		var seat: Vector2 = World.seat(int(tape.row), int(tape.slot))
		position = Vector3(seat.x, FILED_Y, seat.y)
		rotation = Vector3(0, 0, PI * 0.5)
		scale = Vector3(1, 1, FILED_DEPTH)
	else:
		position = Vector3(tape.pos.x, REST_Y, tape.pos.y)
	node.visible = visible
	node.position = position
	node.rotation = rotation
	node.scale = scale


# --- animation ---------------------------------------------------------------

func animate(id: int, from: Vector2, to: Vector2, filing: bool, delay: float = 0.0) -> void:
	if _model == null or not _model.settings.motion:
		return
	animations[id] = {"from": from, "to": to, "time": -delay,
		"duration": 0.34 if filing else 0.62, "filing": filing, "angle": _model.tapes[id].rotation}


func _process(delta: float) -> void:
	if animations.is_empty() and row_pulses.is_empty() and hover_time <= 0.0 and held.is_empty():
		return
	for id: int in animations.keys():
		animations[id].time += delta
		if animations[id].time >= animations[id].duration:
			animations.erase(id)
			_sync(id)
		else:
			_apply_animation(id, animations[id])
	for row: int in row_pulses.keys():
		row_pulses[row] -= delta
		if row_pulses[row] <= 0.0:
			row_pulses.erase(row)
	if hover_time > 0.0:
		hover_time = maxf(0.0, hover_time - delta)
		_apply_hover()
	for id in held:
		_sync(id)
	if labels != null:
		labels.queue_redraw()
	queue_redraw()


## Insertion: lift clear of the lip, slide over the slot, turn edge-on, drop behind the lip.
func _apply_animation(id: int, animation: Dictionary) -> void:
	var node := _node(id)
	if node == null:
		return
	var duration: float = animation.duration
	var t := clampf(animation.time / duration, 0.0, 1.0)
	var from: Vector2 = animation.from
	var to: Vector2 = animation.to
	if animation.filing:
		var slide := smoothstep(0.0, 0.46, t)
		var flip := smoothstep(0.34, 0.72, t)
		var drop := smoothstep(0.58, 0.94, t)
		var point := from.lerp(to, slide)
		var height := lerpf(REST_Y, LIFT_Y, minf(1.0, t * 7.0))
		height = lerpf(height, FILED_Y, drop)
		height += sin(clampf((t - 0.94) / 0.06, 0.0, 1.0) * PI) * 1.6
		node.visible = true
		node.position = Vector3(point.x, height, point.y)
		node.rotation = Vector3(0, lerpf(animation.angle, 0.0, slide), flip * PI * 0.5)
		node.scale = Vector3(1, 1, lerpf(1.0, FILED_DEPTH, drop))
	else:
		# Extraction or return: a short hop that settles back into the tabletop pose.
		var point := from.lerp(to, smoothstep(0.0, 1.0, t))
		var height := REST_Y + sin(t * PI) * 26.0
		node.visible = true
		node.position = Vector3(point.x, height, point.y)
		node.rotation = Vector3(0, lerpf(-0.28, animation.angle, smoothstep(0.35, 1.0, t)), 0)
		node.scale = Vector3.ONE


func _apply_hover() -> void:
	if hover_id < 0 or not held.is_empty():
		hover_id = -1
		return
	var node := _node(hover_id)
	if node == null:
		return
	var lift := sin(PI * hover_time / 0.22) * HOVER_LIFT
	node.position.y = REST_Y + lift
	if _model != null and int(_model.tapes[hover_id].row) < 0:
		node.rotation.y = -float(_model.tapes[hover_id].rotation) + lift * 0.01


# --- picking (board space, unchanged) ---------------------------------------

func sort_loose() -> void:
	loose_order = range(_model.tapes.size())
	loose_order.sort_custom(func(a: int, b: int) -> bool:
		return _model.tapes[a].pos.y < _model.tapes[b].pos.y)


func tape_at(point: Vector2) -> int:
	var picked := -1
	var front := -INF
	for id in range(_model.tapes.size() - 1, -1, -1):
		if held.has(id) or animations.has(id) or _model.tray.has(id) or id == repairing:
			continue
		var tape := _model.tapes[id]
		if int(tape.row) >= 0:
			if Rect2(World.seat(int(tape.row), int(tape.slot)) - Vector2(9, 15), Vector2(18, 30)).has_point(point):
				return id
		elif tape.pos.y > front and Rect2(-46, -30, 92, 60).has_point((point - tape.pos).rotated(-tape.rotation)):
			picked = id
			front = tape.pos.y
	return picked


# --- drawing ----------------------------------------------------------------

func _draw() -> void:
	if _model == null:
		return
	if not _model.settings.new_art:
		_draw_legacy()
		return
	_draw_overlays()


func _draw_overlays() -> void:
	draw_arc(World.RETURN, 37, 0, TAU, 40, Color("#e4b885"), 2, true)
	if preview.x >= 0:
		var ghost := Rect2(preview - Vector2(11, 17), Vector2(22, 34))
		draw_rect(ghost, Color(1, 0.88, 0.63, 0.2))
		draw_rect(ghost, CREAM, false, 1.6)
	if selection.has_area():
		draw_rect(selection, Color(1, 0.74, 0.4, 0.1))
		draw_rect(selection, Color("#f8ca89"), false, 1.6)
	for row: int in row_pulses.keys():
		var alpha := 0.35 + float(row_pulses[row]) * 0.65
		draw_rect(World.row_rect(row).grow(-1), Color(1, 0.76, 0.35, alpha), false, 2.4)
	for id in _model.tapes.size():
		var tape := _model.tapes[id]
		var combo := int(tape.combo)
		var flagged: bool = selected.has(id) \
			or (highlight_combo == combo and int(tape.row) < 0) \
			or (highlight_defects and tape.defect != "") \
			or (highlight_wrong and int(tape.row) >= 0 and int(tape.row) % 32 != combo)
		if not flagged:
			continue
		if int(tape.row) >= 0:
			var seat := World.seat(int(tape.row), int(tape.slot))
			draw_rect(Rect2(seat - Vector2(7, 15), Vector2(14, 30)), Color("#ffdb83"), false, 2)
		elif not held.has(id) and not _model.tray.has(id) and not animations.has(id):
			draw_set_transform(tape.pos, tape.rotation)
			draw_rect(Rect2(-46, -30, 92, 60), Color("#ffdb83"), false, 2)
			draw_set_transform(Vector2.ZERO)
	if guide >= 0:
		for row in 64:
			if row % 32 == guide:
				draw_rect(World.row_rect(row).grow(-1), Color(1, 0.76, 0.35, 0.9), false, 2)


## Cabinet names, counters and check targets drawn at a fixed pixel size so they stay
## crisp when the table is zoomed out.
func draw_screen_labels(canvas: Node2D) -> void:
	if _model == null or not _model.settings.new_art or table == null or not is_visible_in_tree():
		return
	var font := ThemeDB.fallback_font
	for unit in 16:
		var corner: Vector2 = table.project(World.cabinet_pos(unit), 20.0)
		var occupied := 0
		for row in range(unit * 4, unit * 4 + 4):
			occupied += 8 - _model.rows[row].count(-1)
		var baseline := corner + Vector2(2, -6)
		_shadowed(canvas, font, baseline, World.NAMES[unit % 8], 13, Color(0.99, 0.92, 0.80, 0.95))
		var text := "%d/32" % occupied
		var right: Vector2 = table.project(World.cabinet_pos(unit) + Vector2(240, 0), 20.0)
		var width := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 12).x
		_shadowed(canvas, font, Vector2(right.x - width - 2, baseline.y), text, 12,
			Color(0.96, 0.84, 0.68, 0.9))
		var check: Vector2 = table.project(World.cabinet_pos(unit) + Vector2(222, 2), 21.0) + Vector2(0, -16)
		canvas.draw_circle(check, 8.0, Color(0.16, 0.1, 0.08, 0.78))
		canvas.draw_arc(check, 8.0, 0, TAU, 16, Color(0.85, 0.62, 0.38), 1.2, true)
		canvas.draw_string(font, check + Vector2(-4, 5), "✓",
			1, -1, 11, Color("#fff3cd") if _model.awarded_cabinets.has(unit) else Color("#c9a074"))


func _shadowed(canvas: Node2D, font: Font, at: Vector2, text: String, size: int, color: Color) -> void:
	canvas.draw_string(font, at + Vector2(0, 1), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size,
		Color(0.1, 0.05, 0.03, 0.55))
	canvas.draw_string(font, at, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, color)


# --- legacy flat renderer (Settings > Workbench art, off) --------------------

func _draw_legacy() -> void:
	_draw_table()
	for unit in 16:
		_draw_cabinet(unit)
	for id in _model.tapes.size():
		var tape := _model.tapes[id]
		if not held.has(id) and not animations.has(id) and int(tape.row) >= 0:
			_draw_tape(id, World.seat(int(tape.row), int(tape.slot)), 0, 2)
	for id: int in animations:
		var animation: Dictionary = animations[id]
		if animation.filing:
			_draw_animation(id, animation)
	for unit in 16:
		_draw_shelf_lips(unit)
	for id: int in loose_order:
		var tape := _model.tapes[id]
		if int(tape.row) >= 0 or _model.tray.has(id) or held.has(id) or animations.has(id):
			continue
		var wobble := sin(PI * hover_time / 0.22) if id == hover_id else 0.0
		_draw_tape(id, tape.pos + Vector2(1.6, 1.2) * wobble, tape.rotation + 0.018 * wobble)
	for id: int in animations:
		if not animations[id].filing:
			_draw_animation(id, animations[id])
	if preview.x >= 0:
		var ghost := Rect2(preview - Vector2(11, 17), Vector2(22, 34))
		draw_rect(ghost, Color(1, 0.88, 0.63, 0.23))
		draw_rect(ghost, CREAM, false, 2)
	if selection.has_area():
		draw_rect(selection, Color(1, 0.74, 0.4, 0.11))
		draw_rect(selection, Color("#f8ca89"), false, 2)
	for id in held:
		_draw_tape(id, held_positions[id], _model.tapes[id].rotation)


func _draw_table() -> void:
	draw_rect(Rect2(Vector2.ZERO, World.SIZE), Color("#714326"))
	var tile := World.SIZE / 2.0
	for y in 2:
		for x in 2:
			# Mirror across the joints so the grain runs across the whole table.
			draw_set_transform(Vector2(x * 2, y * 2) * tile, 0.0, Vector2(1 - 2 * x, 1 - 2 * y))
			draw_texture_rect(WOOD, Rect2(Vector2.ZERO, tile), false, Color(1.15, 1.03, 0.94))
	draw_set_transform(Vector2.ZERO)
	draw_texture_rect_region(RIM, Rect2(0, 1780, 2800, 49),
		Rect2(40, 303, 2093, 143), Color(1.00, 0.91, 0.80))
	draw_texture_rect(POOL, Rect2(1980, 370, 760, 570), false, Color(1, 0.9, 0.76, 0.32))
	draw_texture_rect(SHADOW, Rect2(2259, 555, 121, 58), false, Color(1, 1, 1, 0.48))
	draw_texture_rect_region(LAMP, World.LAMP, Rect2(181, 69, 911, 1095))
	draw_texture_rect(HALO, Rect2(2267, 456, 156, 156), false, Color(1, 1, 1, 0.34))
	draw_rect(Rect2(Vector2.ZERO, World.SIZE), Color("#a3653b"), false, 9)
	_draw_cutting_mat()
	_atlas("prop-radio", Rect2(2620, 205, 135, 90))
	_atlas("prop-plant", Rect2(2485, 1596, 110, 128))
	_atlas("prop-books", Rect2(479, 1591, 153, 117))
	draw_arc(World.RETURN, 37, 0, TAU, 40, Color("#e4b885"), 2, true)
	_text(World.RETURN + Vector2(-34, 62), "RETURN", 17)


func _draw_cutting_mat() -> void:
	var mat := World.BENCH
	draw_texture_rect(SHADOW, mat.grow(7), false, Color(1, 1, 1, 0.4))
	draw_style_box(_frame(Color("#455847"), Color("#a2a37a"), 12, 3), mat)
	var inner := mat.grow(-13)
	for x in range(0, int(inner.size.x), 24):
		draw_line(inner.position + Vector2(x, 0), Vector2(inner.position.x + x, inner.end.y),
			Color(0.9, 0.86, 0.61, 0.16))
	for y in range(0, int(inner.size.y), 24):
		draw_line(inner.position + Vector2(0, y), Vector2(inner.end.x, inner.position.y + y),
			Color(0.9, 0.86, 0.61, 0.16))
	draw_rect(inner, Color(0.83, 0.8, 0.59, 0.48), false, 1.0)
	_text(mat.position + Vector2(23, 34), "REPAIR BENCH", 16)
	for i in 3:
		draw_set_transform(mat.position + Vector2(99 + 74 * i, 119), -0.96 + i * 0.39)
		var tool: String = ["tool-pencil", "tool-tweezers", "tool-marker"][i]
		_atlas(tool, Rect2(-17, -63, 32, 126))
	draw_set_transform(Vector2.ZERO)


func _draw_cabinet(unit: int) -> void:
	var point := World.cabinet_pos(unit)
	var rect := Rect2(point, World.CABINET)
	_draw_rack_body(unit, point, rect)
	for row in range(unit * 4, unit * 4 + 4):
		var at := World.seat(row, 0)
		_atlas("chip-%d" % (row % 32), Rect2(at + Vector2(-40, -14), Vector2(28, 28)))


func _draw_rack_body(unit: int, point: Vector2, rect: Rect2) -> void:
	draw_texture_rect(SHADOW, Rect2(point - Vector2(7, 2), rect.size + Vector2(16, 15)), false,
		Color(1, 1, 1, 0.53))
	draw_style_box(_frame(Color("#815133"), Color("#4e2a1d"), 8, 2), rect)
	draw_texture_rect_region(WOOD, Rect2(point + Vector2(4, 4), Vector2(232, 169)),
		Rect2(106, 218, 810, 330), Color(1.16, 1.01, 0.88))
	draw_line(point + Vector2(8, 6), point + Vector2(231, 6), Color("#e7b989"), 2)
	draw_line(point + Vector2(6, 8), point + Vector2(6, 170), Color("#d6a477"), 2)
	draw_line(point + Vector2(234, 8), point + Vector2(234, 170), Color("#6c3e27"), 3)
	draw_rect(Rect2(point + Vector2(6, 170), Vector2(228, 10)), Color("#53301f"))
	draw_texture_rect_region(WOOD, Rect2(point + Vector2(9, 172), Vector2(222, 6)),
		Rect2(135, 653, 850, 25), Color(0.91, 0.72, 0.61))
	draw_rect(Rect2(point + Vector2(11, 170), Vector2(218, 2)), Color("#c99061"))
	_text(point + Vector2(13, 21), World.NAMES[unit % 8], 12, Color("#f7dfb4"))
	var occupied := 0
	for row in range(unit * 4, unit * 4 + 4):
		var seat := World.seat(row, 0)
		var channel := Rect2(Vector2(point.x + 37, seat.y - 17), Vector2(192, 31))
		draw_rect(channel, Color("#42271e"))
		draw_texture_rect_region(WOOD, channel, Rect2(440, 293 + (row % 4) * 50, 620, 105),
			Color(0.66, 0.54, 0.48))
		draw_rect(Rect2(channel.position, Vector2(channel.size.x, 4)), Color("#402319"))
		draw_rect(Rect2(channel.position + Vector2(0, 5), Vector2(4, 25)), Color("#593526"))
		for slot in 7:
			var at := seat + Vector2(slot * 24 + 12, -12)
			draw_rect(Rect2(at, Vector2(2, 28)), Color("#a57450"))
			draw_rect(Rect2(at + Vector2(2, 1), Vector2(2, 28)), Color("#59372a"))
		occupied += 8 - _model.rows[row].count(-1)
	if occupied > 0:
		_text(point + Vector2(168, 21), "%d/32" % occupied, 12, Color("#efcda4"))


func _draw_shelf_lips(unit: int) -> void:
	var point := World.cabinet_pos(unit)
	for row in range(unit * 4, unit * 4 + 4):
		var seat := World.seat(row, 0)
		var lip := Rect2(Vector2(point.x + 35, seat.y + 11), Vector2(196, 7))
		draw_rect(lip, Color("#77452b"))
		draw_texture_rect_region(WOOD, lip.grow(-0.5), Rect2(127, 504, 890, 33),
			Color(1.23, 1.06, 0.93))
		draw_line(lip.position, lip.position + Vector2(lip.size.x, 0), Color("#e9b487"), 1.4, true)


func _frame(fill: Color, edge: Color, radius: int, width: int) -> StyleBoxFlat:
	var key := [fill, edge, radius, width]
	if not frame_styles.has(key):
		var style := StyleBoxFlat.new()
		style.bg_color = fill
		style.border_color = edge
		style.set_corner_radius_all(radius)
		style.set_border_width_all(width)
		frame_styles[key] = style
	return frame_styles[key]


func _draw_animation(id: int, animation: Dictionary) -> void:
	var t := clampf(animation.time / animation.duration, 0.0, 1.0)
	var point: Vector2 = animation.from.lerp(animation.to, smoothstep(0.0, 1.0, t))
	if animation.filing:
		var turn := smoothstep(0.18, 0.78, t)
		var pose := 0 if t < 0.18 else (2 if t >= 0.78 else 1)
		_draw_tape(id, point, lerpf(_model.tapes[id].rotation, 0.0, minf(1.0, t * 3.8)), pose, turn)
	else:
		_draw_tape(id, point - Vector2(0, sin(t * PI) * 38), lerpf(-0.2, _model.tapes[id].rotation, t))


func _draw_tape(id: int, point: Vector2, angle: float, pose: int = 0, turn: float = 0.0) -> void:
	var tape := _model.tapes[id]
	var combo: int = tape.combo
	var shape: Vector2 = [Vector2(104, 72), Vector2(82, 89), Vector2(16, 28)][pose]
	if pose == 1:
		shape = Vector2(104, 72).lerp(Vector2(16, 28), turn)
	var rect := Rect2(-shape * 0.5, shape)
	draw_set_transform(point, angle)
	var frame := 0 if pose == 0 else (CassetteArt.LAST_POSE if pose == 2 else clampi(roundi(turn * 5.0), 1, 4))
	draw_texture_rect_region(CassetteArt.TEXTURE, rect, CassetteArt.region(combo, frame))
	if pose == 0 and tape.defect != "":
		_atlas("defect-" + tape.defect, Rect2(-46, -30, 92, 60))
	if selected.has(id) or (highlight_combo == combo and pose == 0) \
			or (highlight_defects and tape.defect != "" and pose == 0) \
			or (highlight_wrong and int(tape.row) >= 0 and int(tape.row) % 32 != combo):
		draw_rect(rect.grow(3), Color("#ffdb83"), false, 3)
	draw_set_transform(Vector2.ZERO)


func _atlas(key: String, rect: Rect2) -> void:
	draw_texture_rect_region(ATLAS, rect, FRAMES[key])


func _text(at: Vector2, value: String, font_size: int, color: Color = CREAM) -> void:
	draw_string(ThemeDB.fallback_font, at, value, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size, color)
