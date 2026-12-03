extends Node3D
## Tidy Tapes - first-person sorting room, drawn in the ligne-claire style of the reference art.

const BOOKS: Array[Color] = [
	Color("#9c5340"), Color("#b06a45"), Color("#8a6a4a"), Color("#6f7a58"),
	Color("#5d7a72"), Color("#5a6b86"), Color("#7a6180"), Color("#a8705c"),
	Color("#c39a63"), Color("#8d7f63"), Color("#b98a5a"), Color("#6d6a55"),
	Color("#5c7a76"), Color("#64748f"), Color("#8a6f7e"),
]

const A_POT := "res://fp/assets/plant_potted.glb"
const A_POT2 := "res://fp/assets/plant_potted_b.glb"
const A_HANG := "res://fp/assets/plant_hanging.glb"
const A_LAMP := "res://fp/assets/desk_lamp.glb"
const A_BOOM := "res://fp/assets/boombox.glb"
const A_CLOCK := "res://fp/assets/wall_clock.glb"
const HERO_COLORS: Array[Color] = [Color("#c8463c"), Color("#2f6fa8"), Color("#3f8a52"), Color("#c9a02c"), Color("#8a3f7a"), Color("#1f7f86")]
const ROOM_X := 2.9
const ROOM_Z := 3.5
const ROOM_H := 3.2

var cam: Camera3D
var player: CharacterBody3D
var rng := RandomNumberGenerator.new()

var m_floor: ShaderMaterial
var m_wall: ShaderMaterial
var m_cream: ShaderMaterial
var m_wood: ShaderMaterial
var m_shelf: ShaderMaterial
var m_card: ShaderMaterial
var m_card_flat: ShaderMaterial
var m_vine: ShaderMaterial
var m_vleaf: ShaderMaterial
var m_leaf: ShaderMaterial
var m_mat: ShaderMaterial
var m_dark: ShaderMaterial
var m_metal: ShaderMaterial
var m_terra: Material
var m_glow: Material
var m_sky: Material
var m_back: Material
var m_frame: ShaderMaterial

func _ready() -> void:
	rng.seed = 20261203
	get_viewport().screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA
	m_floor = Style.toon(Color("#b9a6c8"), "wood_floor_honey.png", 0.20)
	var wm := ShaderMaterial.new()
	wm.shader = load("res://fp/sh/wall.gdshader")
	wm.set_shader_parameter("albedo", Color("#f7e7c6").srgb_to_linear())
	wm.set_shader_parameter("tex", load(Style.TEX + "plaster.png"))
	wm.set_shader_parameter("tex_scale", 0.45)
	wm.set_shader_parameter("spill_pos", Vector3(-1.05, 1.85, -ROOM_Z + 0.1))
	wm.next_pass = Style.outline(0.34)
	m_wall = wm
	m_cream = Style.toon(Color.WHITE, "cream.png", 0.6)
	m_wood = Style.toon(Color.WHITE, "wood_furniture_grain.png", 0.55)
	m_shelf = Style.toon(Color.WHITE, "wood_shelf_grain.png", 0.6)
	m_back = Style.toon(Color("#8a6244"), "wood_shelf.png", 0.7)
	m_card = Style.toon(Color("#d8c4a8"), "cardboard_kraft.png", 0.9)
	m_card_flat = Style.toon(Color("#b09a80"), "", 1.0, {"outline": 1.4})
	m_vine = Style.toon(Color("#4f8a3a"), "", 1.0, {"outline": 0.0})
	m_vleaf = Style.toon(Color("#7fb04a"), "", 1.0, {"outline": 0.0})
	m_mat = Style.toon(Color.WHITE, "mat.png", 1.0)
	m_dark = Style.toon(Color("#3a2620"), "", 1.0)
	m_metal = Style.toon(Color("#b9b3a2"), "", 1.0)
	m_leaf = Style.toon(Color("#4f7a4a"), "", 1.0)
	m_terra = Style.toon(Color("#a8563f"), "", 1.0, {"outline": 0.5})
	m_frame = Style.toon(Color.WHITE, "wood_shelf_grain.png", 0.6)
	m_frame.next_pass = Style.outline(0.6)
	var sm := StandardMaterial3D.new()
	sm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	sm.albedo_texture = load(Style.TEX + "sky.png")
	sm.albedo_color = Color(0.48, 0.34, 0.23)
	sm.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	m_glow = sm
	var skm := StandardMaterial3D.new()
	skm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	skm.albedo_texture = load(Style.TEX + "sky.png")
	skm.albedo_color = Color(0.78, 0.78, 0.78)
	skm.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	m_sky = skm
	_environment()
	_shell()
	_window_left()
	_desk()
	_desk_stacks()
	_shelf_wall()
	_shelf_top_props()
	_shelf_vines()
	_concept_wall_props()
	_ao_quad(Vector3(0.0, 0.008, -2.95), 7.4, 1.0, 0.55)
	_ao_quad(Vector3(0.0, 0.008, 0.5), 8.0, 2.2, 0.32)
	_overlay()
	_hud()
	_spawn_player()
	_depth_ink()

# ---------------------------------------------------------------- helpers
## Plant props from glb render black: give them our leaf/pot materials.
func _vine(from: Vector3, out: Vector3, segs: int, step: float) -> void:
	var p := from
	for i in segs:
		var seg := _cyl(0.009, step * 1.2, p + Vector3(0, -step * 0.5, 0), m_vine, Vector3.ZERO, 0.0)
		p += Vector3(out.x * 0.010, -step, out.z * 0.010)
		_box(Vector3(0.062, 0.010, 0.040), p + Vector3(rng.randf_range(-0.04, 0.04), 0.012, rng.randf_range(-0.04, 0.04)),
			(m_vine if i % 2 == 0 else m_vleaf), 1.0, Vector3(rng.randf_range(-34, 34), rng.randf_range(0, 360), rng.randf_range(-34, 34)), 0.0)
		_box(Vector3(0.052, 0.010, 0.034), p + Vector3(rng.randf_range(-0.04, 0.04), -0.015, rng.randf_range(-0.04, 0.04)),
			(m_vleaf if i % 2 == 0 else m_vine), 1.0, Vector3(rng.randf_range(-34, 34), rng.randf_range(0, 360), rng.randf_range(-34, 34)), 0.0)


func _dispenser(pos: Vector3) -> void:
	var shell := Style.toon(Color("#4a4a52"), "", 1.0, {"outline": 0.0})
	var cream := Style.toon(Color("#efe3c8"), "", 1.0, {"outline": 0.0})
	_box(Vector3(0.22, 0.045, 0.13), pos + Vector3(0, 0.022, 0), shell, 1.0, Vector3.ZERO, 0.0)
	_box(Vector3(0.028, 0.17, 0.10), pos + Vector3(0.085, 0.105, 0), shell, 1.0, Vector3.ZERO, 0.0)
	_box(Vector3(0.06, 0.012, 0.10), pos + Vector3(0.075, 0.19, 0), shell, 1.0, Vector3.ZERO, 0.0)
	_cyl(0.055, 0.042, pos + Vector3(-0.02, 0.085, 0), cream, Vector3(0, 0, 90), 0.0)
	_cyl(0.022, 0.048, pos + Vector3(-0.02, 0.085, 0), Style.toon(Color("#b98f4e"), "", 1.0, {"outline": 0.0}), Vector3(0, 0, 90), 0.0)
	_box(Vector3(0.14, 0.006, 0.05), pos + Vector3(0.02, 0.048, 0), cream, 1.0, Vector3(0, 0, -6), 0.0)


func _extra_leaves(center: Vector3, r: float, n: int) -> void:
	var a := Style.toon(Color("#4f8a3a"), "", 1.0, {"outline": 0.4})
	var b := Style.toon(Color("#7fb04a"), "", 1.0, {"outline": 0.4})
	var dk := Style.toon(Color("#35632a"), "", 1.0, {"outline": 0.0})
	for i in n:
		var ang := TAU * float(i) / float(n) + rng.randf_range(-0.35, 0.35)
		var dir := Vector3(cos(ang), rng.randf_range(0.35, 0.9), sin(ang)).normalized()
		var p := center + dir * rng.randf_range(r * 0.35, r * 0.85)
		var size := Vector3(0.115, 0.012, 0.072)
		var rot := Vector3(rng.randf_range(-38, 38), rad_to_deg(ang), rng.randf_range(-38, 38))
		_box(size, p, (a if i % 2 == 0 else b), 1.0, rot, 0.4)
		_box(size * Vector3(0.92, 0.5, 0.92), p - Vector3(0, 0.013, 0), dk, 1.0, rot, 0.0)


func _floor_plant(pos: Vector3) -> void:
	var h := 0.24
	_node(MeshLib.cone(0.10, 0.135, h, 16), m_terra, pos + Vector3(0, h * 0.5, 0))
	_cyl(0.145, 0.035, pos + Vector3(0, h - 0.005, 0), Style.toon(Color("#8f4526"), "", 1.0, {"outline": 0.5}), Vector3.ZERO, 0.5)
	_cyl(0.125, 0.012, pos + Vector3(0, h - 0.02, 0), Style.toon(Color("#4a2f1a"), "", 1.0, {"outline": 0.0}), Vector3.ZERO, 0.0)
	var la := Style.toon(Color("#4f8a3a"), "", 1.0, {"outline": 0.0})
	var lb := Style.toon(Color("#7fb04a"), "", 1.0, {"outline": 0.0})
	var ldk := Style.toon(Color("#35632a"), "", 1.0, {"outline": 0.0})
	for i in 10:
		var ang := TAU * float(i) / 10.0 + rng.randf_range(-0.2, 0.2)
		var rise := rng.randf_range(0.10, 0.34)
		var reach := rng.randf_range(0.06, 0.20)
		var p := pos + Vector3(cos(ang) * reach, h + rise, sin(ang) * reach)
		var size := Vector3(rng.randf_range(0.10, 0.15), 0.012, rng.randf_range(0.06, 0.09))
		var rot := Vector3(rng.randf_range(-34, 34), rad_to_deg(ang), rng.randf_range(-34, 34))
		_box(size, p, (la if i % 2 == 0 else lb), 1.0, rot, 0.0)
		_box(size * Vector3(0.9, 0.4, 0.9), p - Vector3(0, 0.012, 0), ldk, 1.0, rot, 0.0)
	# a short stem so the leaves are not floating
	_cyl(0.012, 0.30, pos + Vector3(0, h + 0.15, 0), Style.toon(Color("#3f6b30"), "", 1.0, {"outline": 0.0}), Vector3.ZERO, 0.0)


func _ring(center: Vector3, radius: float, segs: int, thick: float, mat: Material, outline := 0.6) -> void:
	var step := TAU / float(segs)
	for i in segs:
		var a := step * float(i)
		var p := center + Vector3(cos(a) * radius, sin(a) * radius, 0)
		_box(Vector3(thick * 2.0, thick * 2.4, 0.012), p, mat, 1.0, Vector3(0, 0, rad_to_deg(a) + 90.0), outline)


