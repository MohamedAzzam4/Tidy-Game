extends SceneTree
## Capability probe: authored .glb (2 primitives) -> import -> toon shader -> MultiMesh -> render.

func _initialize() -> void:
	call_deferred("_run")

func _collect(root: Node) -> Array:
	var out: Array = []
	var stack: Array = [root]
	while stack.size() > 0:
		var n: Node = stack.pop_back()
		for c in n.get_children():
			stack.append(c)
		if n is MeshInstance3D:
			out.append(n)
	return out

func _run() -> void:
	root.size = Vector2i(960, 540)
	var scene = load("res://fp/room.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	await process_frame
	scene.player.freeze(true)
	var cam: Camera3D = scene.cam
	cam.global_position = Vector3(-0.15, 1.24, 0.22)
	cam.look_at(Vector3(-0.35, 1.02, -1.6), Vector3.UP)
	cam.fov = 40.0
	await process_frame

	var packed: PackedScene = load("res://fp/assets/cassette_test.glb")
	print("GLB LOADED: ", packed != null)
	var inst: Node = packed.instantiate()
	scene.add_child(inst)
	var meshes: Array = _collect(inst)
	print("MESH NODES: ", meshes.size())
	var mi: MeshInstance3D = meshes[0]
	print("SURFACES: ", mi.mesh.get_surface_count())
	for m in meshes:
		print("MESH ", m.name, " surfaces=", m.mesh.get_surface_count())
	# toon per node: body tinted, sticker cream
	mi.set_surface_override_material(0, Style.toon(Color("#c94a34"), "", 1.0, {"outline": 1.0}))
	for m in meshes:
		if m != mi:
			m.set_surface_override_material(0, Style.toon(Color("#f0e6cf"), "", 1.0, {"outline": 0.4}))
	mi.global_position = Vector3(-0.45, 1.03, -1.05)
	mi.scale = Vector3(3.2, 3.2, 3.2)

	# MultiMesh of the same imported mesh with per-instance colours
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mi.mesh
	mm.instance_count = 8
	var cols := [Color("#c94a34"), Color("#2f7f8f"), Color("#d8a93a"), Color("#7d8c3a"),
		Color("#7a4f86"), Color("#b8552f"), Color("#3f5f8a"), Color("#a84a5e")]
	for i in 8:
		mm.set_instance_transform(i, Transform3D(Basis(Vector3.UP, 0.0), Vector3(-0.62 + i * 0.052, 0.97, -1.22)))
		mm.set_instance_color(i, cols[i])
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	mmi.scale = Vector3(3.2, 3.2, 3.2)
	mmi.material_override = Style.toon(Color.WHITE, "", 1.0, {"instance_color": true, "outline": 1.0})
	scene.add_child(mmi)
	print("MULTIMESH INSTANCES: ", mm.instance_count)

	for i in 3:
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/glb_test.png")
	print("SHOT glb_test")
	quit()
