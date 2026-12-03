extends SceneTree
## Bake the generated room into a real scene file the editor can open.
## Identical meshes are shared before packing so the file does not balloon.

func _own(n: Node, root: Node) -> void:
	for c in n.get_children():
		c.owner = root
		_own(c, root)

func _mesh_key(m: Mesh) -> String:
	var k := "%d|%s" % [m.get_surface_count(), str(m.get_aabb())]
	if m is ArrayMesh:
		var am: ArrayMesh = m
		for si in m.get_surface_count():
			k += "|%d" % am.surface_get_array_len(si)
			var arr = am.surface_get_arrays(si)
			for ai in arr.size():
				if arr[ai] != null and (arr[ai] is PackedVector3Array or arr[ai] is PackedVector2Array or arr[ai] is PackedColorArray):
					k += "|%s" % str(arr[ai])
	return k

func _dedupe(n: Node, cache: Dictionary) -> void:
	if n is MeshInstance3D:
		var mi: MeshInstance3D = n
		if mi.mesh != null:
			var k := _mesh_key(mi.mesh)
			if cache.has(k):
				mi.mesh = cache[k]
			else:
				cache[k] = mi.mesh
	for c in n.get_children():
		_dedupe(c, cache)

func _init() -> void:
	var scn: PackedScene = load("res://fp/room.tscn")
	var room: Node3D = scn.instantiate()
	var stale := room.get_node_or_null("Built")
	if stale != null:
		room.remove_child(stale)
		stale.free()
	room.build = true
	get_root().add_child(room)
	await process_frame
	await process_frame
	var cache := {}
	_dedupe(room, cache)
	print("unique meshes=", cache.size())
	room.set_script(null)
	_own(room, room)
	var ps := PackedScene.new()
	var err := ps.pack(room)
	print("pack err=", err)
	if err == OK:
		print("save err=", ResourceSaver.save(ps, "res://fp/room_nodes.tscn"))
	quit()
