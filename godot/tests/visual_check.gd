extends SceneTree
## Presentation probes: renders the poses that the smoke test only proves numerically.
##
## The smoke suite asserts that tapes move, file and return. This captures the moments in
## between — a hover lift, a tape half-way behind the shelf lip, a full cabinet, and the
## repaired tape in flight — so the 3D presentation can actually be looked at.

const World := preload("res://world.gd")

var game
var failures := 0

func _initialize() -> void:
	call_deferred("_run")


func _run() -> void:
	game = preload("res://main.tscn").instantiate()
	root.add_child(game)
	await process_frame
	await process_frame
	game.toast.hide()

	await _cabinet_view()
	await _hover_view()
	await _insert_view()
	await _return_view()

	game.queue_free()
	await process_frame
	print("VISUAL: %d captures" % 5)
	quit(int(failures > 0))


func _shot(name: String) -> void:
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://.godot/check-%s.png" % name)
	print("  wrote .godot/check-%s.png" % name)


## Fill one cabinet, then frame it close so the shelf lip, dividers and filed spines read.
func _cabinet_view() -> void:
	var model: World = game.model
	var row := 0
	var placed := 0
	for id in model.tapes.size():
		var tape: Dictionary = model.tapes[id]
		if placed >= 8 or tape.row >= 0 or tape.defect != "" or model.tray.has(id):
			continue
		if tape.combo / 4 != 0:
			continue
		if model.file(id, row, placed) >= 0:
			placed += 1
	game.board.repairing = -1
	game.board.sort_loose()
	game.board.sync_all()
	game.board.queue_redraw()
	if placed != 8:
		print("WARN: only %d tapes filed for the close-up" % placed)
	game.zoom_level = 2.0
	var at: Vector2 = World.cabinet_pos(0) + Vector2(120, 92)
	var screen := root.get_visible_rect().size
	game.view_origin = screen * 0.5 - at * game._view_scale()
	game._apply_view()
	await process_frame
	await process_frame
	await _shot("cabinet")

	# Step back out so the rest of the probes see the normal work area.
	game._fit()
	await process_frame


func _hover_view() -> void:
	var board = game.board
	var id := -1
	for candidate in game.model.tapes.size():
		if game.model.tapes[candidate].row < 0 and not game.model.tray.has(candidate):
			id = candidate
			break
	if id < 0:
		failures += 1
		print("FAIL: no loose tape to hover")
		return
	game.zoom_level = 1.7
	var screen := root.get_visible_rect().size
	game.view_origin = screen * 0.5 - game.model.tapes[id].pos * game._view_scale()
	game._apply_view()
	board.hover_id = id
	board.hover_time = 0.11
	board._apply_hover()
	board.hover_time = 0.0
	await process_frame
	await process_frame
	await _shot("hover")
	# Put it back down before the next probe.
	board.hover_id = -1
	board._sync(id)
	game._fit()
	await process_frame


## A tape caught half-way through the insertion turn, right where the lip should hide it.
func _insert_view() -> void:
	var board = game.board
	var model: World = game.model
	var id := -1
	for candidate in model.tapes.size():
		if model.tapes[candidate].row < 0 and model.tapes[candidate].defect == "" and not model.tray.has(candidate):
			id = candidate
			break
	if id < 0:
		failures += 1
		print("FAIL: no tape free for the insert probe")
		return
	var target: Vector2 = World.seat(1, 6)
	game.zoom_level = 2.0
	var screen := root.get_visible_rect().size
	var at: Vector2 = World.cabinet_pos(0) + Vector2(150, 120)
	game.view_origin = screen * 0.5 - at * game._view_scale()
	game._apply_view()
	board.animations.erase(id)
	var pose := {"from": model.tapes[id].pos, "to": target, "time": 0.0,
		"duration": 0.34, "filing": true, "angle": model.tapes[id].rotation}
	pose.time = 0.34 * 0.62
	board._apply_animation(id, pose)
	await process_frame
	await process_frame
	await _shot("insert")

	# Restore the tape so later probes are not confused by a dangling pose.
	board._sync(id)
	game._fit()
	await process_frame


## The repaired tape must be visible on its way back, not popped into place.
func _return_view() -> void:
	var board = game.board
	var model: World = game.model
	var id := -1
	for candidate in model.tapes.size():
		if model.tapes[candidate].row < 0 and not model.tray.has(candidate):
			id = candidate
			break
	if id < 0:
		failures += 1
		print("FAIL: no tape free for the return probe")
		return
	model.tapes[id].pos = World.RETURN
	game.zoom_level = 1.1
	var screen := root.get_visible_rect().size
	game.view_origin = screen * 0.5 - Vector2(World.RETURN.x - 220, World.RETURN.y - 150) * game._view_scale()
	game._apply_view()
	board.animations.erase(id)
	var pose := {"from": World.BENCH.position + Vector2(180, 92), "to": World.RETURN,
		"time": 0.0, "duration": 0.62, "filing": false, "angle": 0.04}
	pose.time = 0.62 * 0.42
	board._apply_animation(id, pose)
	await process_frame
	await process_frame
	await _shot("return")
	board._sync(id)
