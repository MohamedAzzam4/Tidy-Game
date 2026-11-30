extends SceneTree

const Game := preload("res://game.gd")
const World := preload("res://world.gd")
var failures := 0

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	for seed_value in [1, 123, 161, 0, 4294967295]:
		_test_world(seed_value)
	var game := preload("res://main.tscn").instantiate() as Game
	root.add_child(game)
	await process_frame
	if "--snapshot" in OS.get_cmdline_user_args():
		game.toast.hide()
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("res://.godot/board-preview.png")
	game._fit()
	if "--snapshot" in OS.get_cmdline_user_args():
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("res://.godot/full-table-preview.png")
	_check(game.board.tape_at(game.model.tapes[0].pos) >= 0, "Visible tape is selectable")
	await _test_drag(game)
	_test_model()
	_test_finish()
	await _test_repairs(game)
	game.queue_free()
	await process_frame
	if failures == 0:
		print("PASS: seeded boards, drag and cancel, misfiles, tray, saves, milestones, and three repairs")
	quit(int(failures > 0))

func _test_world(seed_value: int) -> void:
	var world := World.new()
	world.generate(seed_value)
	_check(world.tapes.size() >= 405, "Minimum population for seed %d" % seed_value)
	_check(world.rows.size() == 64, "Two rows for each of 32 groups")
	var population := {}
	var center_count := 0
	for tape in world.tapes:
		population[tape.combo] = population.get(tape.combo, 0) + 1
		var point: Vector2 = tape.pos
		if Rect2(700, 620, 1400, 900).has_point(point):
			center_count += 1
		for unit in 16:
			_check(not Rect2(World.cabinet_pos(unit), World.CABINET).has_point(point), "No tape under a cabinet")
	for count: int in population.values():
		_check(count <= 16, "Each group fits its two rows")
	_check(center_count >= 60, "Center stays populated")
	if seed_value == 123:
		var first := world.tapes[0]
		_check(world.tapes.size() == 439 and first.combo == 28 and first.pos.distance_to(Vector2(790.4, 1203.1)) < 0.11 and first.rotation == 0.05,
			"Seed 123 matches the Phaser reference fixture")

func _test_drag(game: Game) -> void:
	var candidate := -1
	for id in game.model.tapes.size():
		var tape := game.model.tapes[id]
		var point: Vector2 = game.board.to_global(tape.pos)
		if not game.model.blocks(tape) and not game._over_hud(point) and game.board.tape_at(tape.pos) == id:
			candidate = id
			break
	_check(candidate >= 0, "A fileable tape is reachable")
	if candidate < 0:
		return
	var tape := game.model.tapes[candidate]
	var grab: Vector2 = game.board.to_global(tape.pos)
	var wrong_row := (int(tape.combo) + 1) % 32
	var target := game.board.to_global(World.seat(wrong_row, 0))
	_button(grab, true)
	_motion(target)
	_check(game.board.held.has(candidate), "Mouse drag picks up the tape")
	_key(KEY_ESCAPE)
	_check(tape.row == -1 and game.board.held.is_empty(), "Escape cancels without mutation")
	_button(grab, true)
	_motion(target)
	_button(target, false)
	_check(tape.row == wrong_row and not game.model.verified(wrong_row), "A wrong row silently accepts a tape")
	await create_timer(0.42).timeout
	if tape.row < 0:
		return
	var seated: Vector2 = game.board.to_global(World.seat(tape.row, tape.slot))
	_button(seated, true, true)
	_button(seated, false)
	_check(game.model.tray.has(candidate) and tape.row == -1, "Double-click lifts the seated tape into the tray")
	var from_tray := game.tray_batch.get_global_rect().get_center()
	var correct: Vector2 = game.board.to_global(World.seat(tape.combo, 0))
	_button(from_tray, true)
	_motion(correct)
	_button(correct, false)
	_check(not game.model.tray.has(candidate) and tape.row == tape.combo, "Tray header batch files into the chosen row")

