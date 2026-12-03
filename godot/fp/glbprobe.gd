extends SceneTree
func _initialize() -> void: call_deferred("_run")
func _run() -> void:
	var packed: PackedScene = load("res://fp/assets/cassette.glb")
	var inst: Node = packed.instantiate()
	var st: Array = [inst]
	while st.size() > 0:
		var n: Node = st.pop_back()
		for c in n.get_children(): st.append(c)
		if n is MeshInstance3D and n.mesh != null:
			for si in n.mesh.get_surface_count():
				var arr: Array = n.mesh.surface_get_arrays(si)
				print("NODE ", n.name, " s", si, " verts=", arr[Mesh.ARRAY_VERTEX].size(),
					" normals=", (arr[Mesh.ARRAY_NORMAL].size() if arr[Mesh.ARRAY_NORMAL] != null else -1),
					" idx=", (arr[Mesh.ARRAY_INDEX].size() if arr[Mesh.ARRAY_INDEX] != null else -1))
	inst.free()
	quit()
