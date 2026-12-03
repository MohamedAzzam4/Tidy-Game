extends SceneTree

func _initialize() -> void: call_deferred("_run")

func _meshes(n: Node, out: Array) -> void:
	for c in n.get_children():
		if c is MeshInstance3D: out.append(c)
		_meshes(c, out)

func _place(scene, path: String, pos: Vector3, s: float, mats: Array, rot := Vector3.ZERO) -> void:
	var packed: PackedScene = load(path)
	if packed == null:
		print("LOAD FAIL ", path); return
	var inst: Node = packed.instantiate()
	scene.add_child(inst)
	var ms: Array = []
	_meshes(inst, ms)
	print("GLB ", path, " meshes=", ms.size())
	for m in ms:
		m.global_position = pos
		m.scale = Vector3(s, s, s)
		m.rotation_degrees = rot
		for si in m.mesh.get_surface_count():
			var mat = mats[si] if si < mats.size() else mats[mats.size() - 1]
			m.set_surface_override_material(si, mat)

func _run() -> void:
	root.size = Vector2i(960, 540)
	var scene = load("res://fp/room.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	await process_frame
	scene.player.freeze(true)
	var cam: Camera3D = scene.cam
	cam.global_position = Vector3(-0.46, 1.14, -0.55)
	cam.look_at(Vector3(-0.47, 1.03, -0.95), Vector3.UP)
	cam.fov = 48.0
	await process_frame
	var shell := Style.toon(Color("#c2412f"), "", 1.0, {"outline": 1.0})
	var face := Style.toon(Color("#efe3c6"), "cassette_face.png", 1.0, {"alpha_scissor": true, "outline": 0.0})
	_place(scene, "res://fp/assets/cassette.glb", Vector3(-0.60, 1.016, -0.95), 1.6, [shell, face, shell])
	var h := Style.toon(Color("#b0483a"), "", 1.0, {"outline": 1.0})
	var st := Style.toon(Color("#9fa8b0"), "", 1.0, {"outline": 0.8})
	_place(scene, "res://fp/assets/tools_screwdriver.glb", Vector3(-0.44, 1.012, -0.80), 1.0, [h, st, st], Vector3(0, 0, 90))
	var g := Style.toon(Color("#2f4f6f"), "", 1.0, {"outline": 1.0})
	var me := Style.toon(Color("#9fa8b0"), "", 1.0, {"outline": 0.8})
	_place(scene, "res://fp/assets/tools_pliers.glb", Vector3(-0.28, 1.016, -0.86), 1.1, [g, g, me, me], Vector3(0, -25, 0))
	for i in 3: await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/glb_test4.png")
	print("SHOT glb_test4")
	quit()
