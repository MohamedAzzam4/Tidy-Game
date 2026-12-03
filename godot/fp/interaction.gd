extends Node
## Sprint 1 tactile interaction: hover juice, pick/drag with mouse-velocity
## tilt, ghost preview, magnetic snap with a bounce settle, and the HUD camera
## moves (home, zoom, station arrows). TAB toggles between captured-mouse
## crosshair aiming and a visible cursor.

const TAPE_MASK := 2
const EYE := 1.62
const GameData = preload("res://fp/game_data.gd")

# Desk drop zone, mirroring room.gd _sorting_table().
const DESK_C := Vector3(-1.7, 0.0, -1.5)
const DESK_TOP := 0.82
const DESK_HALF := Vector2(1.35, 0.6)
## Repair bench green mat on the right workbench (Sprint 2).
const MAT_C := Vector3(2.75, 0.885, 1.75)
const MAT_HALF := Vector2(0.18, 0.14)

var player: CharacterBody3D
var cam: Camera3D
var manager: Node3D
var audio: Node

var hovered: Node3D = null
var held: Node3D = null
var _hover_tween: Tween
var _drag_dist := 0.6
var _held_yaw := 0.0
var _pick_origin := {}
var _mouse_vel := Vector2.ZERO
var _tilt := Vector2.ZERO
var _ghost: MeshInstance3D
var _ghost_target := {}
var _crosshair: ColorRect
var _transition: Tween
var _station_idx := -1

var _home := {"pos": Vector3(-0.10, 1.56, 0.60), "look": Vector3(-0.95, 1.05, -2.9)}
var _stations := [
	{"name": "Desk", "pos": Vector3(-0.75, 1.35, -0.55), "look": Vector3(-1.8, 0.92, -1.5)},
	{"name": "Shelves", "pos": Vector3(1.7, 1.6, 0.35), "look": Vector3(3.5, 1.45, -1.0)},
	{"name": "Bench", "pos": Vector3(1.55, 1.45, 0.55), "look": Vector3(2.6, 0.95, 1.6)},
]

var bench: Node3D
var _bench_drag := false
var _mat_accum := 0.0
var _mat_last := Vector3.ZERO

func setup(p_player: CharacterBody3D, p_cam: Camera3D, p_manager: Node3D, p_audio: Node, room: Node3D, p_bench: Node3D = null) -> void:
	player = p_player
	cam = p_cam
	manager = p_manager
	audio = p_audio
	bench = p_bench
	# soft ghost: a translucent warm shell one size up from a cassette
	_ghost = MeshInstance3D.new()
	_ghost.name = "SnapGhost"
	_ghost.mesh = MeshLib.box(Vector3(Cassette.W * 1.08, Cassette.H * 1.6, Cassette.D * 1.06))
	var gm := StandardMaterial3D.new()
	gm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	gm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	gm.albedo_color = Color(1.0, 0.78, 0.38, 0.38)
	gm.cull_mode = BaseMaterial3D.CULL_DISABLED
	_ghost.material_override = gm
	_ghost.visible = false
	room.add_child(_ghost)
	# tiny crosshair for captured-mouse aiming
	var layer := CanvasLayer.new()
	layer.layer = 6
	room.add_child(layer)
	_crosshair = ColorRect.new()
	_crosshair.color = Color(0.98, 0.94, 0.82, 0.9)
	_crosshair.size = Vector2(5, 5)
	_crosshair.position = room.get_viewport().get_visible_rect().size * 0.5 - Vector2(2.5, 2.5)
	_crosshair.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(_crosshair)
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	_crosshair.visible = true

# ---------------------------------------------------------------------- input
func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and event.keycode == KEY_TAB:
		var captured: bool = Input.mouse_mode == Input.MOUSE_MODE_CAPTURED
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if captured else Input.MOUSE_MODE_CAPTURED
		_crosshair.visible = not captured
		return
	if event is InputEventMouseMotion:
		_mouse_vel = event.relative
		return
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			if held == null and hovered != null:
				_pick(hovered)
			elif held == null and bench != null and bench.busy() and bench.active_tool != "":
				_bench_drag = true
				_mat_accum = 0.0
				_mat_last = _mat_point()
		elif held != null:
			_release()
		elif _bench_drag:
			_bench_drag = false
			bench.set_tool(bench.active_tool)  # reset the gesture anchor

