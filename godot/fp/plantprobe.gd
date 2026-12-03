extends SceneTree
func _initialize() -> void: call_deferred("_run")
func _run() -> void:
	var packed: PackedScene = load("res://fp/assets/plant_potted_b.glb")
	var n := packed.instantiate()
	root.add_child(n)
	await process_frame
	var ms: Array = []
	_collect(n, ms)
	print("MESHES ", ms.size())
	for m in ms:
		var bb: AABB = m.global_transform * m.get_aabb()
		var mat := ""
		if m.material_override: mat = "override"
		elif m.mesh.get_surface_count() > 0 and m.mesh.surface_get_material(0): mat = str(m.mesh.surface_get_material(0))
		print("M name=", m.name, " surf=", m.mesh.get_surface_count(), " y=", snappedf(bb.position.y, 0.001), " h=", snappedf(bb.size.y, 0.001), " mat=", mat)
	quit()
func _collect(n: Node, out: Array) -> void:
	if n is MeshInstance3D: out.append(n)
	for c in n.get_children(): _collect(c, out)
