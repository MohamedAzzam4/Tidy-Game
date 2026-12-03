extends SceneTree
## Bake the generated room into a real scene file the editor can open.
## Every unique mesh and material is written once as an external resource, so
## the scene file itself holds only nodes, transforms and references.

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

var mesh_paths := {}
var mat_paths := {}
var mesh_n := 0
var mat_n := 0

func _share_mesh(m: Mesh) -> Mesh:
	var k := _mesh_key(m)
	if mesh_paths.has(k):
		return load(mesh_paths[k])
	# keep the surface materials, they do not survive a bare mesh save
	var mats: Array = []
	for si in m.get_surface_count():
		mats.append(m.surface_get_material(si))
	var p := "res://fp/gen/mesh_%04d.tres" % mesh_n
	mesh_n += 1
	ResourceSaver.save(m, p)
	mesh_paths[k] = p
	var back: Mesh = load(p)
	if back is ArrayMesh:
		var am: ArrayMesh = back
		for si in mats.size():
			if mats[si] != null and si < am.get_surface_count():
				am.surface_set_material(si, _share_mat(mats[si]))
	return back

func _share_mat(m: Material) -> Material:
	if m == null:
		return null
	var k := str(m.get_instance_id())
	if mat_paths.has(k):
		return load(mat_paths[k])
	var p := "res://fp/gen/mat_%04d.tres" % mat_n
	mat_n += 1
	ResourceSaver.save(m, p)
	mat_paths[k] = p
	return load(p)

func _share(n: Node) -> void:
	if n is MeshInstance3D:
		var mi: MeshInstance3D = n
		if mi.mesh != null:
			mi.mesh = _share_mesh(mi.mesh)
		if mi.material_override != null:
			mi.material_override = _share_mat(mi.material_override)
		for si in mi.get_surface_override_material_count():
			var sm = mi.get_surface_override_material(si)
			if sm != null:
				mi.set_surface_override_material(si, _share_mat(sm))
	for c in n.get_children():
		_share(c)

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
	_share(room)
	print("meshes=", mesh_n, " materials=", mat_n)
	room.set_script(null)
	_own(room, room)
	var ps := PackedScene.new()
	var err := ps.pack(room)
	print("pack err=", err)
	if err == OK:
		print("save err=", ResourceSaver.save(ps, "res://fp/room_nodes.tscn"))
	quit()
