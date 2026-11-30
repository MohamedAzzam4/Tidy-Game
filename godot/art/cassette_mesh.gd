@tool
extends MeshInstance3D
## The shell stays identical for every color and symbol. X is the long edge, Y is up.

const PLASTIC := 0
const EDGE := 1
const SEAM := 2
const GLINT := 3
const PAPER := 4
const INK := 5
const WELL := 6
const RIBBON := 7
const METAL := 8
const LABEL := 9
const PALETTE := [Color("#e56460"), Color("#ef9146"), Color("#efbc45"), Color("#9ab04e"),
	Color("#46b4b1"), Color("#658bd0"), Color("#a985bd"), Color("#e783a8")]

@export_range(0, 7) var shell_color := 4:
	set(value):
		shell_color = value
		if is_node_ready():
			_apply_color()
@export_enum("Star", "Heart", "Moon", "Bolt") var symbol := 0:
	set(value):
		symbol = value
		if is_node_ready():
			_emblem.mesh = _emblems[symbol]

var _emblem: MeshInstance3D
var _emblems: Array[ArrayMesh] = []
var _layers: Array[SurfaceTool] = []

func _ready() -> void:
	for layer in 10:
		var surface := SurfaceTool.new()
		surface.begin(Mesh.PRIMITIVE_TRIANGLES)
		_layers.append(surface)
	_build_shell()
	_build_reels()
	_build_details()
	var shell_mesh := ArrayMesh.new()
	for layer in _layers:
		layer.commit(shell_mesh)
	mesh = shell_mesh

	_emblem = MeshInstance3D.new()
	_emblem.material_override = _material(Color("#4c3029"))
	add_child(_emblem)
	for shape in 4:
		_emblems.append(_symbol_mesh(shape))
	_emblem.mesh = _emblems[symbol]
	_apply_color()
	_layers.clear()

func _apply_color() -> void:
	var color: Color = PALETTE[shell_color]
	var colors: Array[Color] = [color, color.darkened(0.25), color.darkened(0.48),
		color.lerp(Color("#fff5ce"), 0.45), Color("#f6ddb2"), Color("#4c3029"),
		Color("#332420"), Color("#4e3830"), Color("#b9b2a0"), color.lightened(0.22)]
	for i in colors.size():
		set_surface_override_material(i, _material(colors[i]))

func _material(color: Color) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = 0.76
	material.metallic_specular = 0.22
	material.vertex_color_use_as_albedo = true
	return material

func _build_shell() -> void:
	var outside := _rounded(Vector2(2.56, 1.77), 0.125)
	var face := _rounded(Vector2(2.48, 1.69), 0.098)
	var cut := _rounded(Vector2(1.65, 0.46), 0.125, Vector2(0, 0.095))
	var recess := _rounded(Vector2(1.54, 0.38), 0.10, Vector2(0, 0.095))
	_wall(_layers[EDGE], outside, outside, -0.073, 0.052)
	_wall(_layers[SEAM], outside, outside, -0.079, -0.073)
	_wall(_layers[EDGE], _rounded(Vector2(2.45, 1.66), 0.09), outside, -0.11, -0.079)
	_wall(_layers[PLASTIC], outside, face, 0.052, 0.104)
	_ring(_layers[PLASTIC], face, cut, 0.104)
	_wall(_layers[EDGE], recess, cut, 0.039, 0.104, true)
	_face(_layers[WELL], recess, 0.037)

	# Two short molding lines along the upper shell.
	var lip := _rounded(Vector2(2.435, 1.643), 0.091)
	_ring(_layers[GLINT], lip, _rounded(Vector2(2.411, 1.619), 0.084), 0.105)
	_face(_layers[PAPER], _rounded(Vector2(2.18, 0.39), 0.055, Vector2(0, -0.482)), 0.106)
	_face(_layers[EDGE], PackedVector2Array([Vector2(-0.73, 0.83), Vector2(-0.56, 0.478),
		Vector2(0.56, 0.478), Vector2(0.73, 0.83)]), 0.106)
	_face(_layers[LABEL], PackedVector2Array([Vector2(-0.68, 0.804), Vector2(-0.53, 0.508),
		Vector2(0.53, 0.508), Vector2(0.68, 0.804)]), 0.107)

	# This edge faces out once the cassette is filed.
	_strip(_layers[SEAM], Vector2(-1.07, 0.886), Vector2(1.07, 0.886), -0.057, 0.041, Vector3.BACK)
	_strip(_layers[LABEL], Vector2(-1.00, 0.889), Vector2(1.00, 0.889), -0.041, 0.028, Vector3.BACK)
	_strip(_layers[PAPER], Vector2(-0.65, 0.891), Vector2(0.65, 0.891), -0.028, 0.020, Vector3.BACK)
	for x in [-0.82, 0.82]:
		_strip(_layers[INK], Vector2(x - 0.04, 0.891), Vector2(x + 0.04, 0.891), -0.022, 0.015, Vector3.BACK)

