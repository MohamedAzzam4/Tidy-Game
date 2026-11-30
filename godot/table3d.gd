extends Node3D
## The physical workshop: walnut slab, 16 recessed cabinets, bench props, lights.
##
## Board coordinates map to the table plane untouched: board X is world X, board Y is
## world Z. A steep orthographic camera turns that plane into a screen-space affine map,
## so every existing hitbox keeps working without a rewrite.

const Cassette3D := preload("res://art/cassette3d.gd")
const World := preload("res://world.gd")

# 22 degrees off vertical. Steep enough that rectangles stay rectangles, shallow enough
# that a cassette's 8.9-unit thickness shows as a front edge. Literals because GDScript
# constants cannot call cos()/deg_to_rad().
const TILT := 0.3839724354387525
const SQUASH := 0.9271838545667874
const CAMERA_HEIGHT := 2600.0

const WOOD := Color("#6b4630")
const CABINET := Color("#4e3323")
const CABINET_TOP := Color("#5c3d2a")
const CABINET_DARK := Color("#3b2618")
const FELT := Color("#38402f")
const BRASS := Color("#b98a4e")
const MAT := Color("#39463c")

var camera: Camera3D
var key_light: DirectionalLight3D
var fill_light: DirectionalLight3D
var lamp_light: SpotLight3D
var _zoom := 1.0
var _origin := Vector2.ZERO

func _ready() -> void:
	camera = Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.near = 10.0
	camera.far = 6000.0
	add_child(camera)
	camera.make_current()

	_build_environment()
	_build_lights()
	add_child(_mesh_node(_table_mesh(), _wood_material(), "Table"))
	add_child(_mesh_node(_cabinet_mesh(), _cabinet_material(), "Cabinets"))
	_build_bench()
	_build_props()


# --- projection --------------------------------------------------------------

## Places board (0,0) at `origin` on screen with `zoom` pixels per board unit on X.
func set_view(zoom: float, origin: Vector2) -> void:
	_zoom = maxf(zoom, 0.02)
	_origin = origin
	var viewport_size := get_viewport().get_visible_rect().size
	camera.size = viewport_size.y / _zoom
	var cx := (viewport_size.x * 0.5 - _origin.x) / _zoom
	var cz := (CAMERA_HEIGHT * sin(TILT) - (_origin.y - viewport_size.y * 0.5) / _zoom) / SQUASH
	camera.position = Vector3(cx, CAMERA_HEIGHT, cz)
	camera.rotation = Vector3(-PI * 0.5 + TILT, 0, 0)


func screen_to_board(point: Vector2) -> Vector2:
	return (point - _origin) / Vector2(_zoom, _zoom * SQUASH)


## Where a board point at height `lift` lands on screen. Used to pin screen-space labels.
func project(point: Vector2, lift: float = 0.0) -> Vector2:
	return _origin + Vector2(point.x * _zoom,
		point.y * _zoom * SQUASH - lift * sin(TILT) * _zoom)


# --- environment and light ---------------------------------------------------

func _build_environment() -> void:
	var environment := Environment.new()
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color("#120b08")
	# Compatibility has no ambient fallback, so this node is required, not optional.
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("#8d97ab")
	environment.ambient_light_energy = 0.15
	# Linear, not AgX: filmic tonemapping desaturates the eight shell colours until the
	# tapes stop being the most saturated things on the table.
	environment.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	environment.tonemap_exposure = 1.0
	environment.glow_enabled = false
	var node := WorldEnvironment.new()
	node.environment = environment
	add_child(node)