func _split_by_height(mi: MeshInstance3D, cut_y: float, mat_low: Material, mat_a: Material, mat_b: Material) -> void:
	var arr := mi.mesh.surface_get_arrays(0)
	var verts: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
	var low: Array = []
	var high_a: Array = []
	var high_b: Array = []
	for t in range(0, idx.size(), 3):
		var cy := (verts[idx[t]].y + verts[idx[t + 1]].y + verts[idx[t + 2]].y) / 3.0
		if cy < cut_y:
			low.append(idx[t]); low.append(idx[t + 1]); low.append(idx[t + 2])
		elif (t / 3) % 3 == 0:
			high_b.append(idx[t]); high_b.append(idx[t + 1]); high_b.append(idx[t + 2])
		else:
			high_a.append(idx[t]); high_a.append(idx[t + 1]); high_a.append(idx[t + 2])
	var out := ArrayMesh.new()
	for pair in [[low, mat_low], [high_a, mat_a], [high_b, mat_b]]:
		var ia := PackedInt32Array(pair[0])
		if ia.size() == 0:
			continue
		var a2 := arr.duplicate()
		a2[Mesh.ARRAY_INDEX] = ia
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a2)
		out.surface_set_material(out.get_surface_count() - 1, pair[1])
	mi.mesh = out


func _green_prop(path: String, pos: Vector3, target: float, yaw := 0.0, anchor := "top", pot := true) -> void:
	var wrap := _prop(path, pos, target, yaw, anchor)
	if wrap == null:
		return
	var ms: Array = []
	_tool_gather(wrap, ms)
	var leaf_a := Style.toon(Color("#4f8a3a"), "", 1.0, {"outline": 0.0})
	var leaf_b := Style.toon(Color("#7fb04a"), "", 1.0, {"outline": 0.0})
	var leaf_dk := Style.toon(Color("#35632a"), "", 1.0, {"outline": 0.0})
	for m in ms:
		var mi: MeshInstance3D = m
		var bb: AABB = mi.get_aabb()
		var cut := bb.position.y + bb.size.y * 0.34
		_split_by_height(mi, cut, (m_terra if pot else leaf_dk), leaf_a, leaf_b)


## Invisible collision box: the player must not fall through the room.
func _solid(size: Vector3, pos: Vector3) -> void:
	var b := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = size
	cs.shape = bs
	b.add_child(cs)
	b.position = pos
	add_child(b)

func _node(mesh: ArrayMesh, mat: Material, pos: Vector3, rot := Vector3.ZERO, outline := 8.0) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.position = pos
	mi.rotation_degrees = rot
	add_child(mi)
	if outline > 0.0:
		mi.add_child(Style.outline_node(mesh, 0, outline))
	return mi

func _box(size: Vector3, pos: Vector3, mat: Material, uv := 1.0, rot := Vector3.ZERO, outline := 8.0) -> MeshInstance3D:
	return _node(MeshLib.box(size, uv), mat, pos, rot, outline)

func _cyl(r: float, h: float, pos: Vector3, mat: Material, rot := Vector3.ZERO, outline := 8.0) -> MeshInstance3D:
	return _node(MeshLib.cylinder(r, h, 20, 1.0), mat, pos, rot, outline)

# ---------------------------------------------------------------- environment
func _environment() -> void:
	var we := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color("#eaf2f6")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("#9a8f98")
	e.ambient_light_energy = 0.86
	e.tonemap_mode = Environment.TONE_MAPPER_ACES
	e.tonemap_exposure = 0.68
	e.adjustment_enabled = true
	e.adjustment_saturation = 1.04
	e.adjustment_contrast = 1.16
	e.glow_enabled = true
	e.glow_intensity = 0.10
	e.glow_bloom = 0.0
	e.glow_hdr_threshold = 1.8
	we.environment = e
	add_child(we)

	# soft vignette so the illustrated frame reads like a printed page
	var vg := CanvasLayer.new()
	var vr := ColorRect.new()
	vr.set_anchors_preset(Control.PRESET_FULL_RECT)
	vr.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var vm := ShaderMaterial.new()
	vm.shader = load("res://fp/sh/vignette.gdshader")
	vm.set_shader_parameter("paper_tex", load("res://fp/tex/paper.png"))
	vr.material = vm
	vg.add_child(vr)
	add_child(vg)

	# mid-morning sun coming in through the window, from outside the back wall
	var sun := DirectionalLight3D.new()
	sun.light_color = Color("#ffeecb")
	sun.light_energy = 0.60
	sun.shadow_enabled = true
	sun.shadow_blur = 3.0
	sun.light_angular_distance = 2.2
	sun.directional_shadow_max_distance = 9.0
	sun.shadow_bias = 0.04
	sun.shadow_normal_bias = 2.5
	sun.rotation_degrees = Vector3(-38, 168, 0)
	add_child(sun)

	# skylight bounce: cool fill from the window side, no shadows
	var sky := DirectionalLight3D.new()
	sky.light_color = Color("#dfd4c4")
	sky.light_energy = 0.18
	sky.shadow_enabled = false
	sky.rotation_degrees = Vector3(-22, 172, 0)
	add_child(sky)

	# low lift inside the left bookcase so the back panel reads brown, not black
	var lift := OmniLight3D.new()
	lift.light_color = Color("#ffe0bb")
	lift.light_energy = 0.34
	lift.omni_range = 2.4
	lift.position = Vector3(-3.15, 1.35, -1.55)
	add_child(lift)
	# fill in front of the bookcases: shelf interiors must never read black
	var fill := OmniLight3D.new()
	fill.light_color = Color("#ffd9b0")
	fill.light_energy = 0.55
	fill.omni_range = 3.6
	fill.position = Vector3(-3.0, 1.5, -1.1)
	add_child(fill)
	var fill2 := OmniLight3D.new()
	fill2.light_color = Color("#ffd9b0")
	fill2.light_energy = 0.45
	fill2.omni_range = 3.2
	fill2.position = Vector3(2.6, 1.6, -2.6)
	add_child(fill2)
	# warm bounce off the floor so the undersides do not go muddy
	var cool := DirectionalLight3D.new()
	cool.light_color = Color("#a8bcd6")
	cool.light_energy = 0.22
	cool.shadow_enabled = false
	cool.rotation_degrees = Vector3(-18, 28, 0)
	add_child(cool)
	var bounce := DirectionalLight3D.new()
	bounce.light_color = Color("#ffc79a")
	bounce.light_energy = 0.20
	bounce.rotation_degrees = Vector3(58, -12, 0)
	add_child(bounce)

# ---------------------------------------------------------------- room shell
func _shell() -> void:
	_box(Vector3(ROOM_X * 2.0, 0.12, ROOM_Z * 2.0), Vector3(0, -0.06, 0), m_floor, 2.1, Vector3.ZERO, 0.0)
	# real collision so the room is walkable, not just a screenshot rig
	_solid(Vector3(ROOM_X * 2.0, 0.2, ROOM_Z * 2.0), Vector3(0, -0.1, 0))
	_solid(Vector3(ROOM_X * 2.0, ROOM_H, 0.2), Vector3(0, ROOM_H * 0.5, -ROOM_Z - 0.1))
	_solid(Vector3(ROOM_X * 2.0, ROOM_H, 0.2), Vector3(0, ROOM_H * 0.5, ROOM_Z + 0.1))
	_solid(Vector3(0.2, ROOM_H, ROOM_Z * 2.0), Vector3(-ROOM_X - 0.1, ROOM_H * 0.5, 0))
	_solid(Vector3(0.2, ROOM_H, ROOM_Z * 2.0), Vector3(ROOM_X + 0.1, ROOM_H * 0.5, 0))
	_box(Vector3(ROOM_X * 2.0, 0.12, ROOM_Z * 2.0), Vector3(0, ROOM_H + 0.06, 0), Style.toon(Color.WHITE, "plaster.png", 0.4), 0.5, Vector3.ZERO, 0.0)
	# left wall built around the window opening (cz -2.80, 1.30 x 1.44)
	_box(Vector3(0.2, ROOM_H, 5.65), Vector3(-ROOM_X, ROOM_H * 0.5, 0.675), m_wall, 0.34, Vector3.ZERO, 0.0)
	_box(Vector3(0.2, ROOM_H, 0.05), Vector3(-ROOM_X, ROOM_H * 0.5, -3.475), m_wall, 0.34, Vector3.ZERO, 0.0)
	_box(Vector3(0.2, 1.00, 1.30), Vector3(-ROOM_X, 0.50, -2.80), m_wall, 0.34, Vector3.ZERO, 0.0)
	_box(Vector3(0.2, 0.76, 1.30), Vector3(-ROOM_X, 2.82, -2.80), m_wall, 0.34, Vector3.ZERO, 0.0)
	_box(Vector3(0.2, ROOM_H, ROOM_Z * 2.0), Vector3(ROOM_X, ROOM_H * 0.5, 0), m_wall, 0.34, Vector3.ZERO, 0.0)
	_box(Vector3(ROOM_X * 2.0, ROOM_H, 0.2), Vector3(0, ROOM_H * 0.5, ROOM_Z), m_wall, 0.34, Vector3.ZERO, 0.0)
	# back wall: solid. The window lives on the LEFT wall, as in the concept.
	var z := -ROOM_Z
	_box(Vector3(ROOM_X * 2.0, ROOM_H, 0.2), Vector3(0, ROOM_H * 0.5, z), m_wall, 0.34, Vector3.ZERO, 0.0)
	# baseboards
	_box(Vector3(ROOM_X * 2.0, 0.14, 0.05), Vector3(0, 0.07, ROOM_Z - 0.11), m_frame, 0.6)
	_box(Vector3(0.05, 0.14, ROOM_Z * 2.0), Vector3(-ROOM_X + 0.11, 0.07, 0), m_frame, 0.6)
	_box(Vector3(0.05, 0.14, ROOM_Z * 2.0), Vector3(ROOM_X - 0.11, 0.07, 0), m_frame, 0.6)
	_box(Vector3(ROOM_X * 2.0, 0.14, 0.05), Vector3(0, 0.07, -ROOM_Z + 0.11), m_frame, 0.6)

func _window() -> void:
	var z := -ROOM_Z + 0.02
	var x := -1.05
	# warm daylight panel behind the frame
	_node(MeshLib.plane(Vector2(1.9, 1.5)), m_sky, Vector3(x, 1.8, z + 0.02), Vector3.ZERO, 0.0)
	# frame
	_box(Vector3(2.06, 0.09, 0.1), Vector3(x, 2.585, z + 0.06), m_frame, 0.6)
	_box(Vector3(2.06, 0.09, 0.1), Vector3(x, 1.03, z + 0.06), m_frame, 0.6)
	_box(Vector3(0.09, 1.6, 0.1), Vector3(x - 0.98, 1.8, z + 0.06), m_frame, 0.6)
	_box(Vector3(0.09, 1.6, 0.1), Vector3(x + 0.98, 1.8, z + 0.06), m_frame, 0.6)
	_box(Vector3(0.06, 1.5, 0.06), Vector3(x, 1.8, z + 0.06), m_frame, 0.6)
	_box(Vector3(1.9, 0.06, 0.06), Vector3(x, 1.8, z + 0.06), m_frame, 0.6)
	_prop(A_POT, Vector3(x + 0.74, 1.03, z + 0.2), 0.46, 20)
	# sill
	_box(Vector3(2.16, 0.07, 0.22), Vector3(x, 1.0, z + 0.12), m_frame, 0.6)
	var spill := SpotLight3D.new()
	spill.light_color = Color("#ff9a2e")
	spill.light_energy = 1.15
	spill.spot_range = 7.0
	spill.spot_angle = 54.0
	spill.spot_angle_attenuation = 0.6
	spill.position = Vector3(x, 2.05, z + 1.6)
	spill.rotation_degrees = Vector3(-52, 0, 0)
	add_child(spill)

