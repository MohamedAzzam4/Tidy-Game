extends Node
## Pooled cozy SFX for Sprint 1. All four sounds are synthesized offline by
## fp/tools/gen_sfx.py (pure stdlib) into fp/sfx/, so nothing needs internet.
## A small pool of players keeps rapid stacking rich and never cuts off.

const SFX := {
	"pick": "res://fp/sfx/tape_pick.wav",
	"clack": "res://fp/sfx/tape_clack.wav",
	"snap": "res://fp/sfx/shelf_snap.wav",
	"chime": "res://fp/sfx/row_chime.wav",
}
const POOL_SIZE := 8

var _players: Array[AudioStreamPlayer] = []
var _next := 0
var _streams := {}
var play_counts := {"pick": 0, "clack": 0, "snap": 0, "chime": 0}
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
