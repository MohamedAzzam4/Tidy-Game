extends SceneTree

func _initialize() -> void:
	call_deferred("_run")

func _shot(name: String) -> void:
	await process_frame
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/dbg_%s.png" % name)
	print("SHOT ", name)

func _run() -> void:
	var scene = load("res://fp/look_test.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	var cam: Camera3D = scene.cam
	cam.global_position = Vector3(0.15, 1.52, 1.35)
	cam.look_at(Vector3(-0.1, 0.85, -0.3), Vector3.UP)
	await _shot("a_normal")

	for n in scene.get_children():
		if n is DirectionalLight3D:
			n.shadow_enabled = false
	await _shot("b_noshadow")

	for k in Style._cache.keys():
		var m = Style._cache[k]
		if m is ShaderMaterial:
			m.next_pass = null
	await _shot("c_noshadow_nooutline")

	# ambient only
	for n in scene.get_children():
		if n is DirectionalLight3D:
			n.light_energy = 0.0
	await _shot("d_ambient_only")
	quit()
