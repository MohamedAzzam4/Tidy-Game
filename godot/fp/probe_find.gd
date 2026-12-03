extends SceneTree
func _initialize() -> void:
	call_deferred("_run")
func _walk(n: Node, out: Array) -> void:
	if n is MeshInstance3D and n.mesh != null:
		out.append(n)
	for c in n.get_children():
		_walk(c, out)
func _run() -> void:
	var scene = load("res://fp/room.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	await process_frame
	var all := []
	_walk(scene, all)
	var box := AABB(Vector3(1.9, 0.85, 1.2), Vector3(0.6, 1.5, 0.6))
	for m in all:
		var ab: AABB = m.global_transform * m.get_aabb()
		if ab.intersects(box) and ab.size.length() < 3.0:
			print("HIT ", m.get_path(), " ", ab.position, " ", ab.size)
	quit()