# ---------------------------------------------------------------- furniture
func _sorting_table() -> void:
	var c := Vector3(-1.7, 0.0, -1.5)
	_box(Vector3(2.7, 0.08, 1.2), c + Vector3(0, 0.78, 0), m_wood, 0.55)
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			_box(Vector3(0.1, 0.74, 0.1), c + Vector3(sx * 1.24, 0.37, sz * 0.5), m_wood, 0.55)
	# apron
	_box(Vector3(2.5, 0.09, 0.06), c + Vector3(0, 0.7, 0.53), m_wood, 0.55)
	_box(Vector3(2.5, 0.09, 0.06), c + Vector3(0, 0.7, -0.53), m_wood, 0.55)
	_pile(c + Vector3(0, 0.82, -0.05), 2.45, 0.7, 6, 4, 6, 10)
	# six loose hero tapes on the open front of the table, faces up and readable
	for i in 6:
		var t := Cassette.single(HERO_COLORS[i % HERO_COLORS.size()])
		t.position = c + Vector3(-1.02 + float(i) * 0.41 + rng.randf_range(-0.02, 0.02), 0.828,
			0.455 + rng.randf_range(-0.03, 0.03))
		t.rotation_degrees = Vector3(0, rng.randf_range(15, 30) * (1.0 if i % 2 == 0 else -1.0), 0)
		t.scale = Vector3(1.9, 1.9, 1.9)
		add_child(t)
	# right half of the table: more loose hero tapes, faces up and readable
	for i in 5:
		var t2 := Cassette.single(HERO_COLORS[(i + 3) % HERO_COLORS.size()])
		t2.position = c + Vector3(0.34 + float(i) * 0.29, 0.826, 0.40 + rng.randf_range(-0.03, 0.03))
		t2.rotation_degrees = Vector3(0, rng.randf_range(20, 35) * (1.0 if i % 2 == 0 else -1.0), 0)
		t2.scale = Vector3(1.7, 1.7, 1.7)
		add_child(t2)
	# three tall stacks in the foreground: the cassette read must survive at distance
	for i in 3:
		_flat_stack(c + Vector3(-0.95 + float(i) * 0.62, 0.82, 0.10), rng.randi_range(7, 9))
	# dense wall of tapes along the front edge, as in the concept's foreground
	var wxf: Array = []
	var wcl: Array = []
	var wx := c.x - 1.18
	while wx < c.x + 1.18:
		for k in rng.randi_range(9, 14):
			wxf.append(Transform3D(Basis(Vector3.UP, rng.randf_range(-0.05, 0.05)),
				Vector3(wx + rng.randf_range(-0.004, 0.004), 0.82 + Cassette.H * 0.5 + Cassette.H * 1.03 * k,
					c.z + 0.29 + rng.randf_range(-0.008, 0.008))))
			wcl.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
		wx += Cassette.W + 0.005
	add_child(Cassette.multi(wxf, wcl))
	# single tapes laid flat along the front edge: the cassette detail is the hero
	var sxf: Array = []
	var scl: Array = []
	for i in 6:
		sxf.append(Transform3D(Basis(Vector3.UP, rng.randf_range(-0.5, 0.5)),
			Vector3(c.x - 1.02 + 0.41 * float(i) + rng.randf_range(-0.03, 0.03), 0.82 + Cassette.H * 0.5,
				c.z + 0.545 + rng.randf_range(-0.02, 0.02))))
		scl.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
	add_child(Cassette.multi(sxf, scl))

func _pile(center: Vector3, span_x: float, span_z: float, cols := 5, rows := 3, hmin := 8, hmax := 12) -> void:
	var xforms: Array = []
	var colors: Array = []
	for ix in cols:
		for iz in rows:
			var px := center.x - span_x * 0.5 + span_x * (float(ix) + 0.5) / float(cols)
			var pz := center.z - span_z * 0.5 + span_z * (float(iz) + 0.5) / float(rows)
			var h := rng.randi_range(hmin, hmax)
			var yaw := rng.randf_range(-0.35, 0.35)
			for k in h:
				var t := Transform3D(Basis(Vector3.UP, yaw + rng.randf_range(-0.1, 0.1)),
					Vector3(px + rng.randf_range(-0.012, 0.012), center.y + Cassette.H * 0.5 + Cassette.H * 1.03 * k,
						pz + rng.randf_range(-0.012, 0.012)))
				xforms.append(t)
				colors.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
	add_child(Cassette.multi(xforms, colors))

func _side_table() -> void:
	var c := Vector3(1.35, 0.0, -2.05)
	_box(Vector3(1.5, 0.08, 0.9), c + Vector3(0, 0.76, 0), m_wood, 0.55)
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			_box(Vector3(0.09, 0.72, 0.09), c + Vector3(sx * 0.64, 0.36, sz * 0.36), m_wood, 0.55)
	# open cardboard box with tapes
	_open_box(c + Vector3(-0.32, 0.8, 0.02), Vector3(0.5, 0.24, 0.36), 0.0)
	_open_box(c + Vector3(0.4, 0.8, -0.1), Vector3(0.44, 0.22, 0.34), 0.5)
	# blue bin
	_box(Vector3(0.42, 0.26, 0.32), c + Vector3(0.05, 0.93, 0.24), Style.toon(Color("#4d7fa8"), "", 1.0), 1.0)
	var lamp_head := _prop(A_LAMP, c + Vector3(-0.52, 0.80, -0.30), 0.40, 25)
	_desk_lamp_light(c + Vector3(-0.52, 0.80, -0.30))
	_bin_tapes(c + Vector3(0.05, 0.95, 0.24), 0.36, 0.26)
	_boombox(Vector3(0.42, 0.805, -2.30))
	_dispenser(Vector3(0.78, 0.80, -1.80))

func _bin_tapes(center: Vector3, w: float, d: float) -> void:
	var xforms: Array = []
	var colors: Array = []
	for i in 26:
		var p := center + Vector3(rng.randf_range(-w * 0.5, w * 0.5), Cassette.H * 0.5 + Cassette.H * 1.03 * (i / 6), rng.randf_range(-d * 0.5, d * 0.5))
		xforms.append(Transform3D(Basis(Vector3.UP, rng.randf_range(-0.7, 0.7)), p))
		colors.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
	add_child(Cassette.multi(xforms, colors))

func _open_box(pos: Vector3, size: Vector3, yaw: float) -> void:
	var b := _box(size, pos + Vector3(0, size.y * 0.5, 0), m_card_flat, 1.0, Vector3(0, rad_to_deg(yaw), 0))
	# a thin rim instead of flaps: flaps read as loose planks from a distance
	for f in [
		[Vector3(size.x + 0.012, 0.010, 0.008), Vector3(0, size.y * 0.5, -size.z * 0.5)],
		[Vector3(size.x + 0.012, 0.010, 0.008), Vector3(0, size.y * 0.5, size.z * 0.5)],
		[Vector3(0.008, 0.010, size.z), Vector3(-size.x * 0.5, size.y * 0.5, 0)],
		[Vector3(0.008, 0.010, size.z), Vector3(size.x * 0.5, size.y * 0.5, 0)],
	]:
		var rim := MeshInstance3D.new()
		rim.mesh = MeshLib.box(f[0], 0.9)
		rim.material_override = Style.toon(Color("#6a4a2c"), "", 1.0, {"outline": 0.0})
		rim.position = f[1]
		b.add_child(rim)
		rim.add_child(Style.outline_node(rim.mesh, 0, 8.0))
	# a few tapes poking out
	var xforms: Array = []
	var colors: Array = []
	for i in 8:
		xforms.append(Transform3D(Basis(Vector3.FORWARD, PI * 0.5).rotated(Vector3.UP, yaw),
			pos + Vector3(-size.x * 0.26 + float(i) * size.x * 0.11, size.y * 0.86, rng.randf_range(-size.z * 0.15, size.z * 0.15))))
		colors.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
	add_child(Cassette.multi(xforms, colors))

func _shelves() -> void:
	var x := ROOM_X - 0.28
	var z0 := -2.4
	var z1 := 1.4
	var h := 2.5
	var depth := 0.34
	# sides + back + boards
	_box(Vector3(depth, h, 0.06), Vector3(x, h * 0.5, z0), m_shelf, 0.6)
	_box(Vector3(depth, h, 0.06), Vector3(x, h * 0.5, z1), m_shelf, 0.6)
	_box(Vector3(0.05, h, z1 - z0), Vector3(x + depth * 0.45, h * 0.5, (z0 + z1) * 0.5), m_shelf, 0.6)
	# back panel + dividers: the unit needs depth, not a flat painted face
	_box(Vector3(0.04, h, z1 - z0), Vector3(x + depth * 0.62, h * 0.5, (z0 + z1) * 0.5), Style.toon(Color("#4a2c1c"), "wood_shelf.png", 0.7), 0.7)
	for dz in [-0.95, 0.1]:
		_box(Vector3(depth, h, 0.045), Vector3(x, h * 0.5, (z0 + z1) * 0.5 + dz), m_shelf, 0.6)
	_box(Vector3(depth + 0.06, 0.12, z1 - z0 + 0.1), Vector3(x, 0.06, (z0 + z1) * 0.5), m_shelf, 0.6)
	_box(Vector3(depth + 0.08, 0.09, z1 - z0 + 0.14), Vector3(x, h + 0.03, (z0 + z1) * 0.5), m_shelf, 0.6)
	var levels := [0.06, 0.44, 0.82, 1.20, 1.58, 1.96, 2.34]
	var xforms: Array = []
	var colors: Array = []
	for i in levels.size():
		_box(Vector3(depth, 0.05, z1 - z0), Vector3(x, levels[i], (z0 + z1) * 0.5), m_shelf, 0.6)
		if i == levels.size() - 1:
			continue
		# rows of tapes standing on each board, spine out
		_books(Vector3(x - 0.02, levels[i] + 0.025, z0 + 0.05), rng.randi_range(9, 13))
		var z := z0 + 0.34
		while z < z1 - 0.4:
			var n := rng.randi_range(3, 12)
			for k in n:
				var t := Transform3D(Basis(Vector3.FORWARD, PI * 0.5).rotated(Vector3.UP, PI * 0.5 + rng.randf_range(-0.02, 0.02)),
					Vector3(x - 0.02, levels[i] + 0.026 + Cassette.W * 0.5, z))
				xforms.append(t)
				colors.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
				z += 0.0135
				if z >= z1 - 0.4:
					break
			z += rng.randf_range(0.02, 0.09)
		_books(Vector3(x - 0.02, levels[i] + 0.025, z1 - 0.42), rng.randi_range(11, 15))
		for k in 2:
			_flat_stack(Vector3(x + 0.06, levels[i] + 0.025, z0 + rng.randf_range(0.45, z1 - z0 - 0.55)), rng.randi_range(10, 17))
		for k in 2:
			_flat_stack(Vector3(x + 0.1, levels[i] + 0.025, z0 + rng.randf_range(0.15, z1 - z0 - 0.5)), rng.randi_range(8, 14))
	add_child(Cassette.multi(xforms, colors))
	# boombox on top
	_boombox(Vector3(x - 0.02, h + 0.06, 0.4))

