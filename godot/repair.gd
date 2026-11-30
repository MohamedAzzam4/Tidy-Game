extends Control
## The repair bench: a close-up of a physical workstation, drawn in its own 3D viewport.
##
## Input still arrives as screen coordinates and the phase machine is unchanged, so the
## rewind circle, the sticker peel and the smoke tests all behave exactly as before. The
## only new contract is that `_hub()`, `_patch()` and `_tool_home()` now come from
## unprojecting real geometry instead of fixed pixel offsets.

signal finished(id: int)
signal dismissed
signal ratcheted

const World := preload("res://world.gd")
const CassetteScene := preload("res://art/cassette3d.tscn")
const CREAM := Color("#ffe8c2")
const GOLD := Color("#dfac74")
const DARK := Color("#22160f")
const MAT_COLOR := Color("#3a473c")
const ATLAS := preload("res://assets/board-art.png")
const FRAMES := preload("res://assets/art_frames.gd").FRAMES

const U := 40.6
# 34 degrees off vertical: lower than the table camera, so the bench reads as a place you
# lean over rather than a plan view.
const TILT := 0.5934119456780721
const DISTANCE := 372.0
const CASSETTE_Y := 4.5
const SURFACE := 4.9

var tape_id := -1
var mesh_art := true
var combo := 0
var kind := ""
var phase := 0
var progress := 0.0
var grabbed := false
var tool_point := Vector2.ZERO
var prior_angle := 0.0
var winding := false
var wound := 0.0
var ratchet_step := 0
var last_scrub := Vector2.ZERO
var finishing := false
var close_button: Button

var view: SubViewport
var container: SubViewportContainer
var stage: Node3D
var camera: Camera3D
var cassette: Node3D
var wheel: MeshInstance3D
var sticker: MeshInstance3D
var ribbon: Node3D
var tools: Dictionary = {}
var ui: Control

var _built := false
var _shown_combo := -1

func _ready() -> void:
	_build()
	close_button = Button.new()
	close_button.text = "Back to table   [Esc]"
	close_button.flat = true
	close_button.focus_mode = Control.FOCUS_NONE
	close_button.add_theme_color_override("font_color", Color(0.93, 0.85, 0.72))
	close_button.add_theme_color_override("font_hover_color", Color(1, 0.96, 0.88))
	close_button.add_theme_font_size_override("font_size", 15)
	close_button.pressed.connect(_close)
	add_child(close_button)
	resized.connect(_layout)


# --- construction ------------------------------------------------------------

func _build() -> void:
	if _built:
		return
	_built = true

	view = SubViewport.new()
	view.own_world_3d = true
	view.msaa_3d = Viewport.MSAA_4X
	view.render_target_update_mode = SubViewport.UPDATE_WHEN_VISIBLE
	view.size = Vector2i(1280, 800)
	container = SubViewportContainer.new()
	container.name = "Bench"
	container.stretch = true
	container.mouse_filter = Control.MOUSE_FILTER_IGNORE
	container.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(container)
	container.add_child(view)

	stage = Node3D.new()
	stage.name = "Stage"
	view.add_child(stage)
	_build_light()
	_build_bench()
	_build_cassette()
	_build_tools()

	camera = Camera3D.new()
	camera.fov = 30.0
	camera.near = 2.0
	camera.far = 4000.0
	stage.add_child(camera)
	camera.make_current()
	_aim()

	ui = Control.new()
	ui.name = "Overlay"
	ui.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	ui.draw.connect(_paint.bind(ui))
	add_child(ui)


func _build_light() -> void:
	var environment := Environment.new()
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color("#0c0806")
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("#96a0b4")
	environment.ambient_light_energy = 0.34
	environment.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	environment.tonemap_exposure = 0.94
	environment.glow_enabled = false
	var node := WorldEnvironment.new()
	node.environment = environment
	stage.add_child(node)

	var key := DirectionalLight3D.new()
	# Light from the back-left of the bench so the cassette throws a shadow toward the
	# viewer, where it can actually be seen.
	key.rotation_degrees = Vector3(-50, 34, 0)
	key.light_color = Color("#fff0e0")
	key.light_energy = 0.74
	key.shadow_enabled = true
	key.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	key.directional_shadow_max_distance = 1100.0
	key.shadow_blur = 1.3
	key.shadow_bias = 0.03
	stage.add_child(key)

	var fill := DirectionalLight3D.new()
	fill.rotation_degrees = Vector3(-58, -150, 0)
	fill.light_color = Color("#cfe0ff")
	fill.light_energy = 0.26
	stage.add_child(fill)


