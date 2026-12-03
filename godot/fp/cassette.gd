class_name Cassette
extends RefCounted
## One shared cassette mesh: shell (per-instance colour) + printed face decal.

const W := 0.1255
const H := 0.01575
const D := 0.0798

static var _mesh: ArrayMesh
static var _stickers: Array[int] = []

## Surface indexes of the printed face sticker on the shared mesh.
static func sticker_surfaces() -> Array[int]:
	mesh()
	return _stickers

static func _gather(n: Node, out: Array) -> void:
	for c in n.get_children():
		if c is MeshInstance3D and c.mesh != null:
			out.append(c)
		_gather(c, out)


## The authored cassette.glb: beveled shell + a separate sticker decal surface.
## INSTANCE_COLOR is bound to the shell surfaces only, so shelf tapes get their
## colour from the MultiMesh while the sticker stays its own printed colours.
static func mesh() -> ArrayMesh:
	if _mesh != null:
		return _mesh
	var packed: PackedScene = load("res://fp/assets/cassette.glb")
	if packed == null:
		push_warning("cassette.glb missing")
		return null
	var inst: Node = packed.instantiate()
	var found: Array = []
	_gather(inst, found)
	var out := ArrayMesh.new()
	_stickers.clear()
	for m in found:
		for si in m.mesh.get_surface_count():
			var arr: Array = m.mesh.surface_get_arrays(si)
			var verts: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
			var src_idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
			var uvs: PackedVector2Array = arr[Mesh.ARRAY_TEX_UV]
			var order: Array = []
			if src_idx.size() > 0:
				order = Array(src_idx)
			else:
				for q in verts.size():
					order.append(q)
			var st := SurfaceTool.new()
			st.begin(Mesh.PRIMITIVE_TRIANGLES)
			for t in range(0, order.size() - 2, 3):
				for o in [0, 2, 1]:
					var vi: int = order[t + o]
					st.set_uv(uvs[vi] if uvs.size() > vi else Vector2.ZERO)
					st.add_vertex(verts[vi])
			st.generate_normals()
			st.commit(out)
			var idx := out.get_surface_count() - 1
			if verts.size() <= 8:
				# the sticker: 2 triangles, never tinted by the instance colour
				_stickers.append(idx)
				out.surface_set_material(idx, Style.toon(Color.WHITE, "cassette_face.png", 1.0,
					{"instance_color": true, "outline": 0.0}))
			else:
				out.surface_set_material(idx, Style.toon(Color(0.78, 0.78, 0.78), "cassette_side.png", 1.0,
					{"instance_color": true, "outline": 0.0}))
	inst.free()
	_mesh = out
	return _mesh


## Hero tape: a coloured shell with its own face decal, built from primitives so
## the printed face can never be larger than the body (the glb sticker was).
static func single(color: Color) -> Node3D:
	var n := Node3D.new()
	var body := MeshInstance3D.new()
	body.mesh = MeshLib.box(Vector3(W, H, D))
	body.material_override = Style.toon(color, "cassette_side.png", 1.0, {"outline": 0.0})
	n.add_child(body)
	# a slightly darker spine band, so the shell reads as a moulded cassette
	var band := MeshInstance3D.new()
	band.mesh = MeshLib.box(Vector3(W * 1.005, H * 0.42, D * 1.005))
	band.material_override = Style.toon(color.darkened(0.35), "", 1.0, {"outline": 0.0})
	band.position = Vector3(0, -H * 0.28, 0)
	n.add_child(band)
	# the box top face is wound the wrong way and culls: paint the top with a quad
	var top := MeshInstance3D.new()
	top.mesh = MeshLib.plane(Vector2(W, D))
	top.material_override = Style.toon(color, "", 1.0, {"outline": 0.0})
	top.position = Vector3(0, H * 0.5 + 0.0004, 0)
	top.rotation_degrees = Vector3(-90, 0, 0)
	n.add_child(top)
	# cream label strip across the back half of the face
	var label := MeshInstance3D.new()
	label.mesh = MeshLib.plane(Vector2(W * 0.84, D * 0.40))
	label.material_override = Style.toon(Color("#f2e8d2"), "cassette_label.png", 1.0, {"outline": 0.0})
	label.position = Vector3(0, H * 0.5 + 0.0012, -D * 0.24)
	label.rotation_degrees = Vector3(-90, 0, 0)
	n.add_child(label)
	# two reels: a dark window with a cream hub so they read at a distance
	for sx in [-1.0, 1.0]:
		var win := MeshInstance3D.new()
		win.mesh = MeshLib.cylinder(W * 0.105, 0.0014, 16, 1.0)
		win.material_override = Style.toon(Color("#241610"), "", 1.0, {"outline": 0.0})
		win.position = Vector3(sx * W * 0.17, H * 0.5 + 0.0009, D * 0.20)
		n.add_child(win)
		var hub := MeshInstance3D.new()
		hub.mesh = MeshLib.cylinder(W * 0.050, 0.0014, 14, 1.0)
		hub.material_override = Style.toon(Color("#efe6cf"), "", 1.0, {"outline": 0.0})
		hub.position = Vector3(sx * W * 0.17, H * 0.5 + 0.0017, D * 0.20)
		n.add_child(hub)
	return n


## Hundreds of tapes in one draw set: per-instance transforms and shell colours.
static func multi(xforms: Array, colors: Array) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh()
	mm.instance_count = xforms.size()
	for i in xforms.size():
		mm.set_instance_transform(i, xforms[i])
		mm.set_instance_color(i, colors[i].srgb_to_linear())
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	return mmi


## A stack of tapes as one MultiMesh: hundreds of tapes for two draw calls.
static func stack(count: int, base: Vector3, yaw := 0.0, jitter := 0.004, rng := 1) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh()
	mm.instance_count = count
	var r := RandomNumberGenerator.new()
	r.seed = rng
	for i in count:
		var t := Transform3D(Basis(Vector3.UP, yaw + r.randf_range(-0.09, 0.09)), base + Vector3(
			r.randf_range(-jitter, jitter), H * 0.5 + H * i * 1.02, r.randf_range(-jitter, jitter)))
		mm.set_instance_transform(i, t)
		mm.set_instance_color(i, Style.SHELL[r.randi_range(0, Style.SHELL.size() - 1)].srgb_to_linear())
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	return mmi
