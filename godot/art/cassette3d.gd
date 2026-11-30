extends Node3D
## Reusable cassette: thin beveled shell, recessed reel window, two reels, crisp label.
##
## The shell geometry is built once per (shell color, symbol) pair and shared by every
## instance on the table, so 400+ tapes cost one mesh upload each, not one per tape.
## Units are board units: the shell is 104 x 72 x 8.9, the same footprint the 2D layout
## and every hitbox already assume.

const U := 40.6
const HALF_THICKNESS := 0.11 * U
const WIDTH := 2.56 * U
const DEPTH := 1.77 * U

const SHELL: Array[Color] = [Color("#d94f4f"), Color("#e58a3c"), Color("#e3c04b"),
	Color("#7bb661"), Color("#4fa3a5"), Color("#5a8fd6"), Color("#9a6fc0"), Color("#e38fb8")]
const PAPER := Color("#dbc7a0")
const INK := Color("#3b2620")
const METAL := Color("#cbc4b1")
const WELL := Color("#2b1f1c")
const RIBBON := Color("#3a2a25")

static var _cache: Dictionary = {}
static var _shared_material: StandardMaterial3D
static var _grain: ImageTexture

@export_range(0, 7) var shell_color := 0:
	set(value):
		shell_color = value
		if is_node_ready():
			_apply()

@export_enum("Star", "Heart", "Moon", "Bolt") var symbol := 0:
	set(value):
		symbol = value
		if is_node_ready():
			_apply()

## The repair close-up needs to spin one reel, so it asks for the variant whose right
## spool is a separate node. On the table every tape keeps the single-surface mesh.
@export var separate_wheel := false:
	set(value):
		separate_wheel = value
		if is_node_ready():
			_apply()

@onready var _surface: MeshInstance3D = $Mesh
@onready var wheel: MeshInstance3D = $Wheel
@onready var sticker: MeshInstance3D = $Sticker

func _ready() -> void:
	_apply()

func _apply() -> void:
	_surface.mesh = mesh_for(shell_color, symbol, separate_wheel)
	wheel.mesh = reel_mesh() if separate_wheel else null
	if separate_wheel:
		wheel.position = Vector3(0.49 * U, 0.055 * U, 0.095 * U)
	sticker.mesh = sticker_mesh()
	sticker.position = Vector3(-0.85 * U, 0.108 * U, -0.482 * U)
	sticker.visible = false


static func mesh_for(color_index: int, symbol_index: int, separate_wheel := false) -> ArrayMesh:
	var key := (color_index * 4 + symbol_index) * 2 + (1 if separate_wheel else 0)
	if _cache.has(key):
		return _cache[key]
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	surface.set_material(material())
	var shell := SHELL[posmod(color_index, 8)]
	_build_shell(surface, shell)
	_build_reels(surface, separate_wheel)
	_build_details(surface)
	_build_symbol(surface, posmod(symbol_index, 4))
	var mesh: ArrayMesh = surface.commit()
	_cache[key] = mesh
	return mesh


## The right reel on its own, centred on the origin, so the repair view can turn it.
static func reel_mesh() -> ArrayMesh:
	var key := -1
	if _cache.has(key):
		return _cache[key]
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	surface.set_material(material())
	_reel(surface, Vector2.ZERO, -0.055)
	var mesh: ArrayMesh = surface.commit()
	_cache[key] = mesh
	return mesh


## A paper sticker that can be peeled: a quad pivoting on its left edge.
static func sticker_mesh() -> ArrayMesh:
	if _cache.has(-2):
		return _cache[-2]
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	surface.set_material(material())
	var points := PackedVector2Array([Vector2(0, -0.23), Vector2(0.52, -0.23),
		Vector2(0.52, 0.23), Vector2(0, 0.23)])
	_face(surface, points, 0.0, Color("#f6eccd"))
	_face(surface, PackedVector2Array([Vector2(0.03, -0.19), Vector2(0.49, -0.19),
		Vector2(0.49, 0.19), Vector2(0.03, 0.19)]), 0.004, Color("#e8d9ac"))
	var mesh: ArrayMesh = surface.commit()
	_cache[-2] = mesh
	return mesh