func _build_bench() -> void:
	var top := MeshInstance3D.new()
	var slab := BoxMesh.new()
	slab.size = Vector3(1700, 44, 1100)
	top.mesh = slab
	top.position = Vector3(0, -36, 0)
	top.material_override = _flat(Color("#3a2517"), 0.82)
	stage.add_child(top)

	# The cutting mat: its far edge is deliberately inside the frame so the bench reads as
	# a real slab with a lip, the same way the tabletop does on the board.
	var mat := MeshInstance3D.new()
	var slab2 := BoxMesh.new()
	slab2.size = Vector3(430, 14, 214)
	mat.mesh = slab2
	mat.position = Vector3(6, -7, 16)
	mat.rotation.y = 0.012
	var material := _flat(MAT_COLOR, 0.95)
	material.albedo_texture = _grid_texture()
	# One grid square is 10 units, which is a quarter of a cassette width.
	material.uv1_scale = Vector3(43, 21.4, 1)
	mat.material_override = material
	stage.add_child(mat)

	# A couple of screws and a folded cloth, so the working area is not bare.
	for at in [Vector3(-232, 2, -104), Vector3(-206, 2, -92), Vector3(-214, 2, -124)]:
		var screw := MeshInstance3D.new()
		var head := CylinderMesh.new()
		head.top_radius = 5
		head.bottom_radius = 5
		head.height = 4
		head.radial_segments = 12
		screw.mesh = head
		screw.material_override = _flat(Color("#b7b0a0"), 0.35, 0.8)
		screw.position = at
		stage.add_child(screw)

	var cloth := MeshInstance3D.new()
	var fold := BoxMesh.new()
	fold.size = Vector3(96, 12, 74)
	cloth.mesh = fold
	cloth.material_override = _flat(Color("#8d7f6a"), 0.95)
	cloth.position = Vector3(228, 6, -96)
	cloth.rotation.y = 0.22
	stage.add_child(cloth)
	var cloth2 := MeshInstance3D.new()
	var fold2 := BoxMesh.new()
	fold2.size = Vector3(70, 9, 54)
	cloth2.mesh = fold2
	cloth2.material_override = _flat(Color("#a2947c"), 0.95)
	cloth2.position = Vector3(224, 14, -92)
	cloth2.rotation.y = -0.14
	stage.add_child(cloth2)


func _build_cassette() -> void:
	cassette = CassetteScene.instantiate()
	cassette.separate_wheel = true
	cassette.position = Vector3(0, CASSETTE_Y, 0)
	cassette.rotation.y = -0.05
	stage.add_child(cassette)
	wheel = cassette.get_node("Wheel")
	sticker = cassette.get_node("Sticker")

	ribbon = Node3D.new()
	ribbon.position = Vector3(0.49 * U, 3.2, 0.095 * U)
	cassette.add_child(ribbon)
	var strand := MeshInstance3D.new()
	var strand_mesh := BoxMesh.new()
	strand_mesh.size = Vector3(40, 1.1, 3.6)
	strand.mesh = strand_mesh
	strand.material_override = _flat(Color("#301f1a"), 0.55)
	strand.position = Vector3(-20, 0, 0)
	ribbon.add_child(strand)


