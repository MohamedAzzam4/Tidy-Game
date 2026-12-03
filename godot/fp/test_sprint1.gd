extends SceneTree
## Sprint 1 automated checks: registration, picking, snapping, rules, SFX.
## Run: godot --headless --path . -s res://fp/test_sprint1.gd

const GameData = preload("res://fp/game_data.gd")

var fails := 0

func check(cond: bool, msg: String) -> void:
	if cond:
		print("PASS ", msg)
	else:
		fails += 1
		print("FAIL ", msg)

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	var scene = load("res://fp/room.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	await process_frame
	await process_frame

	var gp = scene.get_node_or_null("Gameplay")
	check(gp != null, "gameplay layer exists")
	var mgr = gp.manager
	var am = gp.audio
	var inter = gp.inter

	check(mgr.tapes.size() >= 400, "registered %d desk tapes (>= 400)" % mgr.tapes.size())
	check(mgr.rows.size() == 24, "24 hosted shelf rows (12 groups x 2)")

	var ok_rows := true
	for c in GameData.COLOR_COUNT:
		var g: int = GameData.group_of(c, mgr._hosted_symbol[c])
		var n := 0
		for r in mgr.rows:
			if r.group == g:
				n += 1
		if n != 2:
			ok_rows = false
	check(ok_rows, "every colour's hosted group owns exactly two rows")

	for k in ["pick", "clack", "snap", "chime"]:
		check(am._streams.get(k) != null, "sfx stream loads: %s" % k)

	# symbols are printed on the gameplay tapes
	var with_decal := 0
	for t in mgr.tapes:
		if t.get_node_or_null("SymbolDecal") != null:
			with_decal += 1
	check(with_decal == mgr.tapes.size(), "every gameplay tape carries a symbol decal (%d)" % with_decal)

	# pick a tape whose group is hosted
	var tape = null
	for t in mgr.tapes:
		if t.symbol_id == mgr._hosted_symbol[t.color_id]:
			tape = t
			break
	check(tape != null, "found a tape with a hosted group")
	var g: int = mgr.tape_group(tape)
	var row_idx := -1
	for r in mgr.rows:
		if r.group == g:
			row_idx = r.index
			break
	check(row_idx >= 0, "found a hosted row for that group")

	inter._pick(tape)
	check(tape.tape_state == GameData.State.HELD, "picked tape is HELD")
	check(tape.pick_body().collision_layer == 0, "held tape stops blocking raycasts")

	inter.held = null  # end the drag without the release path; place directly
	tape.set_pickable(true)
	var counted: bool = mgr.place(tape, row_idx, 0)
	check(mgr.rows[row_idx].slots[0] == tape, "tape occupies shelf slot 0")
	check(tape.tape_state == GameData.State.SHELF, "placed tape is SHELF")
	check(counted and mgr.sorted_count == 1, "correct placement counts toward progress")

	# wrong placement: silently accepted, no progress, no signal
	var wrong = null
	for t in mgr.tapes:
		if t != tape and mgr.tape_group(t) != g and t.tape_state == GameData.State.DESK:
			wrong = t
			break
	var counted_wrong: bool = mgr.place(wrong, row_idx, 1)
	check(not counted_wrong and mgr.sorted_count == 1, "wrong placement accepted silently (no progress)")
	check(mgr.rows[row_idx].slots[1] == wrong, "wrong tape still occupies its slot")

	# detach frees the slot and reverses progress
	mgr.detach(tape)
	check(mgr.rows[row_idx].slots[0] == null and mgr.sorted_count == 0, "re-picking frees the slot and reverses progress")
	mgr.place(tape, row_idx, 0)

	# complete the row with matching tapes -> chime + completion signal
	var before_chime: int = am.play_counts.chime
	var slot := 2
	for t in mgr.tapes:
		if slot >= GameData.SLOTS_PER_ROW:
			break
		if t.tape_state == GameData.State.DESK and mgr.tape_group(t) == g:
			mgr.place(t, row_idx, slot)
			slot += 1
	# slot 1 holds the wrong tape, so the row is NOT complete-correct yet
	check(am.play_counts.chime == before_chime, "no chime while a wrong tape sits in the row")
	# swap the wrong tape out and finish the row properly
	mgr.detach(wrong)
	var last = null
	for t in mgr.tapes:
		if t.tape_state == GameData.State.DESK and mgr.tape_group(t) == g:
			last = t
			break
	mgr.place(last, row_idx, 1)
	check(am.play_counts.chime == before_chime + 1, "full correct row triggers the chime")
	check(mgr.sorted_count == GameData.SLOTS_PER_ROW, "progress = 8 after the completed row (%d)" % mgr.sorted_count)

	# hover juice (pause the idle raycast loop so it does not clear the hover)
	var hov = null
	for t in mgr.tapes:
		if t.tape_state == GameData.State.DESK:
			hov = t
			break
	inter.set_process(false)
	inter._set_hover(hov)
	await create_timer(0.2).timeout
	check(hov.scale.x > 1.02, "hover tweens the tape toward 1.05x (scale=%.3f)" % hov.scale.x)
	check(absf(hov.position.y - hov.get_meta("rest_transform").origin.y - 0.015) < 0.004,
		"hover lifts the tape +1.5cm (dy=%.4f)" % (hov.position.y - hov.get_meta("rest_transform").origin.y))
	inter._set_hover(null)
	await create_timer(0.2).timeout
	check(hov.scale.x < 1.02, "hover-off returns the tape to 1.0x (scale=%.3f)" % hov.scale.x)
	inter.set_process(true)

	# HUD is wired to real progress
	var hud: Control = gp._hud_root
	check(hud != null, "HUD root found by name")
	if hud != null:
		var lab: Label = hud.find_child("CountLabel", true, false)
		check(lab != null and lab.text == "%d/%d" % [mgr.sorted_count, mgr.tapes.size()],
			"HUD progress label shows real numbers: %s" % (lab.text if lab != null else "missing"))

	# determinism note: same seed on the next boot gives the same layout
	check(mgr.seed == 20261203, "manager runs on the deterministic seed")

	print("SPRINT1 TEST DONE, fails=%d" % fails)
	quit(fails)
