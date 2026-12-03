extends SceneTree
func _initialize() -> void: call_deferred("_run")
func _g(n: Node, out: Array) -> void:
	for c in n.get_children():
		if c is MeshInstance3D and c.mesh != null: out.append(c)
		_g(c, out)
func _run() -> void:
	root.size = Vector2i(1200, 400)
	var scene = load("res://fp/room.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	scene.player.freeze(true)
	var cam: Camera3D = scene.cam
	cam.global_position = Vector3(0.0, 1.30, -0.10)
	cam.look_at(Vector3(0.0, 1.05, -1.10), Vector3.UP)
	cam.fov = 55.0
	var names := ["file-d1219568", "file-de248c21", "file-82dd7fcc", "file-65511ce7", "file-5a848302", "file-f485f51c"]
	var x := -0.75
	for nm in names:
		var packed: PackedScene = load("res://fp/assets/incoming/%s.glb" % nm)
		if packed == null:
			print("FAIL ", nm); continue
		var inst: Node = packed.instantiate()
		scene.add_child(inst)
		var ms: Array = []
		_g(inst, ms)
		var box := AABB()
		var first := true
		for m in ms:
			var b: AABB = m.global_transform * m.mesh.get_aabb()
			box = b if first else box.merge(b)
			first = false
		var sz: float = max(box.size.x, max(box.size.y, box.size.z))
		var s: float = 0.34 / max(sz, 0.0001)
		for m in ms:
			m.scale = m.scale * s
		var c: Vector3 = box.get_center()
		inst.position = Vector3(x - c.x * s, 1.05 - (box.position.y) * s, -1.05 - c.z * s)
		print("GLB ", nm, " size=", box.size, " scale=", s)
		x += 0.32
	for i in 3: await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/probe_glbs.png")
	print("SHOT")
	quit()