func _build_tools() -> void:
	# Pencil: origin is the graphite tip, barrel runs along +Z and rises toward the player.
	var pencil := Node3D.new()
	stage.add_child(pencil)
	_part(pencil, _cone(3.3, 11), Color("#e8c98e"), 0.65, Vector3(0, 0, 5.5), Vector3(PI * 0.5, 0, 0))
	_part(pencil, _cyl(3.4, 3.4, 76, 6), Color("#e0b64a"), 0.55, Vector3(0, 0, 48), Vector3(PI * 0.5, 0, 0))
	_part(pencil, _cyl(3.5, 3.5, 8, 12), Color("#b7b0a0"), 0.35, Vector3(0, 0, 90), Vector3(PI * 0.5, 0, 0))
	_part(pencil, _cyl(3.3, 3.3, 10, 12), Color("#d98a99"), 0.7, Vector3(0, 0, 99), Vector3(PI * 0.5, 0, 0))
	tools["pencil"] = pencil

	# Tweezers: two sprung blades meeting at the tip.
	var tweezers := Node3D.new()
	stage.add_child(tweezers)
	for side in [-1.0, 1.0]:
		var blade := _part(tweezers, _box(2.0, 1.6, 74), Color("#b9c2c9"), 0.32,
			Vector3(side * 2.4, 0, 36), Vector3(-0.02, side * 0.03, 0))
		blade.material_override.metallic = 0.8
	_part(tweezers, _box(8, 2.4, 10), Color("#8d979e"), 0.35, Vector3(0, 0, 58))
	tools["tweezers"] = tweezers

	# Cloth: a soft pad, origin at its centre.
	var cloth := Node3D.new()
	stage.add_child(cloth)
	_part(cloth, _box(70, 12, 54), Color("#c3b79d"), 0.95, Vector3(0, 6, 0))
	_part(cloth, _box(48, 8, 36), Color("#d6cbb0"), 0.95, Vector3(3, 14, 2), Vector3(0, 0.3, 0))
	tools["cloth"] = cloth

	# Marker: fat barrel with a chisel tip.
	var marker := Node3D.new()
	stage.add_child(marker)
	_part(marker, _cone(4.4, 9), Color("#3f3a35"), 0.6, Vector3(0, 0, 4.5), Vector3(PI * 0.5, 0, 0))
	_part(marker, _cyl(6.2, 6.2, 62, 16), Color("#4f6b57"), 0.5, Vector3(0, 0, 40), Vector3(PI * 0.5, 0, 0))
	_part(marker, _cyl(6.4, 6.4, 12, 16), Color("#2f3a30"), 0.5, Vector3(0, 0, 76), Vector3(PI * 0.5, 0, 0))
	tools["marker"] = marker

	# The fresh sticker the player presses down is the cassette's own sticker node, so
	# nothing extra is needed here.
	for tool_key: String in tools:
		tools[tool_key].visible = false


# --- projection --------------------------------------------------------------

func _aim() -> void:
	var focus := Vector3(0, 4, 10)
	var direction := Vector3(0, cos(TILT), sin(TILT))
	camera.position = focus + direction * DISTANCE
	camera.look_at(focus, Vector3.UP)


func _hub() -> Vector2:
	if camera == null:
		return size * 0.5 + Vector2(88, -9)
	return camera.unproject_position(cassette.to_global(Vector3(0.49 * U, 0.077 * U, 0.095 * U)))


func _patch() -> Vector2:
	if camera == null:
		return size * 0.5 + Vector2(-5, 44)
	return camera.unproject_position(cassette.to_global(Vector3(-0.59 * U, 0.112 * U, -0.482 * U)))


func _tool_home() -> Vector2:
	return size * Vector2(0.15, 0.80)


## Screen point to a point on a horizontal plane at `height`.
func _world_at(point: Vector2, height: float) -> Vector3:
	if camera == null:
		return Vector3.ZERO
	var origin := camera.project_ray_origin(point)
	var direction := camera.project_ray_normal(point)
	if absf(direction.y) < 0.02:
		return origin
	return origin + direction * ((height - origin.y) / direction.y)


## Tools rest on the mat, then step up onto the cassette shell as they cross it. Without
## this a pencil pointed at the hub would sink into the plastic.
func _surface_height(point: Vector2) -> float:
	var ground := _world_at(point, 0.0)
	var top := CASSETTE_Y + 0.107 * U
	var outside := maxf(absf(ground.x) - 52.0, absf(ground.z) - 36.0)
	return lerpf(top, 0.8, clampf((outside + 4.0) / 12.0, 0.0, 1.0))


