extends Node3D
## RepairBench: the Sprint 2 repair mini-loop. A defective tape dropped on the
## green mat enters repair mode; the HUD tray tools become active and each
## defect type has its own gesture-driven fix, faithful to README.md:
##   - LOOSE_RIBBON: Pencil - circular drags over the spool hub reel it in
##   - TORN_STICKER: Tweezers - drag the torn sticker off, then press a fresh one
##   - SCUFFED_SHELL: Marker - brush strokes over the scuffs (optional style fix)
## Full repair: golden sparkle + chime, defect cleared, tape can be shelved.

signal repair_started(tape)
signal repair_finished(tape)

const GameData = preload("res://fp/game_data.gd")

const MAT_POS := Vector3(2.75, 0.885, 1.75)
const CAM_POS := Vector3(2.75, 1.55, 1.78)
const CAM_LOOK := Vector3(2.75, 0.87, 1.75)
## Gestures needed per defect (tunable game feel).
const WIND_NEEDED := 3.0      # radians of circular dragging
const PEEL_NEEDED := 0.35     # drag distance on the mat plane (metres)
const STROKES_NEEDED := 3     # marker brush strokes

var manager: Node3D
var audio: Node

var tape: Node3D = null        # the tape on the mat, null = bench free
var active_tool := ""
var _wind := 0.0
var _peel := 0.0
var _strokes := 0
var _sticker_pressed := false
var _last_angle := 0.0
var _have_angle := false

func setup(p_manager: Node3D, p_audio: Node) -> void:
	manager = p_manager
	audio = p_audio

func busy() -> bool:
	return tape != null

## Drop a defective tape on the mat: lay it flat, face up, state REPAIR.
func enter(t: Node3D) -> void:
	if tape != null or t == null:
		return
	tape = t
	_wind = 0.0
	_peel = 0.0
	_strokes = 0
	_sticker_pressed = false
	_have_angle = false
	t.tape_state = GameData.State.REPAIR
	t.set_pickable(false)
	var rest := Transform3D(Basis(Vector3.UP, 0.15), MAT_POS + Vector3(0, Cassette.H * 0.5 + 0.001, 0))
	t.set_meta("rest_transform", rest)
	var tw: Tween = t.create_tween()
	tw.tween_property(t, "global_transform", rest, 0.25)\
		.set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	repair_started.emit(t)

## Which tools the current tape actually needs (marker is always optional).
func needed_tools() -> Array:
	if tape == null:
		return []
	match tape.defect_type:
		"LOOSE_RIBBON":
			return ["pencil"]
		"TORN_STICKER":
			return ["tweezers"] if not _sticker_pressed else []
		"SCUFFED_SHELL":
			return ["marker"]
	return []

func set_tool(kind: String) -> void:
	active_tool = kind
	_have_angle = false

## Circular pencil drag over the spool hub: angle is the pointer's angle
## around the tape centre on the mat plane; winding accumulates rotation.
func pencil_drag(angle: float, speed: float) -> void:
	if tape == null or active_tool != "pencil" or tape.defect_type != "LOOSE_RIBBON":
		return
	if _have_angle:
		var d := angle - _last_angle
		while d > PI:
			d -= TAU
		while d < -PI:
			d += TAU
		_wind += absf(d)
		audio.play_pencil_wind(speed)
		_shrink_ribbon()
	_last_angle = angle
	_have_angle = true
	_check_done()

## Tweezers drag: distance pulled on the torn sticker.
func tweezers_drag(dist: float) -> void:
	if tape == null or active_tool != "tweezers" or tape.defect_type != "TORN_STICKER" or _sticker_pressed:
		return
	_peel += dist
	if _peel >= PEEL_NEEDED:
		_finish_peel()
	_check_done()

## Marker brush stroke across a scuff.
func marker_brush() -> void:
	if tape == null or active_tool != "marker" or tape.defect_type != "SCUFFED_SHELL":
		return
	_strokes += 1
	audio.play_marker_stroke()
	_fade_scuffs()
	_check_done()

func progress() -> float:
	if tape == null:
		return 0.0
	match tape.defect_type:
		"LOOSE_RIBBON":
			return clampf(_wind / WIND_NEEDED, 0.0, 1.0)
		"TORN_STICKER":
			return 1.0 if _sticker_pressed else clampf(_peel / PEEL_NEEDED, 0.0, 0.99)
		"SCUFFED_SHELL":
			return clampf(float(_strokes) / STROKES_NEEDED, 0.0, 1.0)
	return 0.0

func _shrink_ribbon() -> void:
	var dv := tape.get_node_or_null("DefectVisual")
	if dv == null:
		return
	var left := clampf(1.0 - _wind / WIND_NEEDED, 0.0, 1.0)
	dv.scale = Vector3(maxf(left, 0.001), 1.0, maxf(left, 0.001))

func _finish_peel() -> void:
	var dv := tape.get_node_or_null("DefectVisual")
	if dv != null:
		dv.visible = false
	_sticker_pressed = true
	audio.play_sticker_peel()
	audio.play_sticker_press()

func _fade_scuffs() -> void:
	var dv := tape.get_node_or_null("DefectVisual")
	if dv == null:
		return
	var a := clampf(1.0 - float(_strokes) / STROKES_NEEDED, 0.0, 1.0)
	for c in dv.get_children():
		if c is MeshInstance3D and c.material_override != null:
			c.material_override.set_shader_parameter("shade_floor", 1.0 - a)

func _check_done() -> void:
	if tape == null:
		return
	match tape.defect_type:
		"LOOSE_RIBBON":
			if _wind < WIND_NEEDED:
				return
		"TORN_STICKER":
			if not _sticker_pressed:
				return
		"SCUFFED_SHELL":
			if _strokes < STROKES_NEEDED:
				return
	_complete()

func _complete() -> void:
	var t := tape
	t.defect_type = "none"
	t.clear_defect()
	audio.play_repair_complete()
	_sparkle(t.global_position + Vector3(0, 0.03, 0))
	# back in hand: the player carries the fixed tape to its shelf row
	t.set_pickable(true)
	tape = null
	active_tool = ""
	repair_finished.emit(t)

## Golden burst over the mat.
func _sparkle(pos: Vector3) -> void:
	for i in 8:
		var s := MeshInstance3D.new()
		s.mesh = MeshLib.box(Vector3(0.012, 0.012, 0.012))
		var mat := StandardMaterial3D.new()
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mat.albedo_color = Color(1.0, 0.85, 0.35)
		s.material_override = mat
		s.global_position = pos
		add_child(s)
		var dir := Vector3(cos(TAU * i / 8.0), 1.2, sin(TAU * i / 8.0)).normalized()
		var tw: Tween = s.create_tween()
		tw.set_parallel(true)
		tw.tween_property(s, "global_position", pos + dir * 0.16, 0.45)\
			.set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		tw.tween_property(s, "scale", Vector3(0.01, 0.01, 0.01), 0.45)
		tw.finished.connect(s.queue_free)
