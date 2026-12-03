extends SceneTree
## Sprint 2 automated checks: repair bench loop, three tools, five new SFX.
## Run: godot --headless --path . -s res://fp/test_sprint2.gd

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

func _find_defective(mgr, kind: String):
	for t in mgr.tapes:
		if t.defect_type == kind:
			return t
	return null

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
	var bench = gp.bench
	check(bench != null, "repair bench exists")

	# new SFX streams load
	for k in ["wind", "peel", "press", "stroke", "repaired"]:
		check(am._streams.get(k) != null, "sfx stream loads: %s" % k)

	# tool tray exists and starts hidden
	var tray = bench.get_parent()._tray
	check(tray != null and tray.modulate.a < 0.9, "HUD tool tray exists, dimmed until repair")
	for n in ["PencilButton", "TweezersButton", "MarkerButton"]:
		check(tray != null and tray.get_node_or_null(n) != null, "tray button: %s" % n)

	# --- pencil: loose ribbon -------------------------------------------
	var t1 = _find_defective(mgr, "LOOSE_RIBBON")
	check(t1 != null, "a LOOSE_RIBBON tape spawned")
	if t1 != null:
		var started := {"fired": false}
		bench.repair_started.connect(func(_t): started.fired = true)
		bench.enter(t1)
		check(started.fired and bench.busy(), "dropping on the mat starts repair mode")
		check(tray.modulate.a > 0.95, "tray lights up in repair mode")
		check(t1.tape_state == GameData.State.REPAIR, "tape on the mat is REPAIR")
		check(t1.pick_body().collision_layer == 0, "tape on the mat is not pickable mid-repair")
		check(bench.needed_tools() == ["pencil"], "loose ribbon needs the pencil")
		bench.set_tool("pencil")
		var ang := 0.0
		var wind_before: int = am.play_counts.wind
		while bench.busy() and ang < 40.0:
			ang += 0.25
			bench.pencil_drag(ang, 0.8)
		check(not bench.busy(), "circular pencil drags finish the rewind")
		check(t1.defect_type == "none", "defect cleared after rewind")
		check(am.play_counts.wind > wind_before, "pencil ratchet clicks played")
		check(am.play_counts.repaired == 1, "repair-complete chime played")
		check(t1.pick_body().collision_layer == 2, "repaired tape is pickable again")

	# --- tweezers: torn sticker ------------------------------------------
	var t2 = _find_defective(mgr, "TORN_STICKER")
	check(t2 != null, "a TORN_STICKER tape spawned")
	if t2 != null:
		bench.enter(t2)
		check(bench.needed_tools() == ["tweezers"], "torn sticker needs the tweezers")
		bench.set_tool("tweezers")
		var peel_before: int = am.play_counts.peel
		var press_before: int = am.play_counts.press
		var guard := 0
		while bench.busy() and guard < 60:
			bench.tweezers_drag(0.02)
			guard += 1
		check(t2.defect_type == "none", "torn sticker swapped out")
		check(am.play_counts.peel == peel_before + 1 and am.play_counts.press == press_before + 1,
			"peel + press sounds played once each")

	# --- marker: scuffed shell -------------------------------------------
	var t3 = _find_defective(mgr, "SCUFFED_SHELL")
	check(t3 != null, "a SCUFFED_SHELL tape spawned")
	if t3 != null:
		bench.enter(t3)
		check(bench.needed_tools() == ["marker"], "scuffed shell needs the marker")
		bench.set_tool("marker")
		var stroke_before: int = am.play_counts.stroke
		bench.marker_brush()
		bench.marker_brush()
		check(bench.busy(), "two strokes are not enough yet")
		bench.marker_brush()
		check(not bench.busy() and t3.defect_type == "none", "third stroke finishes the fix")
		check(am.play_counts.stroke == stroke_before + 3, "three marker strokes played")

	# wrong tool does nothing
	var t4 = _find_defective(mgr, "LOOSE_RIBBON")
	if t4 != null:
		bench.enter(t4)
		bench.set_tool("marker")
		bench.marker_brush()
		check(bench.busy() and t4.defect_type == "LOOSE_RIBBON", "wrong tool leaves the defect untouched")
		bench.set_tool("pencil")
		var ang2 := 0.0
		while bench.busy() and ang2 < 40.0:
			ang2 += 0.3
			bench.pencil_drag(ang2, 0.6)
		check(t4.defect_type == "none", "right tool finishes it afterwards")

	# repaired tape is accepted by its shelf row again
	if t1 != null:
		var own_row := -1
		for r in mgr.rows:
			if r.group == mgr.tape_group(t1):
				own_row = r.index
				break
		check(mgr.place(t1, own_row, 0) == 0, "repaired tape shelves normally")

	# tray hides again after repair
	check(tray != null and tray.modulate.a < 0.9, "tool tray dims again after repair")

	print("SPRINT2 TEST DONE, fails=%d" % fails)
	quit(fails)
