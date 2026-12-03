extends Node3D
## TapeManager: the gameplay brain. Registers the top 432 desk tapes as active
## gameplay tapes (the shipped game's count), deals them into balanced
## colour+symbol groups, and hosts TWO matching rows per group in cleared bays
## on the shelving units. Rules, faithful to README.md / config.ts:
##   - sort by BOTH shell colour AND printed symbol
##   - either of a group's two rows is correct
##   - a wrong row is accepted silently; a full correct row chimes
##   - a defective tape is refused by every shelf row (repair bench first)
## Everything derives from one deterministic seed; inspector-set ids win.

signal progress_changed(sorted_count, total_count)
signal row_completed(row_index)
signal defect_rejected(tape)

const GameData = preload("res://fp/game_data.gd")

@export var seed := 20261203

var rng := RandomNumberGenerator.new()
var tapes: Array = []          # registered gameplay tapes (cassette nodes)
var rows: Array = []           # hosted shelf rows (Dictionary per row)
var sorted_count := 0
var audio: Node

# Row placement on the two shelving units (mirrors room.gd geometry).
const RIGHT_X := 3.70
const RIGHT_TAG_X := 3.565
const BACK_X := -3.31
const BACK_TAG_X := -3.225
static var RIGHT_BASIS := Basis(Vector3.FORWARD, PI * 0.5).rotated(Vector3.UP, PI * 0.5)
static var BACK_BASIS := Basis(Vector3.FORWARD, PI * 0.5)

func setup(p_room: Node3D, p_audio: Node) -> void:
	audio = p_audio
	rng.seed = seed
	_register_desk_tapes(p_room)
	_build_rows()
	progress_changed.emit(sorted_count, tapes.size())

func tape_group(tape: Node) -> int:
	return GameData.group_of(tape.color_id, tape.symbol_id)

func is_gameplay(tape: Node) -> bool:
	return tape != null and tape.has_meta("gameplay")

# ---------------------------------------------------------------- registration
func _register_desk_tapes(room: Node3D) -> void:
	var container := _find(room, "DeskTapes")
	if container == null:
		push_warning("TapeManager: DeskTapes container not found")
		return
	# the shipped game deals 432 tapes: register the TOP 432 (the accessible
	# tops of the piles); the rest stay as approved scenery
	var all: Array = []
	for t in container.get_children():
		if t is Node3D and "shell" in t:
			all.append(t)
	all.sort_custom(func(a, b): return a.transform.origin.y > b.transform.origin.y)
	var picked: Array = all.slice(0, mini(GameData.DESK_TAPE_TARGET, all.size()))
	# balanced deal: seeded shuffle, then round-robin into 32 groups so every
	# group stays within its 2x8 capacity and every tape has a home row
	var order: Array = picked.duplicate()
	_shuffle(order)
	for k in order.size():
		var t = order[k]
		var g := k % GameData.GROUPS
		if t.color_id < 0 or t.symbol_id < 0:
			t.color_id = g / GameData.SYMBOL_COUNT
			t.symbol_id = g % GameData.SYMBOL_COUNT
		t.shell = Style.SHELL[GameData.GAME_COLORS[t.color_id]]
		t.set_symbol(t.symbol_id)
		t.tape_state = GameData.State.DESK
		t.set_meta("gameplay", true)
		t.set_meta("counted", false)
		t.set_meta("rest_transform", t.transform)
		tapes.append(t)
	# ~12% spawn defective (Sprint 2 repair bench), seeded
	for t in tapes:
		if rng.randf() < 0.12:
			t.defect_type = ["LOOSE_RIBBON", "TORN_STICKER", "SCUFFED_SHELL"][rng.randi_range(0, 2)]
			t.show_defect(t.defect_type)

func _shuffle(arr: Array) -> void:
	for i in range(arr.size() - 1, 0, -1):
		var j := rng.randi_range(0, i)
		var tmp = arr[i]
		arr[i] = arr[j]
		arr[j] = tmp

func _find(n: Node, want: String) -> Node:
	if n.name == want:
		return n
	for c in n.get_children():
		var hit := _find(c, want)
		if hit != null:
			return hit
	return null

# ------------------------------------------------------------------ shelf rows
func _build_rows() -> void:
	var right: Array = []
	for li in GameData.RIGHT_LEVELS.size():
		for wi in GameData.RIGHT_WINDOWS.size():
			right.append(Vector2i(li, wi))
	var back: Array = []
	for li in GameData.BACK_LEVELS.size():
		for wi in GameData.BACK_WINDOWS.size():
			back.append(Vector2i(li, wi))
	for g in GameData.GROUPS:
		if g < back.size():
			_add_row(g, "right", right[g])
			_add_row(g, "back", back[g])
		else:
			_add_row(g, "right", right[g])
			_add_row(g, "right", right[g + 8])

func _add_row(g: int, unit: String, lay: Vector2i) -> void:
	var row := {
		"index": rows.size(),
		"group": g,
		"color_id": g / GameData.SYMBOL_COUNT,
		"symbol_id": g % GameData.SYMBOL_COUNT,
		"unit": unit,
		"slots": [null, null, null, null, null, null, null, null],
		"count": 0,
		"correct": 0,
	}
	if unit == "right":
		row.y = GameData.RIGHT_LEVELS[lay.x] + 0.026 + Cassette.W * 0.5
		row.z0 = GameData.RIGHT_WINDOWS[lay.y]
	else:
		row.y = GameData.BACK_LEVELS[lay.x] + 0.026 + Cassette.W * 0.5
		row.z0 = GameData.BACK_WINDOWS[lay.y]
	rows.append(row)
	_add_row_tag(row)

