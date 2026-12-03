extends SceneTree

func _initialize() -> void: call_deferred("_run")

func _run() -> void:
	root.size = Vector2i(700, 500)
	var sc := Node3D.new()
	root.add_child(sc)
	var we := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color("#8fa3b0")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("#ffffff")
	e.ambient_light_energy = 1.2
	we.environment = e
	sc.add_child(we)
	var l := DirectionalLight3D.new()
	l.rotation_degrees = Vector3(-55, 35, 0)
	l.light_energy = 1.4
	sc.add_child(l)
	var t := Cassette.single(Color("#2f7f8f"))
	sc.add_child(t)
	var cam := Camera3D.new()
	sc.add_child(cam)
	cam.position = Vector3(0.0, 0.30, 0.34)
	cam.rotation_degrees = Vector3(-38, 0, 0)
	cam.fov = 45.0
	cam.current = true
	for i in 4: await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/cass_probe.png")
	print("SHOT cass_probe")
	quit()
