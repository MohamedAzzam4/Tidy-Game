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
	for p in [Vector3(2.7,1.5,-3.3), Vector3(0.75,1.5,-3.3), Vector3(-1.62,1.03,-3.24), Vector3(1.35,0.8,-2.05)]:
		print("P ", p, " -> ", cam.unproject_position(p).round(), " behind=", cam.is_position_behind(p))
	quit()
