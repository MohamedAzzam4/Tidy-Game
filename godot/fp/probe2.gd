extends SceneTree

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	var root3 := Node3D.new()
	root.add_child(root3)
	var cam := Camera3D.new()
	cam.fov = 55
	root3.add_child(cam)
	cam.global_position = Vector3(-0.28, 0.42, 0.42)
	cam.look_at(Vector3(-0.25, 0.35, 0), Vector3.UP)

	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color("#2a1a12")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("#9c7a5c")
	e.ambient_light_energy = 0.3
	e.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.environment = e
	root3.add_child(env)
	var key := DirectionalLight3D.new()
	key.light_color = Color("#ffdcb0")
	key.light_energy = 0.8
	key.rotation_degrees = Vector3(-40, 30, 0)
	root3.add_child(key)

	# A: cassette with shader outline at width 5 (should be obvious)
	var a := Cassette.single(Color("#c8463c"))
	a.position = Vector3(-0.35, 0.35, 0)
	a.rotation_degrees = Vector3(-20, 20, 0)
	root3.add_child(a)
	# B: cassette with StandardMaterial3D grow outline
	var b := MeshInstance3D.new()
	b.mesh = Cassette.mesh()
	b.position = Vector3(0.0, 0.35, 0)
	b.rotation_degrees = Vector3(-20, 20, 0)
	var bm := StandardMaterial3D.new()
	bm.albedo_color = Color("#3f8f92")
	var om := StandardMaterial3D.new()
	om.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	om.albedo_color = Color("#2b1a12")
	om.cull_mode = BaseMaterial3D.CULL_FRONT
	om.grow = true
	om.grow_amount = 0.0025
	bm.next_pass = om
	b.material_override = bm
	root3.add_child(b)
	# C: bare face decal on a flat quad, big
	var c := MeshInstance3D.new()
	c.mesh = MeshLib.quad(Vector2(0.5, 0.32))
	c.position = Vector3(0.55, 0.4, 0)
	c.rotation_degrees = Vector3(-60, 0, 0)
	c.material_override = Style.toon(Color.WHITE, "cassette_face.png", 1.0, {"alpha_scissor": true, "outline": 0.0})
	root3.add_child(c)

	var face_mat = c.material_override
	var t = face_mat.get_shader_parameter("tex")
	print("PROBE2 use_tex=", face_mat.get_shader_parameter("use_tex"), " tex=", t, " size=", (t.get_size() if t else Vector2i.ZERO))
	var a_mat = Cassette.mesh().surface_get_material(0)
	print("PROBE2 next_pass path=", a_mat.next_pass.shader.resource_path if a_mat.next_pass else "NONE")

	await process_frame
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/probe2.png")
	print("PROBE2 shot")
	quit()
