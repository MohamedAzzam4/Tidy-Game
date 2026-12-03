extends SceneTree

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	var root3 := Node3D.new()
	root.add_child(root3)
	var cam := Camera3D.new()
	cam.fov = 60
	root3.add_child(cam)
	cam.global_position = Vector3(0, 2.2, 3.2)
	cam.look_at(Vector3(0, 0.4, 0), Vector3.UP)

	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color("#402a1c")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("#9c7a5c")
	e.ambient_light_energy = 0.4
	e.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.environment = e
	root3.add_child(env)

	var key := DirectionalLight3D.new()
	key.light_color = Color("#ffd9a4")
	key.light_energy = 1.3
	key.rotation_degrees = Vector3(-38, 38, 0)
	root3.add_child(key)

	var mymesh := MeshLib.box(Vector3(0.8, 0.25, 0.8), 1.0)
	var boxmesh := BoxMesh.new()
	boxmesh.size = Vector3(0.8, 0.25, 0.8)
	var toon := Style.toon(Color("#c88a52"), "", 1.0, {"outline": 0.0})
	var std := StandardMaterial3D.new()
	std.albedo_color = Color("#c88a52")

	var xs := [-1.5, -0.5, 0.5, 1.5]
	for i in 4:
		var mi := MeshInstance3D.new()
		mi.mesh = mymesh if i < 2 else boxmesh
		mi.material_override = toon if (i % 2 == 0) else std
		mi.position = Vector3(xs[i], 0.4, 0)
		root3.add_child(mi)

	# dump normals of my box top face
	var arr: Array = mymesh.surface_get_arrays(0)
	var norms: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
	var verts: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var up := 0
	for i in norms.size():
		if norms[i].y > 0.9:
			up += 1
	print("PROBE normals up=", up, " total=", norms.size())
	print("PROBE aabb=", mymesh.get_aabb())
	for i in mini(6, verts.size()):
		print("  v", i, " ", verts[i], " n", norms[i])

	var timg: Image = load("res://fp/tex/cassette_face.png").get_image()
	print("PROBE face tex ", timg.get_size(), " px(200,120)=", timg.get_pixel(200, 120), " px(200,20)=", timg.get_pixel(200, 20))
	var q := MeshInstance3D.new()
	q.mesh = MeshLib.quad(Vector2(1.0, 0.64))
	var qm := StandardMaterial3D.new()
	qm.albedo_texture = load("res://fp/tex/cassette_face.png")
	qm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
	q.material_override = qm
	q.position = Vector3(0, 1.6, 0)
	root3.add_child(q)

	await process_frame
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/probe.png")
	print("PROBE shot")
	quit()