func row_basis(row: Dictionary) -> Basis:
	return RIGHT_BASIS if row.unit == "right" else BACK_BASIS

func slot_position(row: Dictionary, slot: int) -> Vector3:
	var x: float = RIGHT_X if row.unit == "right" else BACK_X
	return Vector3(x, row.y, row.z0 + slot * GameData.SLOT_PITCH)

func slot_transform(row: Dictionary, slot: int) -> Transform3D:
	return Transform3D(row_basis(row), slot_position(row, slot))

## Cabinet-style row tag: cream plate with the colour chip + ink symbol,
## standing at the front edge of the board at the row start.
func _add_row_tag(row: Dictionary) -> void:
	var tag := MeshInstance3D.new()
	tag.name = "RowTag%d" % row.index
	tag.mesh = MeshLib.plane(Vector2(0.096, 0.040))
	tag.material_override = Style.toon(Color.WHITE,
		"tag_c%d_s%d.png" % [row.color_id, row.symbol_id], 1.0,
		{"alpha_scissor": true, "outline": 0.0, "emission": 0.25})
	if row.unit == "right":
		tag.position = Vector3(RIGHT_TAG_X, row.y - Cassette.W * 0.32, row.z0 - 0.032)
		tag.rotation_degrees = Vector3(0, -90, 0)
	else:
		tag.position = Vector3(BACK_TAG_X, row.y - Cassette.W * 0.32, row.z0 - 0.032)
		tag.rotation_degrees = Vector3(0, 90, 0)
	add_child(tag)

## Nearest free slot to a world point, or {} when nothing is close enough.
func nearest_slot(point: Vector3, max_dist := 0.12) -> Dictionary:
	var best := {}
	var best_d := max_dist
	for row in rows:
		if absf(point.y - row.y) > 0.30:
			continue
		for s in GameData.SLOTS_PER_ROW:
			if row.slots[s] != null:
				continue
			var d := slot_position(row, s).distance_to(point)
			if d < best_d:
				best_d = d
				best = {"row": row.index, "slot": s}
	return best

# -------------------------------------------------------------------- placing
## Register a tape into a row slot (visual motion lives in interaction.gd).
## Returns 0 = placed, 1 = defective refused (repair bench first), 2 = row full.
func place(tape: Node, row_idx: int, slot: int) -> int:
	if tape.defect_type != "none":
		defect_rejected.emit(tape)
		return 1
	var row: Dictionary = rows[row_idx]
	if slot < 0 or slot >= GameData.SLOTS_PER_ROW:
		return 2
	if row.slots[slot] != null:
		slot = -1
		for s in GameData.SLOTS_PER_ROW:
			if row.slots[s] == null:
				slot = s
				break
		if slot < 0:
			return 2
	row.slots[slot] = tape
	row.count += 1
	tape.tape_state = GameData.State.SHELF
	tape.set_meta("row", row_idx)
	tape.set_meta("slot", slot)
	tape.set_meta("rest_transform", slot_transform(row, slot))
	if tape_group(tape) == row.group:
		row.correct += 1
		if not tape.get_meta("counted", false):
			tape.set_meta("counted", true)
			sorted_count += 1
			progress_changed.emit(sorted_count, tapes.size())
	if row.count == GameData.SLOTS_PER_ROW and row.correct == GameData.SLOTS_PER_ROW:
		row_completed.emit(row_idx)
	return 0

## Free the tape's slot (when it is picked back up). Progress is reversible.
func detach(tape: Node) -> void:
	if not tape.has_meta("row"):
		return
	var row: Dictionary = rows[tape.get_meta("row")]
	var slot: int = tape.get_meta("slot")
	if slot >= 0 and slot < GameData.SLOTS_PER_ROW and row.slots[slot] == tape:
		row.slots[slot] = null
		row.count -= 1
		if tape_group(tape) == row.group:
			row.correct -= 1
		if tape.get_meta("counted", false):
			tape.set_meta("counted", false)
			sorted_count -= 1
			progress_changed.emit(sorted_count, tapes.size())
	tape.remove_meta("row")
	tape.remove_meta("slot")

## Celebratory ripple bounce across a completed row, staggered tape by tape.
func ripple(row_idx: int) -> void:
	var row: Dictionary = rows[row_idx]
	for s in GameData.SLOTS_PER_ROW:
		var tape = row.slots[s]
		if tape == null:
			continue
		var base_y: float = row.y
		var tw: Tween = tape.create_tween()
		tw.tween_interval(s * 0.045)
		tw.tween_property(tape, "global_position:y", base_y + 0.022, 0.09)\
			.set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		tw.tween_property(tape, "global_position:y", base_y, 0.12)\
			.set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

## Briefly pulse the first free slot of a tape's two home rows (Slot Guide).
func pulse_group_rows(tape: Node) -> void:
	if tape == null:
		return
	var g := tape_group(tape)
	for row in rows:
		if row.group != g:
			continue
		for s in GameData.SLOTS_PER_ROW:
			if row.slots[s] == null:
				var marker := MeshInstance3D.new()
				marker.mesh = MeshLib.box(Vector3(Cassette.W, Cassette.H * 2.0, Cassette.D))
				var mat := StandardMaterial3D.new()
				mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
				mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
				mat.albedo_color = Color(1.0, 0.8, 0.4, 0.5)
				marker.material_override = mat
				marker.global_transform = Transform3D(row_basis(row), slot_position(row, s))
				add_child(marker)
				var tw: Tween = marker.create_tween()
				tw.tween_property(marker, "scale", Vector3(1.15, 1.15, 1.15), 0.18)
				tw.tween_property(marker, "scale", Vector3.ONE, 0.18)
				tw.tween_interval(0.4)
				tw.finished.connect(marker.queue_free)
				break