static func material() -> StandardMaterial3D:
	if _shared_material == null:
		_shared_material = StandardMaterial3D.new()
		_shared_material.vertex_color_use_as_albedo = true
		_shared_material.vertex_color_is_srgb = true
		_shared_material.albedo_color = Color.WHITE
		_shared_material.roughness = 0.44
		_shared_material.metallic = 0.0
		_shared_material.metallic_specular = 0.52
		# A fine moulded grain, triplanar so no UVs are needed on the procedural mesh.
		_shared_material.albedo_texture = grain_texture()
		_shared_material.uv1_triplanar = true
		_shared_material.uv1_scale = Vector3(0.16, 0.16, 0.16)
		# Rim light separates the shell from the table and stops the flat faces reading as
		# printed card. Kept low: this is satin plastic, not chrome.
		_shared_material.rim_enabled = true
		_shared_material.rim = 0.32
		_shared_material.rim_tint = 0.45
	return _shared_material


## Micro-grain, generated once: a soft speckle that breaks up large flat albedo areas.
static func grain_texture() -> ImageTexture:
	if _grain != null:
		return _grain
	var size := 96
	var noise := FastNoiseLite.new()
	noise.seed = 3
	noise.frequency = 0.09
	noise.fractal_octaves = 2
	var image := Image.create_empty(size, size, false, Image.FORMAT_RGBA8)
	for y in size:
		for x in size:
			var tone := 0.955 + noise.get_noise_2d(x, y) * 0.045
			image.set_pixel(x, y, Color(tone, tone, tone))
	_grain = ImageTexture.create_from_image(image)
	return _grain


# --- shell -------------------------------------------------------------------

static func _build_shell(surface: SurfaceTool, shell: Color) -> void:
	var edge := shell.darkened(0.24)
	var seam := shell.darkened(0.46)
	var glint := shell.lerp(Color("#fff6d8"), 0.42)
	var label := shell.lightened(0.10)
	var outside := _rounded(Vector2(2.56, 1.77), 0.125)
	var face := _rounded(Vector2(2.48, 1.69), 0.098)
	var cut := _rounded(Vector2(1.65, 0.46), 0.125, Vector2(0, 0.095))
	var recess := _rounded(Vector2(1.54, 0.38), 0.10, Vector2(0, 0.095))
	# Bottom, seam and the top bevel: this is the visible front edge of a loose tape.
	_wall(surface, outside, outside, -0.073, 0.052, edge)
	_wall(surface, outside, outside, -0.079, -0.073, seam)
	_wall(surface, _rounded(Vector2(2.45, 1.66), 0.09), outside, -0.11, -0.079, edge)
	# A brighter rollover catches the key light and gives the shell a hard plastic edge.
	_wall(surface, outside, face, 0.052, 0.104, glint)
	_ring(surface, face, cut, 0.104, shell)
	_wall(surface, recess, cut, 0.039, 0.104, edge, true)
	_face(surface, recess, 0.037, WELL)

	# Molding line and the two printed paper areas that make a cassette read as a cassette.
	_ring(surface, _rounded(Vector2(2.435, 1.643), 0.091),
		_rounded(Vector2(2.411, 1.619), 0.084), 0.105, glint)
	_face(surface, _rounded(Vector2(2.18, 0.39), 0.055, Vector2(0, -0.482)), 0.106, PAPER)
	_face(surface, PackedVector2Array([Vector2(-0.73, 0.83), Vector2(-0.56, 0.478),
		Vector2(0.56, 0.478), Vector2(0.73, 0.83)]), 0.106, edge)
	_face(surface, PackedVector2Array([Vector2(-0.68, 0.804), Vector2(-0.53, 0.508),
		Vector2(0.53, 0.508), Vector2(0.68, 0.804)]), 0.107, label)

	# +Z is the edge that faces out once the tape is filed, so it carries the spine label.
	_strip(surface, Vector2(-1.07, 0.886), Vector2(1.07, 0.886), -0.057, 0.041, Vector3.BACK, seam)
	_strip(surface, Vector2(-1.00, 0.889), Vector2(1.00, 0.889), -0.041, 0.028, Vector3.BACK, label)
	_strip(surface, Vector2(-0.62, 0.891), Vector2(0.62, 0.891), -0.028, 0.020, Vector3.BACK, PAPER)
	for x in [-0.82, 0.82]:
		_strip(surface, Vector2(x - 0.04, 0.891), Vector2(x + 0.04, 0.891), -0.022, 0.015, Vector3.BACK, INK)


