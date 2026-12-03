extends SceneTree

func _mk(root3: Node3D, x: float, mat: Material, label: String) -> MeshInstance3D:
	var box := MeshLib.box(Vector3(0.24, 0.1, 0.24), 1.0)
	var mi := MeshInstance3D.new()
	mi.mesh = box
	mi.material_override = mat
	mi.position = Vector3(x, 0.35, 0)
	root3.add_child(mi)
	print("PROBE7 ", label, " ok")
	return mi

func _run() -> void:
	var root3 := Node3D.new()
	root.add_child(root3)
	var cam := Camera3D.new()
	cam.fov = 45
	root3.add_child(cam)
	cam.global_position = Vector3(0, 0.55, 1.15)
	cam.look_at(Vector3(0, 0.34, 0), Vector3.UP)
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color("#20140e")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("#ffffff")
	e.ambient_light_energy = 0.5
	e.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.environment = e
	root3.add_child(env)
	var body := Style.toon(Color("#c8463c"), "", 1.0, {"outline": 0.0})

	# A: shader outline as a child node
	var a := _mk(root3, -0.4, body, "A")
	var on := Style.outline_node(a.mesh, 0, 3.0)
	print("PROBE7 outline mesh surfaces=", on.mesh.get_surface_count(), " aabb=", on.mesh.get_aabb())
	a.add_child(on)

	# B: StandardMaterial3D grow as a child node
	var b := _mk(root3, 0.0, body, "B")
	var bmesh := MeshLib.box(Vector3(0.24, 0.1, 0.24), 1.0)
	var bo := MeshInstance3D.new()
	bo.mesh = bmesh
	var om := StandardMaterial3D.new()
	om.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	om.albedo_color = Color("#2b1a12")
	om.cull_mode = BaseMaterial3D.CULL_FRONT
	om.grow = true
	om.grow_amount = 0.012
	bo.material_override = om
	b.add_child(bo)

	# C: shader outline as a duplicated surface inside one mesh
	var c := _mk(root3, 0.4, body, "C")
	var m2 := ArrayMesh.new()
	var bm := MeshLib.box(Vector3(0.24, 0.1, 0.24), 1.0)
	m2.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, bm.surface_get_arrays(0))
	m2.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, bm.surface_get_arrays(0))
	m2.surface_set_material(0, body)
	m2.surface_set_material(1, Style.outline(3.0))
	var mi := MeshInstance3D.new()
	mi.mesh = m2
	mi.position = Vector3(0.4, 0.35, 0)
	root3.add_child(mi)

	await process_frame
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/probe7.png")
	print("PROBE7 shot")
	quit()

func _initialize() -> void:
	call_deferred("_run")
