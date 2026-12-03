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
	for p in [Vector3(-2.5,1.4,-1.3), Vector3(-2.9,1.45,-1.3), Vector3(1.9,2.0,-1.9), Vector3(1.6,2.1,-2.2), Vector3(-1.3,2.2,-3.2), Vector3(1.2,2.2,-3.2), Vector3(-2.95,1.35,-1.4)]:
		print("P ", p, " -> ", cam.unproject_position(p).round(), " behind=", cam.is_position_behind(p))
	quit()
