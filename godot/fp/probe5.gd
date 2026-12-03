extends SceneTree

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	var root3 := Node3D.new()
	root.add_child(root3)
	var cam := Camera3D.new()
	cam.fov = 42
	root3.add_child(cam)
	cam.global_position = Vector3(0.0, 0.62, 0.72)
	cam.look_at(Vector3(0, 0.34, -0.02), Vector3.UP)
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color("#2b1b13")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("#a98a6e")
	e.ambient_light_energy = 0.4
	e.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.environment = e
	root3.add_child(env)
	var key := DirectionalLight3D.new()
	key.light_color = Color("#ffd9a6")
	key.light_energy = 1.0
	key.rotation_degrees = Vector3(-46, 62, 0)
	root3.add_child(key)

	var mesh := Cassette.mesh()
	var m1: ShaderMaterial = mesh.surface_get_material(1)
	print("PROBE5 surf1 use_tex=", m1.get_shader_parameter("use_tex"), " scissor=", m1.get_shader_parameter("alpha_scissor"), " tex=", m1.get_shader_parameter("tex"))
	var tex = m1.get_shader_parameter("tex")
	if tex:
		print("PROBE5 tex size=", tex.get_size())

	var a := MeshInstance3D.new()
	a.mesh = mesh
	a.position = Vector3(-0.12, 0.34, 0)
	a.rotation_degrees = Vector3(0, 10, 0)
	root3.add_child(a)

	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh
	mm.instance_count = 1
	mm.set_instance_transform(0, Transform3D(Basis(Vector3.UP, 0.17), Vector3(0.12, 0.34, 0)))
	mm.set_instance_color(0, Color("#c8463c"))
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	root3.add_child(mmi)

	var q := MeshInstance3D.new()
	q.mesh = MeshLib.quad(Vector2(0.3, 0.19))
	q.position = Vector3(0.0, 0.62, -0.35)
	q.rotation_degrees = Vector3(-70, 0, 0)
	q.material_override = Style.toon(Color.WHITE, "cassette_face.png", 1.0, {"alpha_scissor": true, "outline": 0.0, "emission": 0.6})
	root3.add_child(q)

	await process_frame
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/probe5.png")
	print("PROBE5 shot")
	quit()
