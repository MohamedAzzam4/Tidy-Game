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
		if n is MeshInstance3D and n.mesh != null and n.get_child_count() == 0:
			var mi: MeshInstance3D = n
			var aabb: AABB = mi.global_transform * mi.mesh.get_aabb()
			var s: Vector3 = aabb.size
			var c3: Vector3 = aabb.get_center()
			var wide: bool = max(s.x, s.z) > 0.30
			if wide and s.y < 0.14 and c3.y > 0.85:
				var col := ""
				var m = mi.material_override
				if m is ShaderMaterial:
					var v = m.get_shader_parameter("col")
					if v != null: col = str(v)
				print("PLANK? ", mi.get_path(), " c=", c3, " size=", s, " col=", col)
	quit()