func _boombox(pos: Vector3) -> void:
	_box(Vector3(0.34, 0.16, 0.12), pos + Vector3(0, 0.08, 0), m_dark, 1.0)
	for s in [-1.0, 1.0]:
		_cyl(0.055, 0.03, pos + Vector3(s * 0.1, 0.08, 0.065), m_metal, Vector3(90, 0, 0))
	_box(Vector3(0.15, 0.095, 0.008), pos + Vector3(0, 0.085, 0.061), Style.toon(Color("#22222a"), "", 1.0, {"outline": 0.0}), 1.0, Vector3.ZERO, 0.0)
	_box(Vector3(0.10, 0.05, 0.010), pos + Vector3(0, 0.085, 0.064), m_cream, 1.0, Vector3.ZERO, 0.0)
	_cyl(0.017, 0.012, pos + Vector3(0.125, 0.115, 0.062), Style.toon(Color("#d8cbb0"), "", 1.0, {"outline": 0.0}), Vector3(90, 0, 0), 0.0)
	_box(Vector3(0.05, 0.055, 0.02), pos + Vector3(0, 0.1, 0.065), m_cream, 1.0)
	_box(Vector3(0.18, 0.02, 0.02), pos + Vector3(0, 0.19, 0), m_dark, 1.0)

func _workbench() -> void:
	var c := Vector3(2.75, 0.0, 1.75)
	_box(Vector3(1.9, 0.09, 0.85), c + Vector3(0, 0.82, 0), m_wood, 0.55)
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			_box(Vector3(0.1, 0.78, 0.1), c + Vector3(sx * 0.86, 0.39, sz * 0.34), m_wood, 0.55)
	_box(Vector3(1.9, 0.06, 0.06), c + Vector3(0, 0.7, -0.38), m_wood, 0.55)
	# cutting mat
	_box(Vector3(0.9, 0.012, 0.55), c + Vector3(-0.15, 0.872, 0.02), m_mat, 1.6, Vector3.ZERO, 1.2)
	# cassette under repair
	var tape := Cassette.single(Color("#c8463c"))
	tape.position = c + Vector3(-0.16, 0.9, 0.02)
	tape.rotation_degrees = Vector3(0, 12, 0)
	add_child(tape)
	# tape rolls
	_cyl(0.055, 0.03, c + Vector3(0.42, 0.885, -0.16), m_cream, Vector3.ZERO)
	_cyl(0.032, 0.031, c + Vector3(0.42, 0.887, -0.16), Style.toon(Color("#d9b98a"), "", 1.0), Vector3.ZERO)
	_cyl(0.04, 0.03, c + Vector3(0.5, 0.885, 0.12), Style.toon(Color("#8fa8bd"), "", 1.0), Vector3.ZERO)
	# scissors
	_box(Vector3(0.15, 0.006, 0.016), c + Vector3(0.3, 0.88, 0.26), m_metal, 1.0, Vector3(0, 18, 0), 0.5)
	_box(Vector3(0.15, 0.006, 0.016), c + Vector3(0.3, 0.885, 0.28), m_metal, 1.0, Vector3(0, 26, 0), 0.5)
	_cyl(0.008, 0.09, c + Vector3(0.56, 0.9, 0.26), Style.toon(Color("#d9832f"), "", 1.0), Vector3(0, 0, 78), 0.5)
	# lamp
	_cyl(0.09, 0.03, c + Vector3(-0.62, 0.88, -0.26), m_dark, Vector3.ZERO)
	_cyl(0.013, 0.46, c + Vector3(-0.62, 1.1, -0.26), m_dark, Vector3.ZERO, 0.6)
	_node(MeshLib.cone(0.15, 0.055, 0.13, 20), Style.toon(Color("#3f6f6a"), "", 1.0), c + Vector3(-0.62, 1.35, -0.2), Vector3(-14, 0, 0))
	_node(MeshLib.plane(Vector2(0.2, 0.2)), m_glow, c + Vector3(-0.62, 1.29, -0.2), Vector3(0, 0, 0), 0.0)
	var lamp := OmniLight3D.new()
	lamp.light_color = Color("#ffcf8a")
	lamp.light_energy = 0.7
	lamp.omni_range = 2.6
	lamp.position = c + Vector3(-0.62, 1.25, -0.2)
	add_child(lamp)

func _props() -> void:
	# posters on the left wall
	_poster(Vector3(-ROOM_X + 0.11, 1.85, -1.4), Vector3(0, 90, 0), "poster_a.png", Vector2(0.62, 0.82))
	_poster(Vector3(-ROOM_X + 0.11, 1.62, -0.5), Vector3(0, 90, 0), "poster_b.png", Vector2(0.5, 0.66))
	_poster(Vector3(-ROOM_X + 0.11, 2.05, 1.35), Vector3(0, 90, 0), "poster_c.png", Vector2(0.58, 0.76))
	_poster(Vector3(-ROOM_X + 0.11, 1.5, 2.35), Vector3(0, 90, 0), "poster_a.png", Vector2(0.46, 0.6))
	# clock: CC0 ring behind, drawn cream face + hands in front so it reads
	var cpos := Vector3(-3.05, 2.02, -ROOM_Z + 0.115)
	_prop(A_CLOCK, cpos + Vector3(0, 0, -0.01), 0.52, -90, "center", true)
	_cyl(0.212, 0.012, cpos, Style.toon(Color("#f3e6c4"), "", 1.0, {"unlit": true, "outline": 0.0}), Vector3(90, 0, 0), 0.0)
	_box(Vector3(0.012, 0.095, 0.006), cpos + Vector3(0, 0.040, 0.012), Style.toon(Color("#241610"), "", 1.0), 1.0, Vector3.ZERO, 0.0)
	_box(Vector3(0.012, 0.006, 0.075), cpos + Vector3(0, 0.0, 0.050), Style.toon(Color("#241610"), "", 1.0), 1.0, Vector3.ZERO, 0.0)
	_cyl(0.014, 0.02, cpos + Vector3(0, 0, 0.016), Style.toon(Color("#241610"), "", 1.0), Vector3(90, 0, 0), 0.0)
	# plants
	# warm bounce in the front-left corner: without it the crates there sit in
	# deep shadow and read as one solid black block
	var bounce := OmniLight3D.new()
	bounce.light_color = Color("#ffd9ab")
	bounce.light_energy = 0.55
	bounce.omni_range = 4.2
	bounce.omni_attenuation = 1.4
	bounce.shadow_enabled = false
	bounce.position = Vector3(-2.75, 1.15, 1.15)
	add_child(bounce)
	_plant(Vector3(-3.5, 0.0, 2.6))
	_plant(Vector3(3.6, 0.0, -3.0))
	# boxes on the floor
	_open_box(Vector3(-3.05, 0.0, 1.45), Vector3(0.62, 0.34, 0.46), 0.2)
	_open_box(Vector3(-2.1, 0.0, 2.9), Vector3(0.5, 0.28, 0.4), -0.35)
	_box(Vector3(0.5, 0.4, 0.42), Vector3(-3.3, 0.2, 1.6), m_card_flat, 0.9, Vector3(0, 14, 0))
	_box(Vector3(0.5, 0.4, 0.42), Vector3(-3.32, 0.6, 1.62), m_card_flat, 0.9, Vector3(0, -8, 0))
	# blue storage crates, straight from the concept palette
	_box(Vector3(0.52, 0.34, 0.42), Vector3(2.35, 0.17, 2.45), Style.toon(Color("#3f7fb0"), "cardboard.png", 0.8), 0.9, Vector3(0, 12, 0))
	_box(Vector3(0.5, 0.32, 0.4), Vector3(2.3, 0.5, 2.5), Style.toon(Color("#2f8f92"), "cardboard.png", 0.8), 0.9, Vector3(0, -8, 0))
	# rug

## A run of books standing on a shelf: real boxes with varied height and lean.
func _books(pos: Vector3, count: int, along_z: bool = true) -> void:
	for i in count:
		var h := rng.randf_range(0.22, 0.345)
		var t := rng.randf_range(0.009, 0.018)
		var d := rng.randf_range(0.085, 0.11)
		var off := rng.randf_range(-0.004, 0.004)
		var lean := rng.randf_range(-3.0, 3.0)
		var col: Color = BOOKS[rng.randi_range(0, BOOKS.size() - 1)]
		var size := Vector3(t, h, d) if along_z else Vector3(d, h, t)
		var p := pos + (Vector3(0, h * 0.5, float(i) * 0.0205 + off) if along_z else Vector3(float(i) * 0.0205 + off, h * 0.5, 0))
		_box(size, p, Style.toon(col, "paper.png", 0.6), 1.0, Vector3(0, 0, lean), 0.6)



## Place an imported CC0 model: normalise scale, sit it on a surface, keep its
## own colours but shade it with the room's toon material.
func _prop(path: String, pos: Vector3, target: float, yaw := 0.0, anchor := "bottom", keep_materials := false) -> Node3D:
	var packed: PackedScene = load(path)
	if packed == null:
		print("PROP FAIL ", path)
		return null
	var wrap := Node3D.new()
	wrap.set_meta("glb", path)
	add_child(wrap)
	wrap.global_position = pos
	wrap.rotation.y = deg_to_rad(yaw)
	var inst: Node = packed.instantiate()
	wrap.add_child(inst)
	var ms: Array = []
	_tool_gather(inst, ms)
	if ms.is_empty():
		print("PROP EMPTY ", path)
		return wrap
	var box := AABB()
	var first := true
	for m in ms:
		var b: AABB = m.global_transform * m.mesh.get_aabb()
		box = b if first else box.merge(b)
		first = false
	var sz: float = max(box.size.x, max(box.size.y, box.size.z))
	var sc: float = target / max(sz, 0.0001)
	for m in ms:
		m.mesh = Style.mesh_with_normals(m.mesh)
		m.scale = m.scale * sc
		for si in m.mesh.get_surface_count():
			if keep_materials:
				continue
			var src = m.mesh.surface_get_material(si)
			var col := Color("#cfc4b0")
			if src is BaseMaterial3D:
				col = src.albedo_color
			var mat: ShaderMaterial = Style.toon(col, "", 1.0, {"outline": 0.8})
			if src is BaseMaterial3D and src.albedo_texture != null:
				mat = mat.duplicate()
				mat.set_shader_parameter("tex", src.albedo_texture)
				mat.set_shader_parameter("use_tex", true)
			m.set_surface_override_material(si, mat)
	var box2 := AABB()
	var first2 := true
	for m in ms:
		var b2: AABB = m.global_transform * m.mesh.get_aabb()
		box2 = b2 if first2 else box2.merge(b2)
		first2 = false
	var d := Vector3.ZERO
	d.x = pos.x - box2.get_center().x
	d.z = pos.z - box2.get_center().z
	if anchor == "top":
		d.y = pos.y - box2.position.y - box2.size.y
	elif anchor == "center":
		d.y = pos.y - box2.get_center().y
	else:
		d.y = pos.y - box2.position.y
	wrap.global_position += d
	return wrap


func _tool(path: String, pos: Vector3, rot: Vector3, sc: float, mats: Array) -> void:
	var packed: PackedScene = load(path)
	if packed == null:
		print("TOOL LOAD FAIL ", path)
		return
	var inst: Node = packed.instantiate()
	add_child(inst)
	var ms: Array = []
	_tool_gather(inst, ms)
	for m in ms:
		m.mesh = Style.mesh_with_normals(m.mesh)
		m.global_position = pos
		m.rotation_degrees = rot
		m.scale = Vector3(sc, sc, sc)
		for si in m.mesh.get_surface_count():
			var mat: Material = mats[si] if si < mats.size() else mats[mats.size() - 1]
			m.set_surface_override_material(si, mat)


