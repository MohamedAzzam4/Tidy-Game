extends Node
## Pooled cozy SFX for Sprint 1. All four sounds are synthesized offline by
## fp/tools/gen_sfx.py (pure stdlib) into fp/sfx/, so nothing needs internet.
## A small pool of players keeps rapid stacking rich and never cuts off.

const SFX := {
	"pick": "res://fp/sfx/tape_pick.wav",
	"clack": "res://fp/sfx/tape_clack.wav",
	"snap": "res://fp/sfx/shelf_snap.wav",
	"chime": "res://fp/sfx/row_chime.wav",
	"wind": "res://fp/sfx/pencil_wind.wav",
	"peel": "res://fp/sfx/sticker_peel.wav",
	"press": "res://fp/sfx/sticker_press.wav",
	"stroke": "res://fp/sfx/marker_stroke.wav",
	"repaired": "res://fp/sfx/repair_complete.wav",
}
const POOL_SIZE := 8

var _players: Array[AudioStreamPlayer] = []
var _next := 0
var _streams := {}
var play_counts := {"pick": 0, "clack": 0, "snap": 0, "chime": 0, "wind": 0, "peel": 0, "press": 0, "stroke": 0, "repaired": 0}
var rng := RandomNumberGenerator.new()

func _ready() -> void:
	rng.seed = 20261204
	for k in SFX:
		_streams[k] = load(SFX[k])
	for i in POOL_SIZE:
		var p := AudioStreamPlayer.new()
		add_child(p)
		_players.append(p)

func _play(kind: String, pitch := 1.0) -> void:
	if _players.is_empty() or _streams.get(kind) == null:
		return
	var p := _players[_next]
	_next = (_next + 1) % POOL_SIZE
	p.stream = _streams[kind]
	p.pitch_scale = pitch
	p.play()
	play_counts[kind] += 1

func play_pick() -> void:
	_play("pick", rng.randf_range(0.95, 1.05))

## Warm plastic tap; pitch wobbles per hit and rises gently with stack height.
func play_clack(stack_height := 0) -> void:
	_play("clack", rng.randf_range(0.93, 1.07) + mini(stack_height, 12) * 0.015)

## Soft, low-pitched thud for a shelf row refusing a defective tape.
func play_thud() -> void:
	_play("clack", 0.8)

func play_snap() -> void:
	_play("snap", rng.randf_range(0.96, 1.04))

func play_chime() -> void:
	_play("chime")

## Repair bench tools (Sprint 2). speed scales the ratchet pitch.
func play_pencil_wind(speed := 1.0) -> void:
	_play("wind", clampf(0.7 + speed * 0.6, 0.7, 1.6))

func play_sticker_peel() -> void:
	_play("peel", rng.randf_range(0.95, 1.05))

func play_sticker_press() -> void:
	_play("press", rng.randf_range(0.96, 1.04))

func play_marker_stroke() -> void:
	_play("stroke", rng.randf_range(0.94, 1.06))

func play_repair_complete() -> void:
	_play("repaired")
