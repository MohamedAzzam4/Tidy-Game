extends SceneTree
## Sprint 1 + Part A automated checks: 32-group math, balanced 432-tape deal,
## 64 hosted rows, defect rejection, per-surface face textures, picking,
## snapping, rules, SFX. Run: godot --headless --path . -s res://fp/test_sprint1.gd

const GameData = preload("res://fp/game_data.gd")
const CassetteScript = preload("res://fp/cassette.gd")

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

	# --- Part A item 1: group math -------------------------------------
	check(GameData.GROUPS == 32, "32 groups (8 colours x 4 symbols)")
	check(mgr.tapes.size() == GameData.DESK_TAPE_TARGET,
		"registered %d desk tapes (432 target)" % mgr.tapes.size())
	check(mgr.rows.size() == GameData.GROUPS * GameData.ROWS_PER_GROUP,
		"64 hosted shelf rows (32 groups x 2), got %d" % mgr.rows.size())
	var group_rows := {}
	for r in mgr.rows:
		group_rows[r.group] = group_rows.get(r.group, 0) + 1
	var pairs_ok := group_rows.size() == 32
	for g in 32:
		if group_rows.get(g, 0) != 2:
			pairs_ok = false
	check(pairs_ok, "every one of the 32 groups owns exactly two rows")
	var cap_ok: bool = mgr.rows.size() * GameData.SLOTS_PER_ROW >= mgr.tapes.size()
	check(cap_ok, "shelf capacity %d covers %d desk tapes" % [mgr.rows.size() * GameData.SLOTS_PER_ROW, mgr.tapes.size()])
	# balanced deal: no group over its 16-tape capacity, every tape registered
	var per_group := {}
	for t in mgr.tapes:
		var g: int = mgr.tape_group(t)
		per_group[g] = per_group.get(g, 0) + 1
	var deal_ok := per_group.size() == 32
	for g in per_group:
		if per_group[g] > GameData.ROWS_PER_GROUP * GameData.SLOTS_PER_ROW:
			deal_ok = false
	check(deal_ok, "balanced deal: every group within its 16-tape capacity")
	# rows sit inside the cleared windows on both units
	var win_ok := true
	for r in mgr.rows:
		var wins: Array = GameData.RIGHT_WINDOWS if r.unit == "right" else GameData.BACK_WINDOWS
		if not GameData.in_window(r.z0, wins):
			win_ok = false
	check(win_ok, "every hosted row sits inside a cleared window")

	# --- SFX ------------------------------------------------------------
	for k in ["pick", "clack", "snap", "chime"]:
		check(am._streams.get(k) != null, "sfx stream loads: %s" % k)

	# --- Part A item 2: printed face + symbol on every tape -------------
	var stickers: Array[int] = CassetteScript.sticker_surfaces()
	check(stickers.size() > 0, "cassette glb exposes sticker surfaces (%d)" % stickers.size())
	var sym_ok := true
	var shell_ok := true
	for t in mgr.tapes:
		var mi = t.get_node_or_null("Shell")
		if mi == null:
			sym_ok = false
			break
		var fm = mi.get_surface_override_material(stickers[0])
		var ftex = fm.get_shader_parameter("tex") if fm != null else null
		var path: String = ftex.resource_path if ftex != null else ""
		if path != "res://fp/tex/cassette_face_%s.png" % GameData.SYMBOLS[t.symbol_id]:
			sym_ok = false
			break
		for si in mi.mesh.get_surface_count():
			if not (si in stickers):
				var sm = mi.get_surface_override_material(si)
				var stex = sm.get_shader_parameter("tex") if sm != null else null
				if stex == null or stex.resource_path != "res://fp/tex/cassette_side.png":
					shell_ok = false
	check(sym_ok, "every gameplay tape shows its symbol inked on the cream label")
	check(shell_ok, "shell surfaces keep the side texture (no flat bricks)")

	# --- Part A item 3: row tags ----------------------------------------
	var tags := 0
	for c in mgr.get_children():
		if c.name.begins_with("RowTag"):
			tags += 1
	check(tags == 64, "64 cabinet row tags at shelf front edges (%d)" % tags)

	# --- defects: ~12% spawn defective, shelf rows refuse them ----------
	var defective: Array = []
	for t in mgr.tapes:
		if t.defect_type != "none":
			defective.append(t)
	check(defective.size() >= 20 and defective.size() <= 90,
		"~12%% of tapes spawn defective (%d of %d)" % [defective.size(), mgr.tapes.size()])
	check(defective.is_empty() or defective[0].get_node_or_null("DefectVisual") != null,
		"defective tapes carry a defect visual")
	var rejected := {"fired": false}
	mgr.defect_rejected.connect(func(_t): rejected.fired = true)
	if not defective.is_empty():
		var dt = defective[0]
		var st: int = mgr.place(dt, 0, 0)
		check(st == 1 and mgr.rows[0].slots[0] == null and rejected.fired,
			"defective tape refused by shelf row (status=1, slot empty, signal)")
		# a repaired tape (defect cleared) is accepted again
		dt.defect_type = "none"
		dt.clear_defect()
		var own_row := -1
		for r in mgr.rows:
			if r.group == mgr.tape_group(dt):
				own_row = r.index
				break
		st = mgr.place(dt, own_row, 0)
		var counted_after: bool = mgr.sorted_count == 1
		mgr.detach(dt)
		check(st == 0 and counted_after, "repaired tape is accepted and counts")
	else:
		check(false, "defective tape refused by shelf row (none spawned)")
		check(false, "repaired tape is accepted and counts")

	# --- pick / place / rules (healthy tapes) ---------------------------
	var tape = null
	for t in mgr.tapes:
		if t.tape_state == GameData.State.DESK and t.defect_type == "none":
			tape = t
			break
	check(tape != null, "found a healthy desk tape")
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
	var status: int = mgr.place(tape, row_idx, 0)
	check(mgr.rows[row_idx].slots[0] == tape, "tape occupies shelf slot 0")
	check(tape.tape_state == GameData.State.SHELF, "placed tape is SHELF")
	check(status == 0 and mgr.sorted_count == 1, "correct placement counts toward progress")

	# wrong placement: silently accepted, no progress
	var wrong = null
	for t in mgr.tapes:
		if t != tape and mgr.tape_group(t) != g and t.tape_state == GameData.State.DESK and t.defect_type == "none":
			wrong = t
			break
	var status_wrong: int = mgr.place(wrong, row_idx, 1)
	check(status_wrong == 0 and mgr.sorted_count == 1, "wrong placement accepted silently (no progress)")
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
		if t.tape_state == GameData.State.DESK and mgr.tape_group(t) == g and t.defect_type == "none":
			mgr.place(t, row_idx, slot)
			slot += 1
	check(am.play_counts.chime == before_chime, "no chime while a wrong tape sits in the row")
	mgr.detach(wrong)
	var last = null
	for t in mgr.tapes:
		if t.tape_state == GameData.State.DESK and mgr.tape_group(t) == g and t.defect_type == "none":
			last = t
			break
	mgr.place(last, row_idx, 1)
	check(am.play_counts.chime == before_chime + 1, "full correct row triggers the chime")
	check(mgr.sorted_count == GameData.SLOTS_PER_ROW, "progress = 8 after the completed row (%d)" % mgr.sorted_count)

	# hover juice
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

	check(mgr.seed == 20261203, "manager runs on the deterministic seed")

	print("SPRINT1 TEST DONE, fails=%d" % fails)
	quit(fails)