func _tool_gather(n: Node, out: Array) -> void:
	for c in n.get_children():
		if c is MeshInstance3D and c.mesh != null:
			out.append(c)
		_tool_gather(c, out)


func _poster(pos: Vector3, rot: Vector3, tex: String, size: Vector2) -> void:
	var mi := MeshInstance3D.new()
	mi.mesh = MeshLib.plane(size)
	mi.material_override = Style.toon(Color("#d7b189"), tex, 1.0, {"outline": 3.6, "emission": 0.10})
	mi.position = pos
	mi.rotation_degrees = rot
	add_child(mi)

func _plant(pos: Vector3) -> void:
	# terracotta pot: tapered body, rim, soil top. No glb: its pot and leaves share
	# one surface, so they cannot be coloured separately.
	var body := Style.toon(Color("#9c7458"), "", 1.0, {"outline": 0.5, "emission": 0.16})
	var rim := Style.toon(Color("#8a5c42"), "", 1.0, {"outline": 0.5, "emission": 0.16})
	_node(MeshLib.cone(0.105, 0.135, 0.24, 20), body, pos + Vector3(0, 0.12, 0))
	_cyl(0.150, 0.045, pos + Vector3(0, 0.245, 0), rim, Vector3.ZERO, 0.5)
	_cyl(0.132, 0.012, pos + Vector3(0, 0.264, 0), Style.toon(Color("#4a2f1a"), "", 1.0, {"outline": 0.0}), Vector3.ZERO, 0.0)
	# leaves on short petioles, two stems, two greens
	var g := [Style.toon(Color("#3f7a3a"), "", 1.0, {"outline": 0.0}), Style.toon(Color("#77a94c"), "", 1.0, {"outline": 0.0})]
	var stems := [[0.34, Vector3(-0.035, 0.0, 0.02), 7], [0.20, Vector3(0.055, 0.0, -0.03), 4]]
	for si in stems.size():
		var hh: float = stems[si][0]
		var off: Vector3 = stems[si][1]
		var n: int = stems[si][2]
		var root: Vector3 = pos + Vector3(0, 0.26, 0) + off
		_cyl(0.010, hh, root + Vector3(0, hh * 0.5, 0), g[0], Vector3.ZERO, 0.0)
		for i in n:
			var t: float = 0.30 + 0.66 * float(i) / float(max(n - 1, 1))
			var at: Vector3 = root + Vector3(0, hh * t, 0)
			var ang: float = TAU * float(i) / float(n) + float(si) * 0.9
			var dir := Vector3(cos(ang), 0, sin(ang))
			var pet := 0.045
			_box(Vector3(pet, 0.007, 0.007), at + dir * (pet * 0.5), g[0], 1.0, Vector3(0, -rad_to_deg(ang), 0), 0.0)
			var leaf := MeshInstance3D.new()
			leaf.mesh = MeshLib.box(Vector3(rng.randf_range(0.13, 0.17), 0.008, rng.randf_range(0.055, 0.075)), 1.0)
			leaf.material_override = g[i % 2]
			leaf.position = at + dir * (pet + 0.055)
			leaf.rotation_degrees = Vector3(0, -rad_to_deg(ang), rng.randf_range(-34, 34))
			add_child(leaf)


## Upright cassette slabs standing on a cardboard box, as the concept stacks them.
func _box_tapes(center: Vector3, w: float, d: float) -> void:
	var cols := [Color("#c0392b"), Color("#2f6fa8"), Color("#3f7a3a"), Color("#c99a2e"), Color("#efe3c8")]
	for i in 3:
		var tx: float = center.x - w * 0.26 + float(i) * w * 0.26
		_box(Vector3(0.060, 0.100, 0.015), Vector3(tx, center.y + 0.035, center.z + rng.randf_range(-0.03, 0.03)),
			Style.toon(cols[(i + int(center.x * 10.0)) % cols.size()], "", 1.0, {"outline": 0.6}), 1.0,
			Vector3(0, rng.randf_range(-9, 9), 0), 0.0)


## Fake ambient occlusion: a soft dark blob on the floor under an object.
## SSAO is not available on the Compatibility renderer, so the grounding comes
## from these cards plus the shadow map.
func _ao_quad(pos: Vector3, sx: float, sz: float, strength := 0.55) -> void:
	var mi := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(sx, sz)
	mi.mesh = pm
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_MIX
	m.albedo_texture = load("res://fp/tex/ao.png")
	m.albedo_color = Color(1, 1, 1, strength)
	m.no_depth_test = false
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	mi.material_override = m
	mi.position = pos
	add_child(mi)


## Depth-aware ink as a full-screen quad in front of the camera. This is the
## only way to reach the depth buffer on the Compatibility renderer.
func _depth_ink() -> void:
	var mi := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(2.0, 2.0)
	mi.mesh = q
	mi.extra_cull_margin = 16384.0
	var m := ShaderMaterial.new()
	m.shader = load("res://fp/sh/ink_depth.gdshader")
	m.render_priority = 127
	mi.material_override = m
	mi.position = Vector3(0, 0, -0.5)
	# cover the whole frustum at 0.5 m for the current fov/aspect
	var h := 2.0 * 0.5 * tan(deg_to_rad(52.0 * 0.5))
	var w := h * (16.0 / 9.0)
	mi.scale = Vector3(w * 0.5, h * 0.5, 1.0)
	cam.add_child(mi)

func _overlay() -> void:
	var il := CanvasLayer.new()
	il.layer = 1
	var ink := ColorRect.new()
	ink.set_anchors_preset(Control.PRESET_FULL_RECT)
	ink.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var im := ShaderMaterial.new()
	im.shader = load("res://fp/sh/ink_post.gdshader")
	# the line now comes from the depth pass; this pass only grades the colour
	im.set_shader_parameter("strength", 0.0)
	ink.material = im
	il.add_child(ink)
	add_child(il)

	var cl := CanvasLayer.new()
	var tr := TextureRect.new()
	tr.texture = load(Style.TEX + "overlay.png")
	tr.set_anchors_preset(Control.PRESET_FULL_RECT)
	tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	tr.stretch_mode = TextureRect.STRETCH_SCALE
	tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tr.modulate = Color(1, 1, 1, 0.28)
	var cm := CanvasItemMaterial.new()
	cm.blend_mode = CanvasItemMaterial.BLEND_MODE_MUL
	tr.material = cm
	cl.add_child(tr)
	add_child(cl)

func _spawn_player() -> void:
	player = CharacterBody3D.new()
	player.set_script(load("res://fp/player.gd"))
	player.position = Vector3(0.0, 0.0, 2.35)
	add_child(player)
	cam = player.cam
	player.rotation_degrees = Vector3(0, 180, 0)
	cam.position.y = 1.78
	cam.rotation.x = -0.17


# ---------------------------------------------------------------- left-wall counter
func _counter() -> void:
	var x := -ROOM_X + 0.42
	var z0 := -0.9
	var z1 := 1.5
	var len := z1 - z0
	var cz := (z0 + z1) * 0.5
	# cabinet body with drawer fronts
	_box(Vector3(0.62, 0.72, len), Vector3(x, 0.36, cz), m_wood, 0.55)
	_box(Vector3(0.72, 0.07, len + 0.08), Vector3(x, 0.755, cz), m_wood, 0.55)
	for i in 4:
		var dz := z0 + len * (float(i) + 0.5) / 4.0
		_box(Vector3(0.03, 0.2, len / 4.0 - 0.05), Vector3(x + 0.32, 0.6, dz), m_wood, 0.6)
		_box(Vector3(0.03, 0.2, len / 4.0 - 0.05), Vector3(x + 0.32, 0.36, dz), m_wood, 0.6)
		_cyl(0.014, 0.06, Vector3(x + 0.35, 0.6, dz), m_metal, Vector3(90, 0, 0), 1.2)
	# tapes piled along the counter top
	_pile(Vector3(x, 0.79, cz), 0.5, len - 0.15, 2, 7, 4, 8)
	# wall shelf above it, spine-out tapes
	var sy := 1.62
	_box(Vector3(0.3, 0.05, len - 0.2), Vector3(x + 0.02, sy, cz), m_shelf, 0.6)
	var xf: Array = []
	var cl: Array = []
	var z := z0 + 0.1
	while z < z1 - 0.1:
		var n := rng.randi_range(4, 14)
		for k in n:
			xf.append(Transform3D(Basis(Vector3.FORWARD, PI * 0.5), Vector3(x + 0.1, sy + 0.03 + Cassette.W * 0.5, z)))
			cl.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
			z += 0.0135
			if z >= z1 - 0.1:
				break
		z += rng.randf_range(0.03, 0.1)
	add_child(Cassette.multi(xf, cl))
	# a run of books on the same wall shelf: the concept always mixes books in
	_books(Vector3(x - 0.04, sy + 0.025, cz - 0.55), 9)
	_books(Vector3(x - 0.04, sy + 0.025, cz + 0.62), 7)
	# a small plant and a box of loose tapes on the counter ends
	_plant(Vector3(x + 0.05, 0.79, z1 + 0.05))
	_open_box(Vector3(x + 0.02, 0.79, z0 - 0.35), Vector3(0.44, 0.22, 0.34), 0.1)


func _left_shelf() -> void:
	# a warm fill so the shelf interior is not a black void behind the tapes
	var fill := OmniLight3D.new()
	fill.light_color = Color("#ffd7a6")
	fill.light_energy = 0.65
	fill.omni_range = 4.0
	fill.omni_attenuation = 1.2
	fill.shadow_enabled = false
	fill.position = Vector3(-ROOM_X + 1.05, 1.85, -1.25)
	add_child(fill)
	var x := -ROOM_X + 0.42
	var z0 := -2.4
	var z1 := -0.1
	var len := z1 - z0
	var cz := (z0 + z1) * 0.5
	var h := 2.35
	# solid carcass: back, sides, top, so it reads as furniture and not a floating frame
	_box(Vector3(0.05, h, len), Vector3(x - 0.19, h * 0.5, cz), Style.toon(Color("#8a7050"), "", 1.0, {"emission": 0.10, "outline": 0.0}), 0.6)
	_box(Vector3(0.4, h, 0.05), Vector3(x, h * 0.5, z0), m_shelf, 0.6)
	_box(Vector3(0.4, h, 0.05), Vector3(x, h * 0.5, z1), m_shelf, 0.6)
	_box(Vector3(0.42, 0.06, len + 0.1), Vector3(x, h + 0.02, cz), m_shelf, 0.6)
	var levels := [0.06, 0.44, 0.82, 1.20, 1.58, 1.96]
	var xf: Array = []
	var cl: Array = []
	for i in levels.size():
		_box(Vector3(0.4, 0.05, len), Vector3(x, levels[i], cz), m_shelf, 0.6)
		if i == levels.size() - 1:
			continue
		var z := z0 + 0.09
		while z < z1 - 0.09:
			var n := rng.randi_range(3, 12)
			for k in n:
				xf.append(Transform3D(Basis(Vector3.FORWARD, PI * 0.5),
					Vector3(x + 0.12, levels[i] + 0.026 + Cassette.W * 0.5, z)))
				cl.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
				z += 0.0135
				if z >= z1 - 0.09:
					break
			z += rng.randf_range(0.02, 0.08)
		for k in 2:
			_flat_stack(Vector3(x - 0.02, levels[i] + 0.025, z0 + rng.randf_range(0.15, len - 0.4)), rng.randi_range(3, 6))
	add_child(Cassette.multi(xf, cl))
	# shelf interior light: the back must never read black behind the tapes
	for lv in levels:
		var gl := OmniLight3D.new()
		gl.light_color = Color("#ffd9a8")
		gl.light_energy = 0.45
		gl.omni_range = 1.3
		gl.shadow_enabled = false
		gl.position = Vector3(x + 0.16, lv + 0.16, cz)
		add_child(gl)


