extends SceneTree

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	var Cassette := preload("res://art/cassette3d.tscn")
	var node := Cassette.instantiate()
	node.shell_color = 4
	node.symbol = 2
	root.add_child(node)
	await process_frame
	var mesh: ArrayMesh = node.get_node("Mesh").mesh
	print("surfaces: ", mesh.get_surface_count())
	print("aabb: ", mesh.get_aabb())
	print("vertices: ", mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX].size())
	print("indices: ", mesh.surface_get_arrays(0)[Mesh.ARRAY_INDEX].size())
	print("material: ", mesh.surface_get_material(0))
	quit(0)