func _aim_ray() -> Array:
	if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		return [cam.global_position, -cam.global_transform.basis.z]
	var mp: Vector2 = cam.get_viewport().get_mouse_position()
	return [cam.project_ray_origin(mp), cam.project_ray_normal(mp)]

func _raycast_tape() -> Node3D:
	var ray := _aim_ray()
	var q := PhysicsRayQueryParameters3D.create(ray[0], ray[0] + ray[1] * 4.0)
	q.collision_mask = TAPE_MASK
	var hit := cam.get_world_3d().direct_space_state.intersect_ray(q)
	if hit.is_empty():
		return null
	var body: Node = hit["collider"]
	var tape: Node = body.get_parent() if body != null else null
	if manager.is_gameplay(tape):
		return tape
	return null

# ---------------------------------------------------------------------- hover
func _process(delta: float) -> void:
	_mouse_vel = _mouse_vel.lerp(Vector2.ZERO, minf(1.0, delta * 10.0))
	if held != null:
		_drag(delta)
		return
	if _bench_drag and bench != null and bench.busy():
		_route_bench_drag()
		return
	var hit := _raycast_tape()
	if hit != hovered:
		_set_hover(hit)

## Pointer ray against the mat plane.
func _mat_point() -> Vector3:
	var ray := _aim_ray()
	if absf(ray[1].y) < 0.001:
		return _mat_last
	var t: float = (MAT_C.y - ray[0].y) / ray[1].y
	if t < 0.0:
		return _mat_last
	return ray[0] + ray[1] * t

## Feed the active tool's gesture from pointer motion on the mat plane.
func _route_bench_drag() -> void:
	var p := _mat_point()
	var speed: float = clampf(_mouse_vel.length() / 500.0, 0.2, 1.0)
	match bench.active_tool:
		"pencil":
			var ang := atan2(p.z - MAT_C.z, p.x - MAT_C.x)
			bench.pencil_drag(ang, speed)
		"tweezers":
			bench.tweezers_drag(p.distance_to(_mat_last))
		"marker":
			_mat_accum += p.distance_to(_mat_last)
			if _mat_accum >= 0.06:
				_mat_accum = 0.0
				bench.marker_brush()
	_mat_last = p

func _set_hover(tape: Node3D) -> void:
	if hovered != null and is_instance_valid(hovered) and hovered != held:
		_juice(hovered, false)
	hovered = tape
	if hovered != null:
		_juice(hovered, true)

## Hover juice: lift +1.5 cm and scale to 1.05x in 0.08 s (TRANS_QUAD).
func _juice(tape: Node3D, on: bool) -> void:
	if _hover_tween != null and _hover_tween.is_valid():
		_hover_tween.kill()
	var rest: Transform3D = tape.get_meta("rest_transform", tape.transform)
	_hover_tween = tape.create_tween()
	_hover_tween.set_parallel(true)
	if on:
		_hover_tween.tween_property(tape, "position", rest.origin + Vector3(0, 0.015, 0), 0.08)\
			.set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		_hover_tween.tween_property(tape, "scale", Vector3(1.05, 1.05, 1.05), 0.08)\
			.set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	else:
		_hover_tween.tween_property(tape, "position", rest.origin, 0.08)\
			.set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		_hover_tween.tween_property(tape, "scale", Vector3.ONE, 0.08)\
			.set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)

# ------------------------------------------------------------------- pick/drag
func _pick(tape: Node3D) -> void:
	if tape.tape_state == GameData.State.REPAIR:
		go_home()
	held = tape
	hovered = null
	_pick_origin = {}
	if tape.has_meta("row"):
		_pick_origin = {"row": tape.get_meta("row"), "slot": tape.get_meta("slot")}
	manager.detach(tape)
	tape.tape_state = GameData.State.HELD
	tape.set_pickable(false)
	if _hover_tween != null and _hover_tween.is_valid():
		_hover_tween.kill()
	tape.scale = Vector3.ONE
	_drag_dist = cam.global_position.distance_to(tape.global_position)
	_held_yaw = tape.global_transform.basis.get_euler().y
	audio.play_pick()