func _clutter() -> void:
	# stacked boxes and a plant filling the left floor
	_box(Vector3(0.52, 0.4, 0.44), Vector3(-2.55, 0.2, 1.35), m_card, 0.9, Vector3(0, 12, 0))
	_box(Vector3(0.48, 0.36, 0.4), Vector3(-2.6, 0.58, 1.4), m_card, 0.9, Vector3(0, -14, 0))
	_box(Vector3(0.42, 0.3, 0.36), Vector3(-2.52, 0.91, 1.36), m_card, 0.9, Vector3(0, 22, 0))
	# colour accents so the room is not one warm tone (concept has blue/green crates)
	_box(Vector3(0.46, 0.3, 0.38), Vector3(-2.56, 1.2, 1.34), Style.toon(Color("#3f7fa8"), "cardboard.png", 0.8), 0.9, Vector3(0, -6, 0))
	_box(Vector3(0.44, 0.28, 0.36), Vector3(-3.36, 0.98, 1.62), Style.toon(Color("#4f8a58"), "cardboard.png", 0.8), 0.9, Vector3(0, 9, 0))
	_box(Vector3(0.34, 0.24, 0.3), Vector3(-1.98, 0.14, 2.02), Style.toon(Color("#c85a44"), "cardboard.png", 0.8), 0.9, Vector3(0, 28, 0))
	_open_box(Vector3(-1.55, 0.0, 1.9), Vector3(0.56, 0.3, 0.42), -0.3)
	_plant(Vector3(-3.35, 0.0, 0.2))

	# back wall, right of the window: narrow tape shelf + corner plant
	var bx := 0.75
	var bz := -ROOM_Z + 0.2
	_box(Vector3(0.9, 2.2, 0.04), Vector3(bx, 1.1, bz - 0.15), Style.toon(Color("#4a2c1c"), "wood_shelf.png", 0.7), 0.7)
	_box(Vector3(0.05, 2.2, 0.34), Vector3(bx - 0.45, 1.1, bz), m_shelf, 0.6)
	_box(Vector3(0.05, 2.2, 0.34), Vector3(bx + 0.45, 1.1, bz), m_shelf, 0.6)
	var bxf: Array = []
	var bcl: Array = []
	for lv in [0.06, 0.6, 1.14, 1.68, 2.14]:
		_box(Vector3(0.9, 0.05, 0.34), Vector3(bx, lv, bz), m_shelf, 0.6)
		if lv > 2.0:
			continue
		# each board also gets a book run and two stacks, so it is not one thin row
		_books(Vector3(bx - 0.40, lv + 0.028, bz + 0.03), rng.randi_range(6, 10), false)
		_flat_stack(Vector3(bx - 0.16, lv + 0.028, bz + 0.03), rng.randi_range(4, 7))
		_flat_stack(Vector3(bx + 0.20, lv + 0.028, bz + 0.03), rng.randi_range(3, 6))
		var lx := bx - 0.44
		while lx < bx + 0.44:
			var n := rng.randi_range(3, 5)
			for k in n:
				bxf.append(Transform3D(Basis(Vector3.FORWARD, PI * 0.5).rotated(Vector3.UP, PI * 0.5),
					Vector3(lx, lv + 0.03 + Cassette.W * 0.5, bz - 0.01)))
				bcl.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
				lx += rng.randf_range(0.026, 0.034)
				if lx >= bx + 0.4:
					break
			lx += rng.randf_range(0.03, 0.06)
	add_child(Cassette.multi(bxf, bcl))
	# every board at least 60% full: bin, box, stacks
	_box(Vector3(0.17, 0.13, 0.15), Vector3(bx + 0.26, 0.69, bz + 0.03), Style.toon(Color("#4d7fa8"), "", 1.0, {"outline": 0.6}), 1.0, Vector3(0, 12, 0), 0.6)
	_box(Vector3(0.20, 0.15, 0.17), Vector3(bx - 0.24, 1.29, bz + 0.03), m_card_flat, 1.0, Vector3(0, -9, 0), 0.6)
	_flat_stack(Vector3(bx - 0.16, 1.71, bz + 0.03), 9)
	_flat_stack(Vector3(bx + 0.22, 1.71, bz + 0.03), 6)
	_floor_plant(Vector3(0.18, 0.0, -2.72))
	_plant(Vector3(2.35, 0.0, -3.05))
	_box(Vector3(0.34, 0.30, 0.30), Vector3(1.85, 0.15, -3.05), Style.toon(Color("#4d7fa8"), "", 1.0, {"outline": 0.6}), 1.0, Vector3(0, 10, 0), 0.6)
	# loose stacks on the floor waiting to be sorted
	_floor_pile(Vector3(-2.35, 0.0, 0.55), 0.42, 16)
	_floor_pile(Vector3(-1.1, 0.0, -0.15), 0.3, 9)
	_floor_pile(Vector3(1.35, 0.0, 0.35), 0.26, 7)
	# near-camera clutter so the frame is never empty at the edges
	_open_box(Vector3(-1.35, 0.0, 0.55), Vector3(0.5, 0.3, 0.4), 0.35)
	_box(Vector3(0.44, 0.34, 0.38), Vector3(-1.32, 0.32, 0.58), m_card, 0.9, Vector3(0, -18, 0))
	_plant(Vector3(0.95, 0.0, 1.45))
	_plant(Vector3(-0.2, 0.0, 1.7))
	# stool
	var spos := Vector3(-2.1, 0.0, 0.2)
	_cyl(0.175, 0.06, spos + Vector3(0, 0.44, 0), m_wood, Vector3.ZERO, 3.0)
	for i in 3:
		var a := TAU * float(i) / 3.0 + 0.5
		_cyl(0.020, 0.44, spos + Vector3(cos(a) * 0.115, 0.22, sin(a) * 0.115), m_wood, Vector3(0, 0, 0), 2.5)
	for i in 3:
		var a := TAU * float(i) / 3.0 + 0.5
		_cyl(0.014, 0.22, spos + Vector3(cos(a) * 0.115, 0.16, sin(a) * 0.115), m_wood, Vector3(0, 0, 90), 0.0)
	# second wall shelf high above the counter so the wall is not bare
	var hy := 1.96
	_box(Vector3(0.26, 0.045, 1.45), Vector3(-ROOM_X + 0.2, hy, -0.62), m_shelf, 0.6)
	var hxf: Array = []
	var hcl: Array = []
	var hz := -1.3
	while hz < 0.1:
		for k in rng.randi_range(3, 9):
			hxf.append(Transform3D(Basis(Vector3.FORWARD, PI * 0.5), Vector3(-ROOM_X + 0.3, hy + 0.026 + Cassette.W * 0.5, hz)))
			hcl.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
			hz += 0.0135
			if hz >= 0.1:
				break
		hz += rng.randf_range(0.03, 0.09)
	add_child(Cassette.multi(hxf, hcl))
	_flat_stack(Vector3(-ROOM_X + 0.2, hy + 0.025, -0.2), 7)
	_green_prop(A_HANG, Vector3(-2.02, 2.50, -ROOM_Z + 0.20), 0.60, 0.0, "top", false)
	_vine(Vector3(-1.94, 2.42, -3.30), Vector3(0.5, 0, 0.3), 8, 0.075)
	_vine(Vector3(-2.10, 2.40, -3.24), Vector3(-0.6, 0, 0.2), 7, 0.070)
	_green_prop(A_HANG, Vector3(1.14, 2.12, -ROOM_Z + 0.22), 0.56, 0.0, "top", false)
	_vine(Vector3(1.06, 2.04, -3.26), Vector3(0.7, 0, 0.2), 9, 0.080)
	_vine(Vector3(1.22, 2.02, -3.20), Vector3(-0.4, 0, 0.3), 6, 0.072)

	# CC0 wall clock on the back wall, left of the window where the hero camera sees it



func _back_shelf() -> void:
	# tall tape shelf against the back-left wall, facing +X
	var x := -ROOM_X + 0.55
	var z0 := -ROOM_Z + 0.16
	var z1 := -1.0
	var len := z1 - z0
	var cz := (z0 + z1) * 0.5
	var h := 2.45
	_box(Vector3(0.05, h, len), Vector3(x - 0.22, h * 0.5, cz), Style.toon(Color("#8a7050"), "", 1.0, {"emission": 0.10, "outline": 0.0}), 0.7)
	_box(Vector3(0.46, h, 0.05), Vector3(x, h * 0.5, z0), m_shelf, 0.6)
	_box(Vector3(0.46, h, 0.05), Vector3(x, h * 0.5, z1), m_shelf, 0.6)
	_box(Vector3(0.5, 0.06, len + 0.1), Vector3(x, h + 0.02, cz), m_shelf, 0.6)
	var levels := [0.05, 0.42, 0.79, 1.16, 1.53, 1.90, 2.27]
	var xf: Array = []
	var cl: Array = []
	for i in levels.size():
		_box(Vector3(0.46, 0.05, len), Vector3(x, levels[i], cz), m_shelf, 0.6)
		if i == levels.size() - 1:
			continue
		_books(Vector3(x + 0.02, levels[i] + 0.025, z0 + 0.06), rng.randi_range(10, 14))
		var z := z0 + 0.38
		while z < z1 - 0.42:
			var n := rng.randi_range(4, 14)
			for k in n:
				xf.append(Transform3D(Basis(Vector3.FORWARD, PI * 0.5),
					Vector3(x + 0.14, levels[i] + 0.026 + Cassette.W * 0.5, z)))
				cl.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
				z += 0.0135
				if z >= z1 - 0.42:
					break
			z += rng.randf_range(0.02, 0.07)
		# books share every shelf in the concept art
		_books(Vector3(x + 0.02, levels[i] + 0.025, z1 - 0.44), rng.randi_range(12, 17))
		for k in 2:
			_flat_stack(Vector3(x + 0.12, levels[i] + 0.025, z0 + rng.randf_range(0.5, len - 0.6)), rng.randi_range(12, 20))
		for k in 3:
			_flat_stack(Vector3(x - 0.01, levels[i] + 0.025, z0 + rng.randf_range(0.15, len - 0.5)), rng.randi_range(9, 16))
	add_child(Cassette.multi(xf, cl))
	_boombox(Vector3(x + 0.05, h + 0.08, cz + 0.3))


