extends Node3D

var cam: Camera3D

func _ready() -> void:
	cam = Camera3D.new()
	cam.name = "Cam"
	cam.fov = 72.0
	add_child(cam)
	cam.global_position = Vector3(0, 1.5, 1.4)

	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color("#2a1a12")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("#9c7a5c")
	e.ambient_light_energy = 0.26
	e.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	e.adjustment_enabled = true
	e.adjustment_saturation = 1.06
	env.environment = e
	add_child(env)

	var key := DirectionalLight3D.new()
	key.light_color = Color("#ffd9a4")
	key.light_energy = 0.80
	key.shadow_enabled = true
	key.shadow_blur = 1.4
	key.rotation_degrees = Vector3(-38, 38, 0)
	add_child(key)

	var fill := DirectionalLight3D.new()
	fill.light_color = Color("#b9c9e8")
	fill.light_energy = 0.14
	fill.rotation_degrees = Vector3(-20, -120, 0)
	add_child(fill)

	_floor()
	_wall()
	_table()
	_pile()
	_hero()

func _floor() -> void:
	var mi := MeshInstance3D.new()
	mi.mesh = MeshLib.box(Vector3(8, 0.1, 8), 0.22)
	mi.material_override = Style.toon(Color("#a87c56"), "wood_floor.png", 1.0, {"outline": 0.0})
	mi.position = Vector3(0, -0.05, 0)
	add_child(mi)

func _wall() -> void:
	var mi := MeshInstance3D.new()
	mi.mesh = MeshLib.box(Vector3(8, 4, 0.15), 0.35)
	mi.material_override = Style.toon(Color("#c09a76"), "wall.png", 1.0, {"outline": 0.0})
	mi.position = Vector3(0, 2, -2.2)
	add_child(mi)
	# baseboard
	var bb := MeshInstance3D.new()
	bb.mesh = MeshLib.box(Vector3(8, 0.12, 0.04), 1.0)
	bb.material_override = Style.toon(Color("#e8cfa6"), "cream.png", 1.0, {"outline": 0.0})
	bb.position = Vector3(0, 0.06, -2.11)
	add_child(bb)
	# window
	var win := MeshInstance3D.new()
	win.mesh = MeshLib.quad(Vector2(1.6, 1.2))
	win.material_override = Style.toon(Color("#ffe3ae"), "", 1.0, {"emission": 1.6, "outline": 0.0})
	win.position = Vector3(-1.1, 2.1, -2.11)
	add_child(win)

func _table() -> void:
	var top := MeshInstance3D.new()
	top.mesh = MeshLib.box(Vector3(1.9, 0.07, 0.95), 0.62)
	top.material_override = Style.toon(Color("#a5713f"), "wood_furniture.png", 1.0, {"outline": 1.0})
	top.position = Vector3(0, 0.76, 0)
	add_child(top)
	for sx in [-1, 1]:
		for sz in [-1, 1]:
			var leg := MeshInstance3D.new()
			leg.mesh = MeshLib.box(Vector3(0.09, 0.76, 0.09), 0.62)
			leg.material_override = Style.toon(Color("#8a5c34"), "wood_furniture.png", 1.0, {"outline": 1.0})
			leg.position = Vector3(sx * 0.86, 0.38, sz * 0.38)
			add_child(leg)

func _pile() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 99
	var spots := [Vector3(-0.62, 0.795, -0.18), Vector3(-0.22, 0.795, 0.14),
		Vector3(0.18, 0.795, -0.16), Vector3(0.6, 0.795, 0.12)]
	for i in spots.size():
		add_child(Cassette.stack(r.randi_range(6, 11), spots[i], r.randf_range(-0.4, 0.4), 0.006, 100 + i))

func _hero() -> void:
	var t := Cassette.single(Color("#c8463c"))
	t.position = Vector3(0.62, 0.795 + Cassette.H * 0.5, 0.3)
	t.rotation_degrees = Vector3(0, 24, 0)
	add_child(t)

func shots() -> Array:
	return [
		{"name": "01_wide", "pos": Vector3(0.15, 1.52, 1.35), "look": Vector3(-0.1, 0.85, -0.3), "fov": 72.0},
		{"name": "02_tape_close", "pos": Vector3(0.44, 0.95, 0.52), "look": Vector3(0.62, 0.80, 0.3), "fov": 45.0},
		{"name": "03_pile", "pos": Vector3(0.0, 1.15, 0.95), "look": Vector3(-0.1, 0.84, -0.1), "fov": 55.0},
	]