# --- lifecycle ---------------------------------------------------------------

func _layout() -> void:
	if close_button != null:
		close_button.position = Vector2(maxf(12, size.x - 208), 22)
		close_button.size = Vector2(188, 38)
	if _built:
		_aim()
	if ui != null:
		ui.queue_redraw()


func open(id: int, defect: String, group: int) -> void:
	tape_id = id
	kind = defect
	combo = group
	phase = 0
	progress = 0.0
	wound = 0.0
	ratchet_step = 0
	grabbed = false
	winding = false
	finishing = false
	prior_angle = 0.0
	_shown_combo = -1
	tool_point = _tool_home()
	_layout()
	_sync_stage()
	if container != null:
		container.visible = mesh_art
	if ui != null:
		ui.visible = mesh_art
	show()
	queue_redraw()
	if ui != null:
		ui.queue_redraw()


func _process(_delta: float) -> void:
	if not visible or not _built:
		return
	_sync_stage()


func _sync_stage() -> void:
	if not _built or cassette == null:
		return
	if _shown_combo != combo:
		_shown_combo = combo
		cassette.shell_color = floori(combo / 4.0)
		cassette.symbol = combo % 4

	var active := _active_tool()
	for tool_key: String in tools:
		tools[tool_key].visible = tool_key == active
	var node: Node3D = tools.get(active, null)
	if node != null:
		node.position = _world_at(tool_point, _surface_height(tool_point))
		if active == "pencil":
			var angle := prior_angle if (kind == "rewind" and phase in [1, 2]) else -2.5
			node.rotation = Vector3(-0.20, PI * 0.5 - angle, 0)
		else:
			node.rotation = Vector3(0, -0.7, 0)

	if wheel != null:
		wheel.rotation.y = -wound
		wheel.visible = cassette.separate_wheel

	if ribbon != null:
		ribbon.visible = kind == "rewind" and phase < 2
		ribbon.scale = Vector3(maxf(0.02, 1.0 - progress), 1, 1)

	if sticker != null:
		_sync_sticker()


func _sync_sticker() -> void:
	var patch_y := 0.112 * U
	match kind:
		"sticker":
			if phase == 1:
				sticker.visible = false
				return
			sticker.visible = true
			sticker.position.y = patch_y
			if phase == 0:
				# The corner lifts and the whole patch curls back as the tweezers pull.
				sticker.rotation.z = clampf(progress, 0.0, 0.55) * 2.3
			elif phase == 2:
				sticker.rotation.z = 0.0
				sticker.position.y = patch_y + 7.0
			else:
				sticker.rotation.z = 0.0
				sticker.position.y = patch_y
		"paint":
			# Repainting keeps the sticker out of the way; the marker does the work.
			sticker.visible = false
		_:
			sticker.visible = false


func _active_tool() -> String:
	match kind:
		"rewind":
			return "pencil"
		"sticker":
			return ["tweezers", "cloth", "marker", ""][clampi(phase, 0, 3)]
		"paint":
			return "marker"
	return "pencil"


# --- input (unchanged mechanics) ---------------------------------------------

func _input(event: InputEvent) -> void:
	if not visible:
		return
	if event is InputEventKey and event.pressed and event.keycode == KEY_ESCAPE:
		_close()
		get_viewport().set_input_as_handled()
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			_press(event.position, event.double_click)
		else:
			grabbed = false
			winding = false
			if phase == 0 or kind != "rewind":
				tool_point = _tool_home()
			elif phase == 3:
				phase = 2
				tool_point = _hub()
			queue_redraw()
			if ui != null:
				ui.queue_redraw()
	elif event is InputEventMouseMotion:
		_move(event.position)


func _press(at: Vector2, double_click: bool) -> void:
	if finishing:
		return
	if kind == "rewind":
		if phase == 1 and at.distance_to(_hub()) < 105 and at.distance_to(_hub()) >= 9:
			grabbed = true
			winding = true
			prior_angle = (at - _hub()).angle()
		elif phase == 2 and double_click and at.distance_to(_hub()) < 65:
			phase = 3
			grabbed = true
		elif phase == 0 and at.distance_to(tool_point) < 82:
			grabbed = true
	elif at.distance_to(tool_point) < 82 or (kind == "sticker" and phase == 3 and at.distance_to(_patch()) < 60):
		grabbed = true
		last_scrub = at
		if phase == 3 and kind == "sticker" and at.distance_to(_patch()) < 60:
			_done()
	queue_redraw()
	if ui != null:
		ui.queue_redraw()