func _back_right() -> void:
	# the back wall right of the window was bare: a second tape cabinet + art
	var x := 2.7
	var bz := -ROOM_Z + 0.19
	_box(Vector3(1.0, 2.1, 0.04), Vector3(x, 1.05, bz - 0.17), Style.toon(Color("#4a2c1c"), "wood_shelf.png", 0.7), 0.7)
	_box(Vector3(0.05, 2.1, 0.34), Vector3(x - 0.5, 1.05, bz), m_shelf, 0.6)
	_box(Vector3(0.05, 2.1, 0.34), Vector3(x + 0.5, 1.05, bz), m_shelf, 0.6)
	_box(Vector3(1.08, 0.06, 0.4), Vector3(x, 2.12, bz), m_shelf, 0.6)
	for lv in [0.06, 0.46, 0.86, 1.26, 1.66]:
		_box(Vector3(1.0, 0.05, 0.34), Vector3(x, lv, bz), m_shelf, 0.6)
		var xf: Array = []
		var cl: Array = []
		var lx := x - 0.44
		while lx < x + 0.44:
			for k in rng.randi_range(5, 13):
				xf.append(Transform3D(Basis(Vector3.FORWARD, PI * 0.5).rotated(Vector3.UP, PI * 0.5),
					Vector3(lx, lv + 0.03 + Cassette.W * 0.5, bz - 0.02)))
				cl.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
				lx += 0.0135
				if lx >= x + 0.12:
					break
			lx += rng.randf_range(0.004, 0.02)
		add_child(Cassette.multi(xf, cl))
		_books(Vector3(x + 0.14, lv + 0.025, bz - 0.02), rng.randi_range(8, 12), false)
		_flat_stack(Vector3(x - 0.1, lv + 0.025, bz - 0.02), rng.randi_range(6, 12))
	_poster(Vector3(x + 0.95, 1.75, -ROOM_Z + 0.06), Vector3.ZERO, "poster_a.png", Vector2(0.46, 0.6))
	_poster(Vector3(x - 0.95, 1.9, -ROOM_Z + 0.06), Vector3.ZERO, "poster_c.png", Vector2(0.4, 0.54))


func _wall_dress() -> void:
	# pegboard of tools on the bare back wall, as in the concept
	var px := -2.95
	var pz := -ROOM_Z + 0.05
	_box(Vector3(0.9, 0.64, 0.03), Vector3(px, 1.42, -ROOM_Z + 0.115), Style.toon(Color("#d9c09a"), "", 1.0, {"emission": 0.12, "outline": 0.0}), 0.9)
	for gy in 4:
		for gx in 11:
			_cyl(0.006, 0.004, Vector3(px - 0.40 + float(gx) * 0.08, 1.20 + float(gy) * 0.16, -ROOM_Z + 0.132),
				Style.toon(Color("#5a3a26"), "", 1.0), Vector3(90, 0, 0), 0.0)
	var m_orange := Style.toon(Color("#c8752c"), "", 1.0, {"outline": 0.8})
	var m_red := Style.toon(Color("#c0462f"), "", 1.0, {"outline": 0.8})
	for i in 4:
		var tx := px - 0.30 + float(i) * 0.20
		if i % 2 == 0:
			# scissors: two handle loops below, two crossed blades above
			for s in [-1.0, 1.0]:
				_ring(Vector3(tx + s * 0.048, 1.245, -ROOM_Z + 0.15), 0.030, 8, 0.005, m_red)
				_box(Vector3(0.014, 0.185, 0.012), Vector3(tx + s * 0.036, 1.395, -ROOM_Z + 0.15), m_metal, 1.0, Vector3(0, 0, s * -22), 1.0)
			_cyl(0.014, 0.024, Vector3(tx, 1.315, -ROOM_Z + 0.164), Style.toon(Color("#8a8f96"), "", 1.0), Vector3(90, 0, 0), 0.0)
		else:
			# screwdriver: grey shaft up, red handle down
			_box(Vector3(0.026, 0.30, 0.014), Vector3(tx, 1.45, -ROOM_Z + 0.15), m_metal, 1.0, Vector3.ZERO, 1.0)
			_box(Vector3(0.072, 0.150, 0.032), Vector3(tx, 1.225, -ROOM_Z + 0.15), m_orange, 1.0, Vector3.ZERO, 1.0)
	# small wooden shelf left of the window, on two wall brackets so it reads supported
	var sh_y := 1.02
	_box(Vector3(0.92, 0.045, 0.22), Vector3(px, sh_y, -ROOM_Z + 0.14), m_shelf, 0.6)
	_box(Vector3(0.03, 0.17, 0.03), Vector3(px - 0.36, sh_y - 0.105, -ROOM_Z + 0.055), m_shelf, 0.6)
	_box(Vector3(0.03, 0.17, 0.03), Vector3(px + 0.36, sh_y - 0.105, -ROOM_Z + 0.055), m_shelf, 0.6)
	_books(Vector3(px - 0.40, sh_y + 0.025, -ROOM_Z + 0.16), 12)
	_flat_stack(Vector3(px + 0.33, sh_y + 0.025, -ROOM_Z + 0.16), 4)
	# authored tools resting on the shelf
	var m_handle := Style.toon(Color("#b0483a"), "", 1.0, {"outline": 0.8})
	var m_steel := Style.toon(Color("#9fa8b0"), "", 1.0, {"outline": 0.6})
	_tool("res://fp/assets/tools_screwdriver.glb", Vector3(px + 0.02, sh_y + 0.055, -ROOM_Z + 0.17),
		Vector3(0, 8, 90), 1.0, [m_handle, m_steel, m_steel])
	var m_grip := Style.toon(Color("#2f4f6f"), "", 1.0, {"outline": 0.8})
	_tool("res://fp/assets/tools_pliers.glb", Vector3(px - 0.26, sh_y + 0.028, -ROOM_Z + 0.175),
		Vector3(0, 105, 0), 1.0, [m_grip, m_grip, m_steel, m_steel])
	# framed print above that shelf so the wall right of the window is not bare
	_poster(Vector3(1.95, 2.34, -ROOM_Z + 0.06), Vector3.ZERO, "poster_a.png", Vector2(0.54, 0.7))
	_poster(Vector3(-2.42, 2.38, -ROOM_Z + 0.13), Vector3.ZERO, "poster_a.png", Vector2(0.46, 0.60))
	_poster(Vector3(1.28, 2.40, -ROOM_Z + 0.13), Vector3.ZERO, "poster_c.png", Vector2(0.46, 0.60))
	_poster(Vector3(1.32, 2.26, -ROOM_Z + 0.06), Vector3.ZERO, "poster_c.png", Vector2(0.44, 0.58))
	_poster(Vector3(2.5, 2.2, -ROOM_Z + 0.06), Vector3.ZERO, "poster_b.png", Vector2(0.4, 0.52))
	# wall shelf with plants to the right of it
	_box(Vector3(0.82, 0.05, 0.26), Vector3(1.95, 1.7, -ROOM_Z + 0.17), m_shelf, 0.6)
	_prop(A_POT, Vector3(1.52, 1.725, -ROOM_Z + 0.17), 0.26, -15)
	_prop(A_POT2, Vector3(1.02, 0.805, -2.58), 0.24, 30)
	# framed art moved to the left wall, the clock took its place on the back wall
	_poster(Vector3(-ROOM_X + 0.07, 2.05, 0.62), Vector3(0, 90, 0), "poster_b.png", Vector2(0.44, 0.58))


func _hanging_plant(pos: Vector3) -> void:
	_node(MeshLib.cone(0.12, 0.16, 0.2, 18), m_terra, pos + Vector3(0, -0.1, 0))
	for i in 11:
		var leaf := MeshInstance3D.new()
		leaf.mesh = MeshLib.box(Vector3(0.018, 0.3, 0.07), 1.0)
		leaf.material_override = m_leaf
		leaf.position = pos + Vector3(rng.randf_range(-0.11, 0.11), -0.34 - rng.randf_range(0, 0.16), rng.randf_range(-0.11, 0.11))
		leaf.rotation_degrees = Vector3(rng.randf_range(-24, 24), rng.randf_range(0, 360), rng.randf_range(-30, 30))
		add_child(leaf)
		leaf.add_child(Style.outline_node(leaf.mesh, 0, 5.0))


func _desk_lamp_light(pos: Vector3) -> void:
	var l := OmniLight3D.new()
	l.light_color = Color("#ffdca8")
	l.light_energy = 1.0
	l.omni_range = 1.9
	l.position = pos + Vector3(0, 0.28, 0)
	add_child(l)


func _desk_lamp(pos: Vector3) -> void:
	_cyl(0.085, 0.02, pos + Vector3(0, 0.01, 0), m_dark, Vector3.ZERO, 1.4)
	_cyl(0.014, 0.20, pos + Vector3(0, 0.11, 0), m_dark, Vector3.ZERO, 1.2)
	_cyl(0.115, 0.14, pos + Vector3(0, 0.28, 0), m_cream, Vector3.ZERO, 1.6)
	_cyl(0.10, 0.014, pos + Vector3(0, 0.215, 0), Style.toon(Color("#ffe9b8"), "", 1.0, {"emission": 1.3, "outline": 0.0}), Vector3.ZERO, 0.0)
	var l := OmniLight3D.new()
	l.light_color = Color("#ffdca8")
	l.light_energy = 1.0
	l.omni_range = 1.9
	l.position = pos + Vector3(0, 0.2, 0)
	add_child(l)


func _flat_stack(pos: Vector3, n: int) -> void:
	var xf: Array = []
	var cl: Array = []
	var yaw := rng.randf_range(-0.4, 0.4)
	for k in n:
		xf.append(Transform3D(Basis(Vector3.UP, yaw + rng.randf_range(-0.07, 0.07)),
			pos + Vector3(rng.randf_range(-0.008, 0.008), Cassette.H * 0.5 + Cassette.H * 1.03 * k, rng.randf_range(-0.008, 0.008))))
		cl.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
	add_child(Cassette.multi(xf, cl))


func _floor_pile(center: Vector3, radius: float, stacks: int) -> void:
	var xf: Array = []
	var cl: Array = []
	for i in stacks:
		var a := rng.randf() * TAU
		var rad := sqrt(rng.randf()) * radius
		var px := center.x + cos(a) * rad
		var pz := center.z + sin(a) * rad
		var yaw := rng.randf_range(-0.6, 0.6)
		var h := rng.randi_range(5, 19)
		for k in h:
			xf.append(Transform3D(Basis(Vector3.UP, yaw + rng.randf_range(-0.08, 0.08)),
				Vector3(px + rng.randf_range(-0.008, 0.008), center.y + Cassette.H * 0.5 + Cassette.H * 1.03 * k,
					pz + rng.randf_range(-0.008, 0.008))))
			cl.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
	add_child(Cassette.multi(xf, cl))

# ---------------------------------------------------------------- shots
func shots() -> Array:
	return [
		{"name": "01_room", "pos": Vector3(0.75, 1.42, 1.05), "look": Vector3(0.30, -0.10, -3.0), "fov": 68.0},
		{"name": "02_pile", "pos": Vector3(-0.75, 1.35, -0.55), "look": Vector3(-1.8, 0.92, -1.5), "fov": 58.0},
		{"name": "03_bench", "pos": Vector3(1.55, 1.45, 0.55), "look": Vector3(2.6, 0.95, 1.6), "fov": 62.0},
		{"name": "04_shelf", "pos": Vector3(1.7, 1.6, 0.35), "look": Vector3(3.5, 1.45, -1.0), "fov": 70.0},
		{"name": "05_macro", "pos": Vector3(-1.15, 1.12, -0.85), "look": Vector3(-1.6, 0.9, -1.3), "fov": 46.0},
		{"name": "06_backright", "pos": Vector3(0.9, 1.45, 1.1), "look": Vector3(2.75, 1.1, -3.2), "fov": 68.0},
	]