func _drag(delta: float) -> void:
	var ray := _aim_ray()
	var target: Vector3 = ray[0] + ray[1] * _drag_dist
	target.y = maxf(target.y, 0.30)
	held.global_position = held.global_position.lerp(target, minf(1.0, delta * 16.0))
	# subtle mouse-velocity tilt / inertia
	_tilt = _tilt.lerp(Vector2(
		clampf(-_mouse_vel.x * 0.006, -0.35, 0.35),
		clampf(_mouse_vel.y * 0.006, -0.30, 0.30)), minf(1.0, delta * 8.0))
	var base := Basis(Vector3.UP, _held_yaw)
	held.global_transform.basis = base * Basis(Vector3.RIGHT, _tilt.y) * Basis(Vector3.FORWARD, _tilt.x)
	_update_ghost(target)

func _over_mat(p: Vector3) -> bool:
	return absf(p.x - MAT_C.x) < MAT_HALF.x and absf(p.z - MAT_C.z) < MAT_HALF.y \
		and p.y < 1.3

func _update_ghost(target: Vector3) -> void:
	_ghost_target = {}
	if held.defect_type != "none" and _over_mat(target):
		var rest := Transform3D(Basis(Vector3.UP, 0.15), MAT_C + Vector3(0, Cassette.H * 0.5 + 0.001, 0))
		_ghost.global_transform = rest
		_ghost.visible = true
		_ghost_target = {"kind": "bench"}
		return
	var slot_hit: Dictionary = manager.nearest_slot(target)
	if not slot_hit.is_empty():
		var row: Dictionary = manager.rows[slot_hit.row]
		_ghost.global_transform = manager.slot_transform(row, slot_hit.slot)
		_ghost.visible = true
		_ghost_target = {"kind": "slot", "row": slot_hit.row, "slot": slot_hit.slot}
	elif _over_desk(target):
		_ghost.global_transform = Transform3D(Basis(Vector3.UP, _held_yaw), _desk_rest(target))
		_ghost.visible = true
		_ghost_target = {"kind": "desk", "pos": _desk_rest(target)}
	else:
		_ghost.visible = false

func _over_desk(p: Vector3) -> bool:
	return absf(p.x - DESK_C.x) < DESK_HALF.x and absf(p.z - DESK_C.z) < DESK_HALF.y \
		and p.y < 1.6

## Stack heights auto-align: rest on top of any tape whose footprint overlaps.
func _desk_rest(p: Vector3) -> Vector3:
	var top := DESK_TOP
	for t in manager.tapes:
		if t == held or t.tape_state == GameData.State.HELD:
			continue
		var tp: Vector3 = t.global_position
		if absf(tp.x - p.x) < Cassette.W * 0.6 and absf(tp.z - p.z) < Cassette.D * 0.6:
			top = maxf(top, tp.y + Cassette.H * 0.5)
	return Vector3(p.x, top + Cassette.H * 0.5 + 0.001, p.z)

func _release() -> void:
	var tape := held
	held = null
	_ghost.visible = false
	_tilt = Vector2.ZERO
	var target := _ghost_target
	if target.get("kind") == "bench" and tape.defect_type != "none" and bench != null:
		bench.enter(tape)
		_move_camera(bench.CAM_POS, bench.CAM_LOOK)
	elif target.get("kind") == "slot" and tape.defect_type != "none":
		# defective tapes are refused by every shelf row: they must go through
		# the repair bench first. Bounce back home with a soft thud and a warm
		# pulse over the repair mat.
		_bounce_home(tape)
		audio.play_thud()
		_hint_bench()
	elif target.get("kind") == "slot":
		var row: Dictionary = manager.rows[target.row]
		var dest: Transform3D = manager.slot_transform(row, target.slot)
		_settle(tape, dest, func():
			tape.set_pickable(true)
			manager.place(tape, target.row, target.slot)
			audio.play_snap()
			audio.play_clack(row.count))
	elif target.get("kind") == "desk":
		var yaw := snappedf(_held_yaw, PI / 12.0)
		var dest := Transform3D(Basis(Vector3.UP, yaw), target.pos)
		var rest_pos: Vector3 = target.pos
		_settle(tape, dest, func():
			tape.set_pickable(true)
			tape.tape_state = GameData.State.DESK
			tape.set_meta("rest_transform", Transform3D(Basis(Vector3.UP, yaw), rest_pos))
			audio.play_clack(int((rest_pos.y - DESK_TOP) / Cassette.H)))
	else:
		# nowhere valid: back where it came from (its shelf slot if it had one)
		if not _pick_origin.is_empty():
			var row: Dictionary = manager.rows[_pick_origin.row]
			var dest: Transform3D = manager.slot_transform(row, _pick_origin.slot)
			_settle(tape, dest, func():
				tape.set_pickable(true)
				manager.place(tape, _pick_origin.row, _pick_origin.slot))
		else:
			var rest: Transform3D = tape.get_meta("rest_transform", tape.transform)
			_settle(tape, rest, func():
				tape.set_pickable(true)
				tape.tape_state = GameData.State.DESK)