func _move(at: Vector2) -> void:
	if not grabbed or finishing:
		return
	var hub := _hub()
	var patch := _patch()
	if kind == "rewind":
		if phase == 0:
			tool_point = at
			if at.distance_to(hub) < 21:
				phase = 1
				tool_point = hub
				grabbed = false
		elif phase == 1 and winding:
			var radius := at.distance_to(hub)
			if radius < 11 or radius > 125:
				winding = false
				grabbed = false
				return
			var angle := (at - hub).angle()
			var step := wrapf(angle - prior_angle, -PI, PI)
			prior_angle = angle
			if absf(step) < 0.85:
				wound += step
			progress = clampf(absf(wound) / (TAU * 2.0), 0.0, 1.0)
			var step_count := floori(progress * 18.0)
			if step_count > ratchet_step:
				ratchet_step = step_count
				ratcheted.emit()
			if progress >= 1.0:
				phase = 2
				winding = false
				grabbed = false
		elif phase == 3:
			tool_point = at
			if at.distance_to(hub) >= 85:
				_done()
	else:
		tool_point = at
		if kind == "sticker" and phase == 0:
			if at.distance_to(patch) < 26:
				progress = 0.55
			elif progress >= 0.55 and at.distance_to(patch) > 72:
				_advance()
		elif kind == "sticker" and phase == 2:
			if at.distance_to(patch) < 25:
				_advance()
		elif at.distance_to(patch) < 48:
			var movement := at.distance_to(last_scrub)
			if movement < 36:
				progress += movement / 225.0
			if progress >= 1.0:
				if kind == "paint":
					_done()
				else:
					_advance()
		last_scrub = at
	queue_redraw()
	if ui != null:
		ui.queue_redraw()


func _advance() -> void:
	phase += 1
	progress = 0.0
	grabbed = false
	tool_point = _tool_home()
	queue_redraw()
	if ui != null:
		ui.queue_redraw()


func _close() -> void:
	if finishing:
		return
	hide()
	dismissed.emit()


func _done() -> void:
	finishing = true
	grabbed = false
	progress = 1.0
	queue_redraw()
	if ui != null:
		ui.queue_redraw()
	await get_tree().create_timer(0.32).timeout
	hide()
	finished.emit(tape_id)


# --- screen-space UI ---------------------------------------------------------