func _build_lights() -> void:
	key_light = DirectionalLight3D.new()
	key_light.rotation_degrees = Vector3(-52, -34, 0)
	key_light.light_color = Color("#ffeede")
	key_light.light_energy = 0.98
	key_light.shadow_enabled = true
	key_light.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	# The camera sits 2600 units above the table, so the shadow volume must reach past it
	# or every object lands on the cut-off and casts nothing.
	key_light.directional_shadow_max_distance = 4600.0
	key_light.shadow_blur = 1.0
	key_light.shadow_bias = 0.06
	key_light.shadow_normal_bias = 0.4
	add_child(key_light)

	# A neutral fill from the opposite side stops the warm key from washing everything orange.
	fill_light = DirectionalLight3D.new()
	fill_light.rotation_degrees = Vector3(-58, 156, 0)
	fill_light.light_color = Color("#cfe0ff")
	fill_light.light_energy = 0.22
	fill_light.shadow_enabled = false
	add_child(fill_light)


func _cabinet_material() -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.vertex_color_use_as_albedo = true
	material.vertex_color_is_srgb = true
	material.albedo_color = Color.WHITE
	material.roughness = 0.82
	material.metallic_specular = 0.22
	return material


# --- materials ---------------------------------------------------------------

func _wood_material() -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_texture = walnut_texture()
	material.uv1_triplanar = true
	material.uv1_scale = Vector3(0.0016, 0.0016, 0.0016)
	material.vertex_color_use_as_albedo = true
	material.vertex_color_is_srgb = true
	material.roughness = 0.7
	material.metallic_specular = 0.3
	return material


static func walnut_texture() -> ImageTexture:
	var size := 512
	var noise := FastNoiseLite.new()
	noise.seed = 7
	noise.frequency = 0.006
	noise.fractal_octaves = 3
	var pores := FastNoiseLite.new()
	pores.seed = 19
	pores.frequency = 0.5
	var image := Image.create_empty(size, size, false, Image.FORMAT_RGBA8)
	for y in size:
		for x in size:
			var warp := noise.get_noise_2d(x * 0.4, y * 1.0) * 34.0
			var ring := sin((y + warp) * 0.116) * 0.5 + 0.5
			var fibre := noise.get_noise_2d(x * 2.4, y * 0.6) * 0.5 + 0.5
			var grain := clampf(ring * 0.56 + fibre * 0.44, 0.0, 1.0)
			# Sharper ring edge plus a fine pore speckle so the slab reads as sawn timber.
			var shade := 0.70 + grain * 0.52 + pores.get_noise_2d(x * 3.0, y * 1.2) * 0.06
			image.set_pixel(x, y, Color(WOOD.r * shade, WOOD.g * shade, WOOD.b * shade))
	return ImageTexture.create_from_image(image)


# --- table and cabinets ------------------------------------------------------

func _mesh_node(mesh: Mesh, material: Material, node_name: String) -> MeshInstance3D:
	var instance := MeshInstance3D.new()
	instance.mesh = mesh
	instance.name = node_name
	if material != null:
		instance.material_override = material
	return instance


func _table_mesh() -> ArrayMesh:
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	var top := Rect2(20, 20, 2760, 1760)
	var lip := top.grow(8.0)
	var top_color := Color(1.0, 1.0, 1.0)
	var chamfer_color := Color(0.95, 0.93, 0.9)
	var side_color := Color(0.7, 0.63, 0.58)
	_rect_face(surface, top, 0.0, top_color)
	_ring_wall(surface, top, lip, 0.0, -8.0, chamfer_color)
	_ring_wall(surface, lip, lip, -8.0, -46.0, side_color)
	return surface.commit()


func _cabinet_mesh() -> ArrayMesh:
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	for unit in 16:
		_cabinet(surface, unit)
	return surface.commit()