# ---------------------------------------------------------------- concept layout
## One continuous low shelf unit across the back wall, edge to edge, with the
## props sitting on top of it, as the concept draws it.
func _shelf_wall() -> void:
	var z0 := -ROOM_Z + 0.10
	var depth := 0.46
	var cz := z0 + depth * 0.5
	var x0 := -ROOM_X + 0.22
	var x1 := ROOM_X - 0.22
	var w := x1 - x0
	var cx := (x0 + x1) * 0.5
	var h := 2.03
	_box(Vector3(w, h, 0.04), Vector3(cx, h * 0.5, z0), Style.toon(Color("#6b4a30"), "", 1.0, {"emission": 0.12, "outline": 0.0}), 1.0, Vector3.ZERO, 0.0)
	_box(Vector3(w + 0.12, 0.07, depth + 0.08), Vector3(cx, h, cz), m_shelf, 0.6)
	_box(Vector3(w, 0.07, depth), Vector3(cx, 0.035, cz), m_shelf, 0.6)
	_box(Vector3(w, 0.06, depth), Vector3(cx, 0.53, cz), m_shelf, 0.6)
	_box(Vector3(w, 0.06, depth), Vector3(cx, 1.03, cz), m_shelf, 0.6)
	_box(Vector3(w, 0.06, depth), Vector3(cx, 1.53, cz), m_shelf, 0.6)
	var dividers := [-2.68, -1.61, -0.54, 0.53, 1.60, 2.68]
	for dx in dividers:
		_box(Vector3(0.05, h, depth), Vector3(dx, h * 0.5, cz), m_shelf, 0.6)
	var levels := [0.07, 0.56, 1.06, 1.56]
	for i in range(dividers.size() - 1):
		var a: float = dividers[i]
		var b: float = dividers[i + 1]
		var bay: float = b - a
		for li in levels.size():
			var lv: float = levels[li]
			if (i + li) % 2 == 0:
				# a packed row of upright tapes, spines out
				var xf: Array = []
				var cl: Array = []
				var tx: float = a + 0.055
				while tx < b - 0.055:
					xf.append(Transform3D(Basis(Vector3.FORWARD, PI * 0.5), Vector3(tx, lv + Cassette.W * 0.5, cz + 0.10)))
					cl.append(Style.SHELL_RICH[rng.randi_range(0, Style.SHELL_RICH.size() - 1)])
					tx += rng.randf_range(0.0168, 0.0182)
				if xf.size() > 0:
					add_child(Cassette.multi(xf, cl))
			else:
				# a packed run of book spines
				_books(Vector3(a + 0.055, lv, cz + 0.10), int(bay * 62.0), false)
			if rng.randf() < 0.45:
				_flat_stack(Vector3(b - 0.16, lv, cz + 0.02), rng.randi_range(3, 6))


## Everything that stands on the shelf top, left to right, as in the concept.
func _shelf_top_props() -> void:
	var y := 2.07
	_plant(Vector3(-2.35, y, -3.10))
	_boombox(Vector3(-1.55, y, -3.05))
	_box(Vector3(0.54, 0.34, 0.40), Vector3(-0.62, y + 0.17, -3.08), m_card_flat, 0.9, Vector3(0, 7, 0))
	_box(Vector3(0.46, 0.30, 0.36), Vector3(-0.57, y + 0.49, -3.06), m_card_flat, 0.9, Vector3(0, -9, 0))
	_box(Vector3(0.38, 0.26, 0.32), Vector3(-0.65, y + 0.77, -3.10), m_card_flat, 0.9, Vector3(0, 14, 0))
	_box_tapes(Vector3(-0.65, y + 0.90, -3.10), 0.34, 0.30)
	_box(Vector3(0.50, 0.32, 0.38), Vector3(0.22, y + 0.16, -3.08), m_card_flat, 0.9, Vector3(0, -5, 0))
	_box(Vector3(0.42, 0.28, 0.34), Vector3(0.27, y + 0.46, -3.08), m_card_flat, 0.9, Vector3(0, 11, 0))
	_box_tapes(Vector3(0.27, y + 0.60, -3.08), 0.38, 0.32)
	_plant(Vector3(0.95, y, -3.08))
	_flat_stack(Vector3(1.62, y, -3.08), 7)
	_boombox(Vector3(2.20, y, -3.05))
	_box(Vector3(0.46, 0.30, 0.36), Vector3(2.62, y + 0.15, -3.08), m_card_flat, 0.9, Vector3(0, -8, 0))
	_box(Vector3(0.40, 0.26, 0.32), Vector3(2.66, y + 0.43, -3.08), m_card_flat, 0.9, Vector3(0, 9, 0))
	_box_tapes(Vector3(2.66, y + 0.56, -3.08), 0.36, 0.30)


## Vines from the shelf top, draping over the shelf fronts.
func _shelf_vines() -> void:
	for vx in [-2.45, -0.30, 0.75, 1.75, 2.45]:
		_vine(Vector3(vx, 2.04, -2.90), Vector3(rng.randf_range(-0.5, 0.5), 0, 0.4), 7, 0.072)


## Window on the left wall, with the warm sun spilling in across the floor.
func _window_left() -> void:
	var x := -ROOM_X + 0.04
	var cz := -2.80
	_node(MeshLib.plane(Vector2(1.30, 1.38)), m_sky, Vector3(x + 0.02, 1.72, cz), Vector3(0, 90, 0), 0.0)
	_box(Vector3(0.10, 0.09, 1.46), Vector3(x + 0.06, 2.44, cz), m_frame, 0.6)
	_box(Vector3(0.10, 0.09, 1.46), Vector3(x + 0.06, 1.00, cz), m_frame, 0.6)
	_box(Vector3(0.10, 1.50, 0.09), Vector3(x + 0.06, 1.72, cz - 0.69), m_frame, 0.6)
	_box(Vector3(0.10, 1.50, 0.09), Vector3(x + 0.06, 1.72, cz + 0.69), m_frame, 0.6)
	_box(Vector3(0.07, 1.38, 0.07), Vector3(x + 0.06, 1.72, cz), m_frame, 0.6)
	_box(Vector3(0.07, 0.06, 1.30), Vector3(x + 0.06, 1.72, cz), m_frame, 0.6)
	_box(Vector3(0.24, 0.07, 1.54), Vector3(x + 0.13, 0.97, cz), m_frame, 0.6)
	var spill := SpotLight3D.new()
	spill.light_color = Color("#ff9a2e")
	spill.light_energy = 1.15
	spill.spot_range = 9.0
	spill.spot_angle = 58.0
	spill.spot_angle_attenuation = 0.6
	spill.position = Vector3(x + 0.60, 2.15, cz)
	spill.rotation_degrees = Vector3(-52, 90, 0)
	add_child(spill)


## The desk the player sits at: the working surface the concept fills the
## bottom of the frame with, piled with cassette stacks.
func _desk() -> void:
	var top := Style.toon(Color("#a8703c"), "wood_furniture_grain.png", 0.22, {"outline": 0.6, "emission": 0.12})
	var edge := Style.toon(Color("#8a5a2e"), "wood_furniture_grain.png", 0.25, {"outline": 0.6})
	_box(Vector3(5.66, 0.08, 1.70), Vector3(0, 0.76, 0.84), top, 0.5)
	_box(Vector3(5.66, 0.13, 0.07), Vector3(0, 0.685, 0.02), edge, 0.5)
	_box(Vector3(0.10, 0.70, 0.10), Vector3(-2.62, 0.35, 1.52), edge, 0.5)
	_box(Vector3(0.10, 0.70, 0.10), Vector3(2.62, 0.35, 1.52), edge, 0.5)
	# a low cabinet behind the desk, closing the gap to the shelves
	var cab := Style.toon(Color("#9c6b3e"), "wood_furniture_grain.png", 0.3, {"outline": 0.6})
	_box(Vector3(5.66, 0.52, 0.46), Vector3(0, 0.26, -0.30), cab, 0.5)
	_box(Vector3(5.72, 0.05, 0.52), Vector3(0, 0.545, -0.30), edge, 0.5)


## 25-30 stacks of 4-9 tapes, in rough rows receding toward the shelves.
func _desk_stacks() -> void:
	var rows := [1.06, 0.82, 0.58, 0.34, 0.10]
	for ri in rows.size():
		var z: float = rows[ri]
		var n := 9
		for i in n:
			if rng.randf() < 0.10:
				continue
			var x := -2.62 + (5.24 / float(n)) * (float(i) + 0.5) + rng.randf_range(-0.10, 0.10)
			var tall := rng.randi_range(1, 6)
			if rng.randf() < 0.55:
				tall = rng.randi_range(1, 2)
			_flat_stack(Vector3(x, 0.80, z + rng.randf_range(-0.09, 0.09)), tall)


## The bright foreground surface the concept fills the bottom of the frame with.
func _foreground_table() -> void:
	var top := Style.toon(Color("#f7e7b6"), "", 1.0, {"emission": 0.55, "outline": 0.0})
	_box(Vector3(9.0, 0.09, 4.90), Vector3(0, 0.72, -0.45), top, 0.55)
	_box(Vector3(9.0, 0.10, 0.07), Vector3(0, 0.65, -2.86), m_wood, 0.55)
	_flat_stack(Vector3(-3.55, 0.765, 0.15), 6)
	_flat_stack(Vector3(-3.20, 0.765, 0.45), 4)


## Right wall: Saturn poster with the clock below and right of it.
## Left wall: the sunset poster next to the window.
func _concept_wall_props() -> void:
	_poster(Vector3(ROOM_X - 0.13, 2.02, -2.60), Vector3(0, -90, 0), "poster_a.png", Vector2(0.54, 0.68))
	var cpos := Vector3(ROOM_X - 0.16, 1.28, -1.90)
	var rim := Style.toon(Color("#7a4a28"), "", 1.0, {"outline": 3.2})
	_cyl(0.185, 0.055, cpos, rim, Vector3(0, 0, 90), 0.0)
	_cyl(0.150, 0.020, cpos + Vector3(-0.040, 0, 0), Style.toon(Color("#f6ead0"), "", 1.0, {"emission": 0.42, "outline": 0.0}), Vector3(0, 0, 90), 0.0)
	_cyl(0.014, 0.026, cpos + Vector3(-0.055, 0, 0), Style.toon(Color("#241610"), "", 1.0, {"outline": 0.0}), Vector3(0, 0, 90), 0.0)
	_box(Vector3(0.010, 0.090, 0.012), cpos + Vector3(-0.058, 0.042, 0), Style.toon(Color("#241610"), "", 1.0, {"outline": 0.0}), 1.0, Vector3.ZERO, 0.0)
	_box(Vector3(0.010, 0.012, 0.072), cpos + Vector3(-0.058, 0.0, 0.048), Style.toon(Color("#241610"), "", 1.0, {"outline": 0.0}), 1.0, Vector3.ZERO, 0.0)
	_poster(Vector3(-2.28, 1.96, -ROOM_Z + 0.13), Vector3.ZERO, "poster_c.png", Vector2(0.44, 0.58))


func _hud() -> void:
	var l := CanvasLayer.new()
	l.layer = 5
	add_child(l)
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.add_child(root)
	load("res://fp/hud.gd").build(root, get_viewport().get_visible_rect().size, 241, 800)
