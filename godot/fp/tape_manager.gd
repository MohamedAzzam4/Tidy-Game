extends Node3D
## TapeManager: the Sprint 1 gameplay brain. Registers the desk tapes as active
## gameplay tapes, hosts labelled target rows on the right shelving unit, owns
## the sorting rules from the shipped 2D game (README.md / config.ts):
##   - sort by BOTH shell colour AND printed symbol
##   - every group owns TWO identical matching rows; either is correct
##   - a wrong row is accepted silently; a full correct row chimes
## Everything is derived from one deterministic seed; any cassette whose
## color_id / symbol_id was set by hand in the inspector keeps that value.

signal progress_changed(sorted_count, total_count)
signal row_completed(row_index)

const GameData = preload("res://fp/game_data.gd")

@export var seed := 20261203

var rng := RandomNumberGenerator.new()
var tapes: Array = []          # registered gameplay tapes (cassette nodes)
var rows: Array = []           # hosted shelf rows (Dictionary per row)
var sorted_count := 0
var audio: Node

var _hosted_symbol: Array = [] # color_id -> the one symbol hosted on the shelves
var _shell_ids := {}           # palette hex -> color_id

# Right shelving unit geometry, mirroring room.gd _shelves(). Gameplay rows
# stand 10 cm in front of the decorative tape runs, on the same boards, so the
# approved shelf fill is untouched and dropped tapes stay visible and pickable.
const SHELF_X := 3.60
const LEVELS: Array[float] = [0.06, 0.44, 0.82, 1.20, 1.58, 1.96]
const ROW_Z: Array[float] = [-2.02, -1.25, -0.48, 0.29]
const SLOT_PITCH := 0.0135

static func stand_basis() -> Basis:
	return Basis(Vector3.FORWARD, PI * 0.5).rotated(Vector3.UP, PI * 0.5)

func setup(p_room: Node3D, p_audio: Node) -> void:
	audio = p_audio
	rng.seed = seed
	for c in GameData.COLOR_COUNT:
		_hosted_symbol.append(rng.randi_range(0, GameData.SYMBOL_COUNT - 1))
	for i in Style.SHELL.size():
		_shell_ids[Style.SHELL[i].to_html()] = i
	_register_desk_tapes(p_room)
	_build_rows()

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
	for t in container.get_children():
		if not (t is Node3D and "shell" in t):
			continue
		if t.color_id < 0:
			t.color_id = _shell_ids.get(t.shell.to_html(), 0)
		if t.symbol_id < 0:
			# bias toward the hosted symbol for this colour so most desk tapes
			# have a real home row; the rest file anywhere (silently wrong)
			if rng.randf() < 0.75:
				t.symbol_id = _hosted_symbol[t.color_id]
			else:
				t.symbol_id = rng.randi_range(0, GameData.SYMBOL_COUNT - 1)
		t.tape_state = GameData.State.DESK
		t.set_meta("gameplay", true)
		t.set_meta("counted", false)
		t.set_meta("rest_transform", t.transform)
		t.set_symbol(GameData.SYMBOLS[t.symbol_id])
		tapes.append(t)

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
	# 24 physical rows: 6 boards x 4 z-windows, paired so a group's two rows
	# always sit on different boards (the 2D game puts them in different units)
	var slots_layout: Array = []
	for zi in ROW_Z.size():
		for li in LEVELS.size():
			slots_layout.append(Vector2i(li, zi))
	for c in GameData.COLOR_COUNT:
		var g := GameData.group_of(c, _hosted_symbol[c])
		for pair in 2:
			var lay: Vector2i = slots_layout[c * 2 + pair]
			var row := {
				"index": rows.size(),
				"group": g,
				"color_id": c,
				"symbol_id": _hosted_symbol[c],
				"y": LEVELS[lay.x] + 0.026 + Cassette.W * 0.5,
				"z0": ROW_Z[lay.y],
				"slots": [null, null, null, null, null, null, null, null],
				"count": 0,
				"correct": 0,
			}
			rows.append(row)
			_add_row_chip(row)

