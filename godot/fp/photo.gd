extends SceneTree
## Renders the first-person room from fixed eye-height viewpoints for review.

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	root.size = Vector2i(1600, 900)
	var scene = load("res://fp/room.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	await process_frame
	scene.player.freeze(true)
	var cam: Camera3D = scene.cam
	for s in scene.shots():
		cam.global_position = s["pos"]
		cam.look_at(s["look"], Vector3.UP)
		cam.fov = s.get("fov", 72.0)
		await process_frame
		print("CAM ", s["name"], " pos=", cam.global_position, " rot=", cam.global_rotation_degrees, " pile_px=", cam.unproject_position(Vector3(-1.7, 0.95, -1.5)), " win_px=", cam.unproject_position(Vector3(-1.05, 1.8, -3.48)))
		for i in 3:
			await process_frame
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("res://fp/shots/%s.png" % s["name"])
		print("SHOT ", s["name"])
	quit()