## One cabinet: a solid walnut body with four shelf channels cut into its top.
##
## `World.seat()` returns an absolute board position, so every band is converted to a
## local Z before it becomes geometry. Mixing the two spaces once stretched the body
## several times its footprint, which is what made the cabinets read as brown slabs.
func _cabinet(surface: SurfaceTool, unit: int) -> void:
	var corner := World.cabinet_pos(unit)
	var base := Vector3(corner.x, 0, corner.y)
	var bands: Array[Vector2] = []
	for row in 4:
		var local: Vector2 = World.seat(unit * 4 + row, 0) - corner
		bands.append(Vector2(local.y - 17.0, local.y + 14.0))
	# Full height walnut everywhere the channels are not.
	var cursor := 0.0
	for band in bands:
		if band.x > cursor:
			_box(surface, base + Vector3(0, 0, cursor), Vector3(240, 20, band.x - cursor), CABINET, CABINET_TOP)
		cursor = band.y
	_box(surface, base + Vector3(0, 0, cursor), Vector3(240, 20, 184 - cursor), CABINET, CABINET_TOP)

	for row in 4:
		var band := bands[row]
		var depth := band.y - band.x
		# Channel: a felt floor sunk 10 deep, side cheeks, seven dividers, raised front lip.
		_box(surface, base + Vector3(38, 0, band.x), Vector3(192, 10, depth), FELT, FELT.lerp(WOOD, 0.14))
		_box(surface, base + Vector3(0, 0, band.x), Vector3(38, 20, depth), CABINET, CABINET_TOP)
		_box(surface, base + Vector3(230, 0, band.x), Vector3(10, 20, depth), CABINET, CABINET_TOP)
		_box(surface, base + Vector3(38, 20, band.y - 6.0), Vector3(192, 8, 6), CABINET_TOP, CABINET_TOP)
		for divider in 7:
			_box(surface, base + Vector3(61 + divider * 24, 10, band.x), Vector3(2, 10, depth),
				CABINET_DARK, CABINET)
		# Colour chip: the row's own colour and symbol, readable from above.
		_chip(surface, base + Vector3(19, 20.0, band.x + depth * 0.5), (unit * 4 + row) % 32)


func _chip(surface: SurfaceTool, at: Vector3, combo: int) -> void:
	var color: Color = World.color_of(combo)
	var points := PackedVector2Array([Vector2(-9, -9), Vector2(9, -9), Vector2(9, 9), Vector2(-9, 9)])
	_poly_face(surface, points, at + Vector3(0, 1.2, 0), color, 1.0)
	var glyph: PackedVector2Array = Cassette3D.symbol_points(combo % 4)
	for i in glyph.size():
		glyph[i] *= 30.0
	_poly_face(surface, glyph, at + Vector3(0, 2.2, 0), Cassette3D.INK, 1.0)


# --- bench and props ---------------------------------------------------------

func _build_bench() -> void:
	var rect := World.BENCH
	var mat := BoxMesh.new()
	mat.size = Vector3(rect.size.x, 7, rect.size.y)
	var material := StandardMaterial3D.new()
	material.albedo_color = MAT
	material.albedo_texture = _grid_texture()
	material.uv1_scale = Vector3(rect.size.x / 24.0, rect.size.y / 24.0, 1.0)
	material.roughness = 0.92
	var node := MeshInstance3D.new()
	node.mesh = mat
	node.material_override = material
	node.position = Vector3(rect.position.x + rect.size.x * 0.5, 3.5, rect.position.y + rect.size.y * 0.5)
	add_child(node)

	# Return spot: felt disc where repaired tapes land.
	var disc := CylinderMesh.new()
	disc.top_radius = 42
	disc.bottom_radius = 44
	disc.height = 1.4
	disc.radial_segments = 24
	var disc_node := MeshInstance3D.new()
	disc_node.mesh = disc
	disc_node.material_override = _flat(Color("#2f3a2e"), 0.95)
	disc_node.position = Vector3(World.RETURN.x, 0.7, World.RETURN.y)
	add_child(disc_node)

	# Three tools resting on the mat.
	_tool_stick(Vector3(rect.position.x + 96, 8.5, rect.position.y + 120), 74, Color("#e0b64a"), 0.9)
	_tool_stick(Vector3(rect.position.x + 150, 8.5, rect.position.y + 126), 62, Color("#aeb6bd"), -0.7)
	_tool_stick(Vector3(rect.position.x + 200, 8.5, rect.position.y + 116), 66, Color("#5c6b5e"), 1.9)


func _tool_stick(at: Vector3, length: float, color: Color, angle: float) -> void:
	var mesh := BoxMesh.new()
	mesh.size = Vector3(length, 4.5, 7)
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.material_override = _flat(color, 0.6)
	node.position = at
	node.rotation.y = angle
	add_child(node)