static func _build_reels(surface: SurfaceTool, skip_right := false) -> void:
	_face(surface, _rounded(Vector2(0.94, 0.17), 0.02, Vector2(0, 0.096)), 0.040, RIBBON)
	for x in [-0.49, 0.49]:
		if skip_right and x > 0.0:
			continue
		_reel(surface, Vector2(x, 0.095))


## One spool: dark tape pack, metal hub ring, dark centre, six printed drive teeth.
static func _reel(surface: SurfaceTool, center: Vector2, lift := 0.0) -> void:
	_face(surface, _circle(center, 0.177, 16), 0.055 + lift, RIBBON)
	_ring(surface, _circle(center, 0.151, 16), _circle(center, 0.112, 16), 0.074 + lift, METAL)
	_face(surface, _circle(center, 0.115, 16), 0.073 + lift, WELL)
	for tooth in 6:
		var direction := Vector2.from_angle(TAU * tooth / 6.0)
		var tangent := direction.orthogonal()
		var point := center + direction * 0.100
		var tab := PackedVector2Array([point + tangent * 0.019, point - tangent * 0.019,
			point - tangent * 0.014 - direction * 0.031, point + tangent * 0.014 - direction * 0.031])
		_face(surface, tab, 0.075 + lift, PAPER)


static func _build_details(surface: SurfaceTool) -> void:
	for x in [-1.125, 1.125]:
		for z in [-0.716, 0.716]:
			var screw := Vector2(x, z)
			_face(surface, _circle(screw, 0.062, 10), 0.106, INK)
			_face(surface, _circle(screw, 0.043, 10), 0.107, METAL)
			_face(surface, _rounded(Vector2(0.056, 0.014), 0.004, screw), 0.108, WELL)
	for x in [-0.43, -0.15, 0.15, 0.43]:
		var pin := Vector2(x, 0.726 if absf(x) > 0.2 else 0.66)
		_face(surface, _circle(pin, 0.036, 10), 0.108, WELL)


static func _build_symbol(surface: SurfaceTool, shape: int) -> void:
	var points := symbol_points(shape)
	for i in points.size():
		points[i] += Vector2(0, -0.486)
	_face(surface, points, 0.1085, INK)


## Unit-scale outline of the four printed symbols, shared with the cabinet chips.
static func symbol_points(shape: int) -> PackedVector2Array:
	var points := PackedVector2Array()
	match shape:
		0:
			for i in 10:
				var radius := 0.185 if i % 2 == 0 else 0.079
				points.append(Vector2.from_angle(-PI / 2.0 + i * TAU / 10.0) * radius)
		1:
			for i in 28:
				var t := TAU * i / 28.0
				points.append(Vector2(16.0 * pow(sin(t), 3.0),
					-13.0 * cos(t) + 5.0 * cos(2.0 * t) + 2.0 * cos(3.0 * t) + cos(4.0 * t)) * 0.0102)
		2:
			for i in 17:
				points.append(Vector2.from_angle(deg_to_rad(325.0 - i * 255.0 / 16.0)) * 0.166)
			var start := points[-1]
			var finish := points[0]
			var control := Vector2(-0.19, -0.08)
			for i in range(1, 16):
				var t := i / 16.0
				points.append(start.lerp(control, t).lerp(control.lerp(finish, t), t))
		3:
			points = PackedVector2Array([Vector2(0.035, -0.173), Vector2(0.142, -0.173),
				Vector2(0.038, -0.025), Vector2(0.132, -0.025), Vector2(-0.108, 0.173),
				Vector2(-0.029, 0.026), Vector2(-0.126, 0.026)])
	return points


