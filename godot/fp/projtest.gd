extends SceneTree
func _initialize() -> void: call_deferred("_run")
func _run() -> void:
	root.size = Vector2i(1280, 720)
	var scene = load("res://fp/room.tscn").instantiate()
	root.add_child(scene)
	for i in 4: await process_frame
	scene.player.freeze(true)
	var cam: Camera3D = scene.cam
	var sh = scene.shots()[0]
	cam.global_position = sh["pos"]
	cam.look_at(sh["look"], Vector3.UP)
	cam.fov = 62.0
	await process_frame
	for p in [Vector3(0.55,0.45,-3.00), Vector3(0.75,0.45,-2.95), Vector3(0.55,0.45,-2.70),
			Vector3(-0.60,0.45,-3.00), Vector3(-1.05,0.45,-2.90), Vector3(0.35,0.45,-2.85),
			Vector3(0.20,0.45,-2.60), Vector3(-0.35,0.45,-2.60)]:
		print("P ", p, " -> ", cam.unproject_position(p).round())
	print("DESK_TOP ", cam.unproject_position(Vector3(0.42,0.86,-2.30)).round(), " ", cam.unproject_position(Vector3(0.85,0.86,-2.55)).round(), " ", cam.unproject_position(Vector3(0.10,0.86,-2.55)).round())
	print("SHELF_R ", cam.unproject_position(Vector3(1.60,1.20,-3.10)).round())
	quit()