func _build_props() -> void:
	var lamp_rect := World.LAMP
	var lamp_at := Vector3(lamp_rect.position.x + 58, 0, lamp_rect.position.y + 122)
	var brass := _flat(BRASS, 0.32, 0.75)
	var base := _cylinder(34, 38, 11, brass)
	base.position = lamp_at + Vector3(0, 5.5, 0)
	add_child(base)
	var stem := _cylinder(4, 4, 104, brass)
	stem.position = lamp_at + Vector3(0, 58, 0)
	add_child(stem)
	# The shade is a cone opening down and toward the table, so from above it reads as a
	# brass hood rather than a flat disc.
	var shade := _cylinder(9, 40, 44, brass)
	shade.position = lamp_at + Vector3(9, 126, 12)
	shade.rotation_degrees = Vector3(0, 0, -22)
	add_child(shade)
	var bulb := MeshInstance3D.new()
	var sphere := SphereMesh.new()
	sphere.radius = 11
	sphere.height = 22
	sphere.radial_segments = 16
	sphere.rings = 8
	bulb.mesh = sphere
	var glow := _flat(Color("#ffe4b0"), 0.4)
	glow.emission_enabled = true
	glow.emission = Color("#ffcf8a")
	glow.emission_energy_multiplier = 1.8
	bulb.material_override = glow
	bulb.position = lamp_at + Vector3(15, 108, 4)
	add_child(bulb)

	lamp_light = SpotLight3D.new()
	lamp_light.position = bulb.position + Vector3(0, -4, 0)
	lamp_light.rotation_degrees = Vector3(-90, 0, 0)
	lamp_light.spot_range = 520.0
	lamp_light.spot_angle = 46.0
	lamp_light.spot_attenuation = 0.9
	lamp_light.light_color = Color("#ffd79a")
	lamp_light.light_energy = 1.5
	lamp_light.shadow_enabled = false
	add_child(lamp_light)

	# A short stack of reference books, deliberately cool and dusty.
	var stack := [[479, 1591, 118, 24, Color("#5c4a3a")], [452, 1605, 92, 20, Color("#42545c")],
		[492, 1580, 104, 16, Color("#6a4b3c")]]
	for entry in stack:
		var size: Vector3 = Vector3(entry[2], entry[3], 46)
		var book := MeshInstance3D.new()
		var slab := BoxMesh.new()
		slab.size = size
		book.mesh = slab
		book.material_override = _flat(entry[4], 0.85)
		book.position = Vector3(entry[0] + size.x * 0.5, size.y * 0.5, entry[1])
		book.rotation.y = 0.06
		add_child(book)

	var pot := _cylinder(24, 18, 34, _flat(Color("#8a5c46"), 0.85))
	pot.position = Vector3(2540, 17, 1656)
	add_child(pot)
	for i in 5:
		var leaf := BoxMesh.new()
		leaf.size = Vector3(5, 56, 14)
		var blade := MeshInstance3D.new()
		blade.mesh = leaf
		blade.material_override = _flat(Color("#5d7a4a"), 0.9)
		blade.position = pot.position + Vector3(0, 46, 0)
		blade.rotation = Vector3(0.5 * (i - 2.0) * 0.16, i * 1.26, 0.32 * (i % 2) - 0.16)
		add_child(blade)


# --- geometry helpers --------------------------------------------------------

func _flat(color: Color, roughness: float, metallic := 0.0) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = roughness
	material.metallic = metallic
	return material


func _cylinder(top: float, bottom: float, height: float, material: Material) -> MeshInstance3D:
	var mesh := CylinderMesh.new()
	mesh.top_radius = top
	mesh.bottom_radius = bottom
	mesh.height = height
	mesh.radial_segments = 20
	mesh.rings = 1
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.material_override = material
	return node


