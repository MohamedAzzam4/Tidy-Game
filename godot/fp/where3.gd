extends SceneTree
func _initialize() -> void: call_deferred("_run")
func _run() -> void:
	var scene = load("res://fp/room.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	await process_frame
	var stack: Array = [scene]
	while stack.size() > 0:
		var n: Node = stack.pop_back()
		for c in n.get_children(): stack.append(c)
		if n is MeshInstance3D and n.mesh != null:
			var mi: MeshInstance3D = n
			var aabb: AABB = mi.global_transform * mi.mesh.get_aabb()
			var c3: Vector3 = aabb.get_center()
			if c3.y > 1.15 and c3.y < 1.75 and c3.z > -2.0 and c3.z < -0.6 and aabb.size.y < 0.25:
				print("OBJ ", mi.get_path(), " c=", c3, " size=", aabb.size, " mat=", mi.material_override)
	quit()