func _build_reels() -> void:
	var bridge := _rounded(Vector2(0.94, 0.17), 0.02, Vector2(0, 0.096))
	_face(_layers[RIBBON], bridge, 0.040)
	for x in [-0.49, 0.49]:
		var center := Vector2(x, 0.095)
		_face(_layers[RIBBON], _circle(center, 0.177, 20), 0.055)
		_ring(_layers[METAL], _circle(center, 0.151, 20), _circle(center, 0.112, 20), 0.074)
		_face(_layers[WELL], _circle(center, 0.115, 20), 0.073)
		for tooth in 6:
			var direction := Vector2.from_angle(TAU * tooth / 6.0)
			var tangent := direction.orthogonal()
			var point := center + direction * 0.100
			var tab := PackedVector2Array([point + tangent * 0.019, point - tangent * 0.019,
				point - tangent * 0.014 - direction * 0.031, point + tangent * 0.014 - direction * 0.031])
			_face(_layers[PAPER], tab, 0.075)

func _build_details() -> void:
	for x in [-1.125, 1.125]:
		for z in [-0.716, 0.716]:
			var screw := Vector2(x, z)
			_face(_layers[INK], _circle(screw, 0.062, 12), 0.106)
			_face(_layers[METAL], _circle(screw, 0.043, 12), 0.107)
			_face(_layers[WELL], _rounded(Vector2(0.056, 0.014), 0.004, screw), 0.108)
	for x in [-0.43, -0.15, 0.15, 0.43]:
		var pin := Vector2(x, 0.726 if absf(x) > 0.2 else 0.66)
		_face(_layers[WELL], _circle(pin, 0.036, 12), 0.108)
		_ring(_layers[GLINT], _circle(pin, 0.044, 12), _circle(pin, 0.036, 12), 0.108)

func _symbol_mesh(shape: int) -> ArrayMesh:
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
	for i in points.size():
		points[i] += Vector2(0, -0.486)
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	_face(surface, points, 0.108)
	return surface.commit()

func _rounded(dim: Vector2, radius: float, center: Vector2 = Vector2.ZERO) -> PackedVector2Array:
	var points := PackedVector2Array()
	for corner in 4:
		var bisector := Vector2.from_angle((corner * 0.5 + 0.25) * PI)
		var offset := Vector2(signf(bisector.x), signf(bisector.y)) * (dim / 2.0 - Vector2.ONE * radius)
		for i in 4:
			var angle := (corner + i / 3.0) * PI / 2.0
			points.append(center + offset + Vector2.from_angle(angle) * radius)
	return points

func _circle(center: Vector2, radius: float, sides: int) -> PackedVector2Array:
	var points := PackedVector2Array()
	for i in sides:
		points.append(center + Vector2.from_angle(i * TAU / sides) * radius)
	return points

func _face(surface: SurfaceTool, points: PackedVector2Array, height: float) -> void:
	var indices := Geometry2D.triangulate_polygon(points)
	for i in range(0, indices.size(), 3):
		_triangle(surface, _point(points[indices[i]], height), _point(points[indices[i + 1]], height),
			_point(points[indices[i + 2]], height), Vector3.UP)

func _ring(surface: SurfaceTool, outer: PackedVector2Array, inner: PackedVector2Array, height: float) -> void:
	_wall(surface, outer, inner, height, height)

func _wall(surface: SurfaceTool, lower: PackedVector2Array, upper: PackedVector2Array, y0: float, y1: float, inside := false) -> void:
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
			_point(upper[j], y1), _point(upper[i], y1), outward)

func _strip(surface: SurfaceTool, left: Vector2, right: Vector2, bottom: float, top: float, outward: Vector3) -> void:
	_quad(surface, _point(left, bottom), _point(right, bottom),
		_point(right, top), _point(left, top), outward)

func _point(point: Vector2, height: float) -> Vector3:
	return Vector3(point.x, height, point.y)

func _quad(surface: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, d: Vector3, outward: Vector3) -> void:
	_triangle(surface, a, b, c, outward)
	_triangle(surface, a, c, d, outward)

func _triangle(surface: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, outward: Vector3) -> void:
	var normal := (b - a).cross(c - a).normalized()
	if normal.dot(outward) < 0:
		var earlier := b
		b = c
		c = earlier
		normal = -normal
	for vertex in [a, c, b]:
		surface.set_normal(normal)
		var shade := clampf(0.99 - vertex.z * 0.07 - vertex.x * 0.022, 0.88, 1.0)
		surface.set_color(Color(shade, shade, shade))
		surface.add_vertex(vertex)