func slot_position(row: Dictionary, slot: int) -> Vector3:
	return Vector3(SHELF_X, row.y, row.z0 + slot * SLOT_PITCH)

func slot_transform(row: Dictionary, slot: int) -> Transform3D:
	return Transform3D(stand_basis(), slot_position(row, slot))

## Row label: a colour chip + the printed symbol at the row start, like the
## rack headers in the 2D game. Slight emission so they read in shelf shadow.
func _add_row_chip(row: Dictionary) -> void:
	var y: float = row.y + Cassette.W * 0.10
	var chip := MeshInstance3D.new()
	chip.mesh = MeshLib.plane(Vector2(0.034, 0.026))
	chip.material_override = Style.toon(Style.SHELL[row.color_id], "", 1.0,
		{"outline": 0.0, "emission": 0.35})
	chip.position = Vector3(SHELF_X - 0.062, y, row.z0 - 0.048)
	chip.rotation_degrees = Vector3(0, -90, 0)
	add_child(chip)
	var sym := MeshInstance3D.new()
	sym.mesh = MeshLib.plane(Vector2(0.024, 0.024))
	sym.material_override = Style.toon(Color.WHITE, "symbol_%s.png" % GameData.SYMBOLS[row.symbol_id],
		1.0, {"alpha_scissor": true, "outline": 0.0, "emission": 0.35})
	sym.position = Vector3(SHELF_X - 0.062, y, row.z0 - 0.012)
	sym.rotation_degrees = Vector3(0, -90, 0)
	add_child(sym)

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
## Wrong tapes are silently accepted; completing a full correct row emits
## row_completed. Returns true if the placement counted toward progress.
func place(tape: Node, row_idx: int, slot: int) -> bool:
	var row: Dictionary = rows[row_idx]
	if slot < 0 or slot >= GameData.SLOTS_PER_ROW:
		return false
	if row.slots[slot] != null:
		# find the next free slot in the same row
		slot = -1
		for s in GameData.SLOTS_PER_ROW:
			if row.slots[s] == null:
				slot = s
				break
		if slot < 0:
			return false
	row.slots[slot] = tape
	row.count += 1
	tape.tape_state = GameData.State.SHELF
	tape.set_meta("row", row_idx)
	tape.set_meta("slot", slot)
	tape.set_meta("rest_transform", slot_transform(row, slot))
	var counted_now := false
	if tape_group(tape) == row.group:
		row.correct += 1
		if not tape.get_meta("counted", false):
			tape.set_meta("counted", true)
			sorted_count += 1
			counted_now = true
			progress_changed.emit(sorted_count, tapes.size())
	if row.count == GameData.SLOTS_PER_ROW and row.correct == GameData.SLOTS_PER_ROW:
		row_completed.emit(row_idx)
	return counted_now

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

## Briefly pulse the two row chips of a tape's group (the Slot Guide idea).
func pulse_group_rows(tape: Node) -> void:
	if tape == null:
		return
	var g := tape_group(tape)
	for row in rows:
		if row.group != g:
			continue
		for s in GameData.SLOTS_PER_ROW:
			if row.slots[s] == null:
				var ghost_pos := slot_position(row, s)
				var marker := MeshInstance3D.new()
				marker.mesh = MeshLib.box(Vector3(Cassette.W, Cassette.H * 2.0, Cassette.D))
				var mat := StandardMaterial3D.new()
				mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
				mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
				mat.albedo_color = Color(1.0, 0.8, 0.4, 0.5)
				marker.material_override = mat
				marker.global_transform = Transform3D(stand_basis(), ghost_pos)
				add_child(marker)
				var tw: Tween = marker.create_tween()
				tw.tween_property(marker, "scale", Vector3(1.15, 1.15, 1.15), 0.18)
				tw.tween_property(marker, "scale", Vector3.ONE, 0.18)
				tw.tween_interval(0.4)
				tw.finished.connect(marker.queue_free)
				break