## Magnetic snap: 0.12 s TRANS_BACK / EASE_OUT into place, then a micro-settle.## Send a refused tape back where it came from (its shelf slot or desk rest).
func _bounce_home(tape: Node3D) -> void:
	if not _pick_origin.is_empty():
		var row: Dictionary = manager.rows[_pick_origin.row]
		var dest: Transform3D = manager.slot_transform(row, _pick_origin.slot)
		_settle(tape, dest, func():
			tape.set_pickable(true)
			manager.place(tape, _pick_origin.row, _pick_origin.slot))
	else:
		var rest: Transform3D = tape.get_meta("rest_transform", tape.transform)
		_settle(tape, rest, func():
			tape.set_pickable(true)
			tape.tape_state = GameData.State.DESK)

## Warm pulsing marker over the repair bench's green mat, nudging the player
## to carry the defective tape there.
func _hint_bench() -> void:
	var marker := MeshInstance3D.new()
	marker.mesh = MeshLib.box(Vector3(0.24, 0.004, 0.18))
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = Color(1.0, 0.72, 0.35, 0.55)
	marker.material_override = mat
	marker.global_position = Vector3(2.75, 0.875, 1.75)
	add_child(marker)
	var tw: Tween = marker.create_tween()
	for i in 3:
		tw.tween_property(marker, "scale", Vector3(1.25, 1.0, 1.25), 0.22)
		tw.tween_property(marker, "scale", Vector3.ONE, 0.22)
	tw.finished.connect(marker.queue_free)

func _settle(tape: Node3D, dest: Transform3D, on_done: Callable) -> void:
	var tw := tape.create_tween()
	tw.tween_property(tape, "global_transform", dest, 0.12)\
		.set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(tape, "position:y", 0.006, 0.05)\
		.set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tw.tween_property(tape, "position:y", 0.0, 0.07)\
		.set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	tw.finished.connect(on_done)

# -------------------------------------------------------------- camera / HUD
func go_home() -> void:
	_station_idx = -1
	_move_camera(_home.pos, _home.look)

func zoom_in() -> void:
	_zoom(-6.0)

func zoom_out() -> void:
	_zoom(6.0)

func _zoom(d: float) -> void:
	var tw := cam.create_tween()
	tw.tween_property(cam, "fov", clampf(cam.fov + d, 40.0, 90.0), 0.2)\
		.set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)

func station_step(dir: int) -> void:
	_station_idx = posmod(_station_idx + dir, _stations.size())
	var st: Dictionary = _stations[_station_idx]
	_move_camera(st.pos, st.look)

## Smooth transition: freeze walking, glide the player + view, unfreeze.
func _move_camera(pos: Vector3, look: Vector3) -> void:
	if _transition != null and _transition.is_valid():
		_transition.kill()
	var dir: Vector3 = (look - pos).normalized()
	var yaw := atan2(-dir.x, -dir.z)
	var pitch := asin(clampf(dir.y, -1.0, 1.0))
	player.freeze(true)
	_transition = player.create_tween()
	_transition.set_parallel(true)
	_transition.tween_property(player, "global_position", pos - Vector3(0, EYE, 0), 0.7)\
		.set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN_OUT)
	_transition.tween_property(player, "rotation:y", yaw, 0.7)\
		.set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN_OUT)
	_transition.tween_property(cam, "rotation:x", pitch, 0.7)\
		.set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN_OUT)
	_transition.chain().tween_callback(func():
		player._pitch = pitch
		player.freeze(false))