func _paint(canvas: CanvasItem) -> void:
	if not visible or not mesh_art:
		return
	var font := ThemeDB.fallback_font
	var pad := 30.0
	_band(canvas, 0.0, 104.0, 0.62, true)
	_band(canvas, size.y - 132.0, 132.0, 0.68, false)

	canvas.draw_string(font, Vector2(pad, 42), "REPAIR BENCH", 0, -1, 12,
		Color(0.86, 0.71, 0.51, 0.95))
	var tint: Color = World.color_of(combo)
	canvas.draw_rect(Rect2(pad, 56, 14, 14), tint)
	canvas.draw_rect(Rect2(pad, 56, 14, 14), Color(0, 0, 0, 0.35), false, 1)
	canvas.draw_string(font, Vector2(pad + 24, 70), World.name_of(combo), 0, -1, 24, CREAM)

	var prompt := ""
	var tool := ""
	match kind:
		"rewind":
			prompt = ["Drag the pencil tip into the right spool.", "Hold and circle around the spool to rewind.",
				"Double-click the pencil, then pull it out.", "Pull the pencil away from the spool."][phase]
			tool = "Pencil"
		"sticker":
			prompt = ["Catch the torn sticker with tweezers and peel it away.", "Drag the cloth over the patch to wipe off residue.",
				"Place the fresh sticker inside the marked patch.", "Click the sticker to press it down."][phase]
			tool = ["Tweezers", "Cloth", "Fresh sticker", "Sticker"][phase]
		"paint":
			prompt = "Drag the matching marker over the scuffed patch."
			tool = "Marker"

	var baseline := size.y - 66.0
	canvas.draw_string(font, Vector2(pad, baseline),
		"Tape restored." if finishing else prompt, 0, -1, 19, CREAM)
	if not finishing:
		canvas.draw_string(font, Vector2(pad, baseline + 24), tool, 0, -1, 14,
			Color(0.86, 0.71, 0.51, 0.95))
	canvas.draw_rect(Rect2(pad, size.y - 34.0, 380, 8), Color(0, 0, 0, 0.45))
	canvas.draw_rect(Rect2(pad, size.y - 34.0, 380 * clampf(progress, 0, 1), 8), GOLD)

	var hint := "Esc  back to table"
	var width := font.get_string_size(hint, HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x
	canvas.draw_string(font, Vector2(size.x - pad - width, size.y - 28), hint, 0, -1, 14,
		Color(0.9, 0.83, 0.7, 0.85))


## A soft band of shade so text stays legible without a hard panel edge.
func _band(canvas: CanvasItem, top: float, height: float, strength: float, downwards: bool) -> void:
	var steps := 14
	for i in steps:
		var t := float(i) / float(steps)
		var alpha := strength * (1.0 - t) * (1.0 - t)
		var y := top + (height * t if downwards else height * (1.0 - t) - height / steps)
		canvas.draw_rect(Rect2(0, y, size.x, height / steps + 1), Color(0.04, 0.025, 0.02, alpha))


# --- geometry helpers --------------------------------------------------------

func _part(parent: Node3D, mesh: Mesh, color: Color, roughness: float, at: Vector3,
		rot := Vector3.ZERO) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.material_override = _flat(color, roughness)
	node.position = at
	node.rotation = rot
	parent.add_child(node)
	return node


func _flat(color: Color, roughness: float, metallic := 0.0) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = roughness
	material.metallic = metallic
	return material


func _cyl(top: float, bottom: float, height: float, sides: int) -> CylinderMesh:
	var mesh := CylinderMesh.new()
	mesh.top_radius = top
	mesh.bottom_radius = bottom
	mesh.height = height
	mesh.radial_segments = sides
	mesh.rings = 1
	return mesh


func _cone(radius: float, height: float) -> CylinderMesh:
	return _cyl(0.0, radius, height, 12)


func _box(x: float, y: float, z: float) -> BoxMesh:
	var mesh := BoxMesh.new()
	mesh.size = Vector3(x, y, z)
	return mesh


func _grid_texture() -> ImageTexture:
	var image := Image.create_empty(64, 64, false, Image.FORMAT_RGBA8)
	var line := Color("#647a5d")
	var ground := MAT_COLOR
	for y in 64:
		for x in 64:
			image.set_pixel(x, y, line if x < 2 or y < 2 else ground)
	return ImageTexture.create_from_image(image)


# --- legacy flat dialog, kept for the "Workbench art" off fallback -----------

func _draw() -> void:
	if not visible or mesh_art:
		return
	var center := size / 2.0
	draw_rect(Rect2(Vector2.ZERO, size), Color(0.12, 0.075, 0.055, 0.84))
	var panel := StyleBoxFlat.new()
	panel.bg_color = Color("#574334")
	panel.border_color = GOLD
	panel.set_border_width_all(2)
	panel.set_corner_radius_all(14)
	draw_style_box(panel, Rect2(center - Vector2(334, 237), Vector2(668, 474)))
	_text(center + Vector2(-307, -184), "Repair bench", 31)
	_text(center + Vector2(-306, -151), World.name_of(combo), 21, World.color_of(combo).lightened(0.35))
	var prompt := ""
	var tool := ""
	match kind:
		"rewind":
			prompt = ["Drag the pencil tip into the right spool.", "Hold and circle around the spool to rewind.",
				"Double-click the pencil, then pull it out.", "Pull the pencil away from the spool."][phase]
			tool = "Pencil"
		"sticker":
			prompt = ["Catch the torn sticker with tweezers and peel it away.", "Drag the cloth over the patch to wipe off residue.",
				"Place the fresh sticker inside the marked patch.", "Click the sticker to press it down."][phase]
			tool = ["Tweezers", "Cloth", "Fresh sticker", "Sticker"][phase]
		"paint":
			prompt = "Drag the matching marker over the scuffed patch."
			tool = "Marker"
	_text(center + Vector2(-306, -122), "Tape restored." if finishing else prompt, 18)
	var tape_rect := Rect2(center + Vector2(-202, -85), Vector2(404, 193))
	var tint := World.color_of(combo)
	draw_style_box(_tape_style(tint), tape_rect)
	draw_rect(Rect2(center + Vector2(-165, -72), Vector2(330, 55)), Color("#e8d9ae"))
	_text(center + Vector2(-139, -32), World.SYMBOLS[combo % 4], 31, tint.darkened(0.38))
	draw_rect(Rect2(center + Vector2(-129, -47), Vector2(260, 76)), Color("#3b3028"), false, 1)
	for dx in [-88, 88]:
		var reel := center + Vector2(dx, -9)
		draw_circle(reel, 31, Color("#392a25"))
		draw_circle(reel, 21, Color("#c0ae85"))
		draw_circle(reel, 10, DARK)
		for i in 5:
			draw_line(reel + Vector2.from_angle(i * TAU / 5.0) * 11,
				reel + Vector2.from_angle(i * TAU / 5.0) * 19, DARK, 2, true)
	if not finishing:
		if kind == "rewind":
			var hub := _hub()
			draw_arc(hub, 32, 0, TAU, 32, GOLD, 3, true)
			if phase < 2:
				var ribbon_line := PackedVector2Array()
				for i in 31:
					var t := float(i) / 30.0
					ribbon_line.append(hub + Vector2(-90 * t + sin(t * 20) * 8, sin(t * PI) * 76 * (1.0 - progress)))
				draw_polyline(ribbon_line, Color("#281c19"), 5, true)
		else:
			var fill := Color("#9b7263") if phase == 0 else Color("#ac8b6c")
			if phase == 3:
				fill = Color("#e4d4a5")
			draw_rect(Rect2(_patch() - Vector2(39, 20), Vector2(78, 40)), fill)
			draw_rect(Rect2(_patch() - Vector2(39, 20), Vector2(78, 40)), GOLD, false, 2)
			if kind == "sticker" and phase == 3:
				_text(_patch() + Vector2(-9, 8), World.SYMBOLS[combo % 4], 22, DARK)
		_draw_tool(tool)
	draw_rect(Rect2(center + Vector2(-304, 202), Vector2(608, 8)), DARK)
	draw_rect(Rect2(center + Vector2(-304, 202), Vector2(608 * clampf(progress, 0, 1), 8)), GOLD)


func _draw_tool(tool: String) -> void:
	var angle := 0.2
	if kind == "rewind" and phase in [1, 2]:
		angle = prior_angle
	draw_set_transform(tool_point, angle)
	if tool in ["Pencil", "Marker", "Tweezers"]:
		var art_key: String = {"Pencil": "tool-pencil", "Marker": "tool-marker", "Tweezers": "tool-tweezers"}[tool]
		draw_set_transform(tool_point, angle - PI / 2)
		draw_texture_rect_region(ATLAS, Rect2(-12, -95, 24, 98), FRAMES[art_key])
	elif tool != "Sticker":
		draw_rect(Rect2(-49, -12, 66, 30), Color("#e5d3a4"))
	draw_set_transform(Vector2.ZERO)
	if not grabbed and (kind != "rewind" or phase == 0) and phase < 3:
		_text(_tool_home() + Vector2(29, 10), tool, 18)


func _tape_style(tint: Color) -> StyleBoxFlat:
	var shape := StyleBoxFlat.new()
	shape.bg_color = tint
	shape.border_color = tint.lightened(0.32)
	shape.set_border_width_all(3)
	shape.set_corner_radius_all(15)
	return shape


func _text(at: Vector2, value: String, font_size: int, color: Color = CREAM) -> void:
	draw_string(ThemeDB.fallback_font, at, value, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size, color)
