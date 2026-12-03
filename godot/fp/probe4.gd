extends SceneTree

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	var root3 := Node3D.new()
	root.add_child(root3)
	var cam := Camera3D.new()
	cam.fov = 42
	root3.add_child(cam)
	cam.global_position = Vector3(0.0, 0.72, 0.75)
	cam.look_at(Vector3(0, 0.34, -0.05), Vector3.UP)
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color("#2b1b13")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("#a98a6e")
	e.ambient_light_energy = 0.34
	e.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.environment = e
	root3.add_child(env)
	var key := DirectionalLight3D.new()
	key.light_color = Color("#ffd9a6")
	key.light_energy = 0.95
	key.rotation_degrees = Vector3(-46, 62, 0)
	root3.add_child(key)

	var mesh := Cassette.mesh()
	print("PROBE4 surfaces=", mesh.get_surface_count())
	for i in mesh.get_surface_count():
		var mat = mesh.surface_get_material(i)
		print("  surf ", i, " mat=", mat, " shader=", (mat.shader.resource_path if mat and mat is ShaderMaterial else "-"))

	var xs := [-0.24, -0.08, 0.08, 0.24]
	var widths := [0.0, 1.0, 3.0, 3.0]
	for i in 4:
		var mi := MeshInstance3D.new()
		mi.mesh = mesh
		mi.position = Vector3(xs[i], 0.34, 0)
		mi.rotation_degrees = Vector3(0, 12, 0)
		root3.add_child(mi)
		# variant 3 (index 2): built-in outline surface boosted via a material override on that surface only
		if i == 2:
			mi.set_surface_override_material(2, Style.outline(3.0))
		if i == 3:
			var on := Style.outline_node(mesh, 0, 3.0)
			mi.add_child(on)
	await process_frame
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/probe4.png")
	print("PROBE4 shot")
	quit()