# --- geometry helpers --------------------------------------------------------

static func _rounded(dim: Vector2, radius: float, center := Vector2.ZERO) -> PackedVector2Array:
	var points := PackedVector2Array()
	for corner in 4:
		var bisector := Vector2.from_angle((corner * 0.5 + 0.25) * PI)
		var offset := Vector2(signf(bisector.x), signf(bisector.y)) * (dim / 2.0 - Vector2.ONE * radius)
		for i in 4:
			var angle := (corner + i / 3.0) * PI / 2.0
			points.append(center + offset + Vector2.from_angle(angle) * radius)
	return points


static func _circle(center: Vector2, radius: float, sides: int) -> PackedVector2Array:
	var points := PackedVector2Array()
	for i in sides:
		points.append(center + Vector2.from_angle(i * TAU / sides) * radius)
	return points


static func _face(surface: SurfaceTool, points: PackedVector2Array, height: float, color: Color) -> void:
	var indices := Geometry2D.triangulate_polygon(points)
	for i in range(0, indices.size(), 3):
		_triangle(surface, _point(points[indices[i]], height), _point(points[indices[i + 1]], height),
			_point(points[indices[i + 2]], height), Vector3.UP, color)


static func _ring(surface: SurfaceTool, outer: PackedVector2Array, inner: PackedVector2Array,
		height: float, color: Color) -> void:
	_wall(surface, outer, inner, height, height, color)


static func _wall(surface: SurfaceTool, lower: PackedVector2Array, upper: PackedVector2Array,
		y0: float, y1: float, color: Color, inside := false) -> void:
	for i in lower.size():
		var j := (i + 1) % lower.size()
		var edge := lower[j] - lower[i]
		var outward := Vector3(edge.y, 0, -edge.x)
		if inside:
			outward = -outward
		if y0 == y1:
			outward = Vector3.UP
		elif lower[i] != upper[i]:
			outward += Vector3.UP * edge.length()
		_quad(surface, _point(lower[i], y0), _point(lower[j], y0),
			_point(upper[j], y1), _point(upper[i], y1), outward, color)


static func _strip(surface: SurfaceTool, left: Vector2, right: Vector2, bottom: float, top: float,
		outward: Vector3, color: Color) -> void:
	_quad(surface, _point(left, bottom), _point(right, bottom),
		_point(right, top), _point(left, top), outward, color)


static func _point(point: Vector2, height: float) -> Vector3:
	return Vector3(point.x, height, point.y) * U


static func _quad(surface: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, d: Vector3,
		outward: Vector3, color: Color) -> void:
	_triangle(surface, a, b, c, outward, color)
	_triangle(surface, a, c, d, outward, color)


static func _triangle(surface: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, outward: Vector3,
		color: Color) -> void:
	var normal := (b - a).cross(c - a).normalized()
	if normal.dot(outward) < 0:
		var earlier := b
		b = c
		c = earlier
		normal = -normal
	# A whisper of baked occlusion: enough to read the bevel, not enough to fight the light.
	for vertex in [a, c, b]:
		surface.set_normal(normal)
		surface.set_color(_shade(color, vertex))
		surface.add_vertex(vertex)


## Moulded-plastic falloff, evaluated per vertex so large faces carry a gradient instead
## of one flat fill: brightest across the middle of the shell, easing off toward the edges.
static func _shade(color: Color, at: Vector3) -> Color:
	var u := at.x / (1.28 * U)
	var v := at.z / (0.885 * U)
	var dome := clampf(1.0 - (u * u + v * v) * 0.30, 0.0, 1.0)
	var shade := 0.935 + 0.065 * dome
	var warm := clampf(0.5 - u * 0.5, 0.0, 1.0)
	return Color(color.r * shade, color.g * shade * (0.988 + 0.012 * warm),
		color.b * shade * (0.978 + 0.022 * warm))
