extends SceneTree
const GameData = preload("res://fp/game_data.gd")
func _initialize() -> void:
	call_deferred("_run")
func _find(mgr, kind):
	for t in mgr.tapes:
		if t.defect_type == kind:
			return t
	return null
func _shot(name: String) -> void:
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/%s.png" % name)
	print("SHOT ", name)
func _run() -> void:
	root.size = Vector2i(1280, 720)
	var scene = load("res://fp/room.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	await process_frame
	var gp = scene.get_node("Gameplay")
	var mgr = gp.manager
	var bench = gp.bench
	scene.player.freeze(true)
	gp.inter.set_process(false)
	var cam: Camera3D = scene.cam
	var kinds = ["LOOSE_RIBBON", "TORN_STICKER", "SCUFFED_SHELL"]
	var ts = []
	for i in 3:
		var t = _find(mgr, kinds[i])
		t.global_transform = Transform3D(Basis(Vector3.UP, 0.0), Vector3(-0.2 + i * 0.2, Cassette.H * 0.5 + 0.001, -0.3))
		ts.append(t)
	cam.global_position = Vector3(0.0, 0.42, 0.04)
	cam.look_at(Vector3(0.0, 0.0, -0.31), Vector3.UP)
	cam.fov = 38.0
	for j in 4:
		await process_frame
	await _shot("rep_defects")
	# repair mode view
	bench.enter(ts[0])
	cam.global_position = bench.CAM_POS
	cam.look_at(bench.CAM_LOOK, Vector3.UP)
	cam.fov = 60.0
	for j in 30:
		await process_frame
	await _shot("rep_bench")
	# repair, then close-up of repaired tape
	bench.set_tool("pencil")
	var a := 0.0
	while bench.busy() and a < 40.0:
		a += 0.25
		bench.pencil_drag(a, 0.8)
	var t0 = ts[0]
	t0.global_transform = Transform3D(Basis(Vector3.UP, 0.0), Vector3(0.0, Cassette.H * 0.5 + 0.001, -0.3))
	for i in [1, 2]:
		ts[i].global_position = Vector3(5, 5, 5)
	cam.global_position = Vector3(0.0, 0.30, -0.10)
	cam.look_at(Vector3(0.0, 0.0, -0.305), Vector3.UP)
	cam.fov = 38.0
	for j in 10:
		await process_frame
	await _shot("rep_repaired")
	quit()