func _grid_texture() -> ImageTexture:
	var image := Image.create_empty(64, 64, false, Image.FORMAT_RGBA8)
	var ground := Color("#39463c")
	var line := Color("#647a5e")
	for y in 64:
		for x in 64:
			image.set_pixel(x, y, line if x < 2 or y < 2 else ground)
	return ImageTexture.create_from_image(image)


func _rect_face(surface: SurfaceTool, rect: Rect2, height: float, color: Color) -> void:
	var points := PackedVector2Array([rect.position, Vector2(rect.end.x, rect.position.y),
		rect.end, Vector2(rect.position.x, rect.end.y)])
	_poly_face(surface, points, Vector3(0, height, 0), color, 1.0)


func _ring_wall(surface: SurfaceTool, lower: Rect2, upper: Rect2, y0: float, y1: float,
		color: Color) -> void:
	var a := _rect_points(lower)
	var b := _rect_points(upper)
	for i in 4:
		var j := (i + 1) % 4
		var midpoint := (a[i] + a[j]) * 0.5
		var outward := Vector3(midpoint.x - 1400.0, 0, midpoint.y - 900.0).normalized()
		_quad(surface, Vector3(a[i].x, y0, a[i].y), Vector3(a[j].x, y0, a[j].y),
			Vector3(b[j].x, y1, b[j].y), Vector3(b[i].x, y1, b[i].y), outward, color)


func _rect_points(rect: Rect2) -> PackedVector2Array:
	return PackedVector2Array([rect.position, Vector2(rect.end.x, rect.position.y), rect.end,
		Vector2(rect.position.x, rect.end.y)])


func _poly_face(surface: SurfaceTool, points: PackedVector2Array, offset: Vector3, color: Color,
		gain: float) -> void:
	var tinted := Color(color.r * gain, color.g * gain, color.b * gain)
	var indices := Geometry2D.triangulate_polygon(points)
	for i in range(0, indices.size(), 3):
		_flagged(surface, offset + Vector3(points[indices[i]].x, 0, points[indices[i]].y),
			offset + Vector3(points[indices[i + 1]].x, 0, points[indices[i + 1]].y),
			offset + Vector3(points[indices[i + 2]].x, 0, points[indices[i + 2]].y), Vector3.UP, tinted)


func _box(surface: SurfaceTool, at: Vector3, size: Vector3, color: Color, top_color: Color) -> void:
	var x := at.x
	var y := at.y
	var z := at.z
	var x1 := at.x + size.x
	var y1 := at.y + size.y
	var z1 := at.z + size.z
	_quad(surface, Vector3(x, y, z1), Vector3(x1, y, z1), Vector3(x1, y1, z1), Vector3(x, y1, z1),
		Vector3.BACK, color)
	_quad(surface, Vector3(x1, y, z), Vector3(x, y, z), Vector3(x, y1, z), Vector3(x1, y1, z),
		Vector3.FORWARD, color)
	_quad(surface, Vector3(x, y, z), Vector3(x, y, z1), Vector3(x, y1, z1), Vector3(x, y1, z),
		Vector3.LEFT, color.darkened(0.06))
	_quad(surface, Vector3(x1, y, z1), Vector3(x1, y, z), Vector3(x1, y1, z), Vector3(x1, y1, z1),
		Vector3.RIGHT, color.darkened(0.06))
	_quad(surface, Vector3(x, y1, z), Vector3(x1, y1, z), Vector3(x1, y1, z1), Vector3(x, y1, z1),
		Vector3.UP, top_color)


func _quad(surface: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, d: Vector3,
		outward: Vector3, color: Color) -> void:
	_flagged(surface, a, b, c, outward, color)
	_flagged(surface, a, c, d, outward, color)


func _flagged(surface: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, outward: Vector3,
		color: Color) -> void:
	var normal := (b - a).cross(c - a).normalized()
	if normal.dot(outward) < 0.0:
		var swap := b
		b = c
		c = swap
		normal = -normal
	for vertex in [a, c, b]:
		surface.set_normal(normal)
		surface.set_color(color)
		surface.add_vertex(vertex)
