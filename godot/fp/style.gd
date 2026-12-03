class_name Style
extends RefCounted
## Ligne-claire translation for 3D: flat cel bands + constant-width ink outline + drawn textures.

const INK := Color("#2b1a12")
const INK_WARM := Color("#3a241a")
const TEX := "res://fp/tex/"

## Muted palette measured off the concept (image-6dc68573.jpg): brick red,
## dusty rose, mustard, ochre, sage, teal, denim, slate, plum, mauve, cream,
## charcoal. Saturation pulled down so stacks read as paper labels, not neon.
const SHELL: Array[Color] = [
	Color("#b25449"), Color("#c08374"), Color("#e0a93f"), Color("#c08a3e"),
	Color("#8fa173"), Color("#4f8a86"), Color("#5b7fa6"), Color("#6f7f96"),
	Color("#7d4f68"), Color("#9c7b8a"), Color("#e8d6b4"), Color("#4a4038")
]

const SHELL_RICH: Array[Color] = [
	Color("#b25449"), Color("#c08374"), Color("#e0a93f"), Color("#c08a3e"),
	Color("#8fa173"), Color("#4f8a86"), Color("#5b7fa6"), Color("#6f7f96"),
	Color("#7d4f68"), Color("#9c7b8a"), Color("#e8d6b4"), Color("#4a4038")
]
const SH_TOON := preload("res://fp/sh/toon.gdshader")
const SH_OUTLINE := preload("res://fp/sh/outline.gdshader")

static var _cache: Dictionary = {}

## Hull ink is now a backstop only: the screen-space ink pass (sh/ink_post.gdshader)
## draws the visible line, so hulls stay thin to avoid double/dotted edges.
const HULL_SCALE := 0.12

static func outline(width := 1.0, color := INK) -> ShaderMaterial:
	width = width * HULL_SCALE
	var key := "out_%s_%s" % [width, color.to_html()]
	if _cache.has(key):
		return _cache[key]
	var m := ShaderMaterial.new()
	m.shader = SH_OUTLINE
	m.set_shader_parameter("width", width)
	m.set_shader_parameter("color", color.srgb_to_linear())
	_cache[key] = m
	return m

## A copy of one surface drawn with the ink pass, for meshes that are not cassettes.
## Uses the screen-constant hull shader: same line weight near and far, no gaps.
static func outline_node(mesh: ArrayMesh, surface := 0, width := 7.0) -> MeshInstance3D:
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, mesh.surface_get_arrays(surface))
	var mi := MeshInstance3D.new()
	mi.mesh = m
	mi.material_override = outline(width)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi


## Flat-colour or textured cel material. `tex_name` is a file in res://fp/tex/.
static func toon(color: Color, tex_name := "", uv_scale := 1.0, opts := {}) -> ShaderMaterial:
	var inst_color: bool = opts.get("instance_color", false)
	var scissor: bool = opts.get("alpha_scissor", false)
	var ow: float = opts.get("outline", 1.0)
	var emissive: float = opts.get("emission", 0.0)
	var unlit: bool = opts.get("unlit", false)
	var key := "t_%s_%s_%s_%s_%s_%s_%s_%s" % [color.to_html(), tex_name, uv_scale, inst_color, scissor, ow, emissive, unlit]
	if _cache.has(key):
		return _cache[key]
	var m := ShaderMaterial.new()
	m.shader = SH_TOON
	m.set_shader_parameter("albedo", color.srgb_to_linear())
	if tex_name != "":
		m.set_shader_parameter("tex", load(TEX + tex_name))
		m.set_shader_parameter("use_tex", true)
		m.set_shader_parameter("tex_scale", uv_scale)
	m.set_shader_parameter("use_instance_color", inst_color)
	m.set_shader_parameter("alpha_scissor", scissor)
	m.set_shader_parameter("shade_floor", opts.get("shade_floor", 0.0))
	if emissive > 0.0:
		m.set_shader_parameter("emission_color", color.srgb_to_linear())
		m.set_shader_parameter("emission_strength", emissive)
	if ow > 0.0:
		m.next_pass = outline(ow, opts.get("ink", INK))
	_cache[key] = m
	return m


## glb meshes authored outside Blender arrive without normals, which renders
## them black. Rebuild the arrays with generated normals.
static func with_normals(arr: Array) -> Array:
	var have = arr[Mesh.ARRAY_NORMAL]
	if have != null and have.size() == arr[Mesh.ARRAY_VERTEX].size():
		return arr
	var tmp := ArrayMesh.new()
	tmp.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	var st := SurfaceTool.new()
	st.create_from(tmp, 0)
	st.generate_normals()
	return st.commit_to_arrays()


## Same, for a whole imported mesh: a copy with normals and its materials kept.
static func mesh_with_normals(src: Mesh) -> ArrayMesh:
	var out := ArrayMesh.new()
	for si in src.get_surface_count():
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, with_normals(src.surface_get_arrays(si)))
		var mat = src.surface_get_material(si)
		if mat != null:
			out.surface_set_material(out.get_surface_count() - 1, mat)
	return out