func _test_model() -> void:
	var model := World.new()
	model.generate(123)
	var fileable: Array[int] = []
	var matches: Array[int] = []
	var damaged := -1
	for id in model.tapes.size():
		var tape := model.tapes[id]
		if model.blocks(tape):
			damaged = id
		else:
			fileable.append(id)
		if tape.combo == 0:
			matches.append(id)
	_check(model.file(damaged, 0, 0) == -1, "Broken tapes cannot be filed")
	for i in 5:
		_check(model.carry(fileable[i]), "Tray accepts five tapes")
	_check(not model.carry(fileable[5]), "Full tray rejects a sixth tape")
	_check(model.file(fileable[0], 0, 4) == 4 and not model.tray.has(fileable[0]), "Filing from tray updates both locations")
	for i in 8:
		model.tapes[matches[i]].defect = ""
		_check(model.file(matches[i], 32, i) == i, "Both matching rows are valid")
	_check(model.verified(32) and not model.complete(), "A completed row does not finish the entire board")
	model.awarded_rows.append(32)
	model.awarded_cabinets.append(8)
	var restored := World.new()
	_check(restored.restore(JSON.parse_string(JSON.stringify(model.save_data()))), "Save can be read")
	_check(restored.tray == model.tray and restored.rows == model.rows and restored.awarded_cabinets == [8], "Save preserves tray, rows, and achievements")
	_check(restored.seed_value == 123 and restored.tapes.size() == 439, "Restore rebuilds the correct seed")

func _test_finish() -> void:
	var world := World.new()
	world.generate(123)
	var population := {}
	for id in world.tapes.size():
		var tape := world.tapes[id]
		tape.defect = ""
		var rank: int = population.get(tape.combo, 0)
		var row: int = tape.combo + (32 if rank >= 8 else 0)
		_check(world.file(id, row, rank % 8) >= 0, "Every group fits in its matching rows")
		population[tape.combo] = rank + 1
	_check(world.complete(), "The fully sorted board wins")
	_check(world.cabinet_verified(0), "Four complete rows complete one cabinet")
	world.take_out(0)
	_check(not world.complete(), "One missing tape prevents the win")

func _test_repairs(game: Game) -> void:
	for kind in ["rewind", "sticker", "paint"]:
		var id := -1
		for candidate in game.model.tapes.size():
			if game.model.tapes[candidate].defect == kind:
				id = candidate
				break
		_check(id >= 0, "Board has a %s repair" % kind)
		if id < 0:
			continue
		game._open_repair(id)
		var repair := game.repair
		if kind == "rewind":
			if "--snapshot" in OS.get_cmdline_user_args():
				await RenderingServer.frame_post_draw
				root.get_texture().get_image().save_png("res://.godot/repair-preview.png")
			var hub := repair._hub()
			repair._press(repair._tool_home(), false)
			repair._move(hub)
			_check(repair.phase == 1, "Pencil snaps into the hub")
			repair._press(hub + Vector2(40, 0), false)
			for i in range(1, 53):
				repair._move(hub + Vector2.from_angle(i * TAU / 24.0) * 40)
			_check(repair.phase == 2, "Winding completes the rewind")
			repair._press(hub, true)
			repair._move(hub + Vector2(110, 0))
		else:
			var patch := repair._patch()
			if kind == "sticker":
				repair._press(repair._tool_home(), false)
				repair._move(patch)
				repair._move(patch + Vector2(98, 0))
				_check(repair.phase == 1, "Tweezers peel the old sticker")
			repair._press(repair._tool_home(), false)
			for i in 18:
				repair._move(patch + Vector2(-10 if i % 2 == 0 else 10, 0))
			if kind == "sticker":
				_check(repair.phase == 2, "The cloth removes residue")
				repair._press(repair._tool_home(), false)
				repair._move(patch)
				repair._press(patch, false)
		await create_timer(0.4).timeout
		_check(not repair.visible and game.model.tapes[id].defect == "" and game.model.tapes[id].pos == World.RETURN,
			"%s returns the same repaired tape" % kind)

func _button(point: Vector2, pressed: bool, double_click: bool = false) -> void:
	var event := InputEventMouseButton.new()
	event.position = point
	event.button_index = MOUSE_BUTTON_LEFT
	event.double_click = double_click
	event.pressed = pressed
	root.push_input(event, true)

func _motion(point: Vector2) -> void:
	var event := InputEventMouseMotion.new()
	event.position = point
	event.button_mask = MOUSE_BUTTON_MASK_LEFT
	root.push_input(event, true)

func _key(key: Key) -> void:
	var event := InputEventKey.new()
	event.keycode = key
	event.pressed = true
	root.push_input(event, true)

func _check(ok: bool, description: String) -> void:
	if not ok:
		failures += 1
		push_error(description)
