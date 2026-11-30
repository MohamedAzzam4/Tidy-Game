extends SceneTree

const Cassette := preload("res://art/cassette_mesh.gd")
const CASS := preload("res://art/cassette.tscn")
const CELL := Vector2i(208, 144)
const DETAIL := Vector2i(520, 360)
const POSES := 6
const OUTPUT := "res://assets/cassette-poses.png"
const DETAIL_OUTPUT := "res://assets/cassette-repair.png"

func _initialize() -> void:
	call_deferred("_bake")

func _bake() -> void:
	if DisplayServer.get_name() == "headless":
		push_error("Use a graphical Godot session to bake the cassette atlas.")
		quit(1)
		return
	var view := SubViewport.new()
	view.size = CELL
	view.transparent_bg = true
	view.own_world_3d = true
	view.msaa_3d = Viewport.MSAA_4X
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(view)

	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 2.02
	var environment := Environment.new()
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color(0, 0, 0, 0)
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("#fff3e0")
	environment.ambient_light_energy = 0.67
	camera.environment = environment
	view.add_child(camera)
	camera.make_current()

	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-55, -37, 0)
	light.light_energy = 0.78
	light.light_color = Color("#fff7e9")
	view.add_child(light)
	var model := CASS.instantiate() as Cassette
	view.add_child(model)

	var atlas := Image.create_empty(CELL.x * 8, CELL.y * 4 * POSES, false, Image.FORMAT_RGBA8)
	var shadow := _contact_shadow()
	for pose in POSES:
		_aim(camera, pose)
		for combo in 32:
			model.shell_color = combo >> 2
			model.symbol = combo % 4
			await RenderingServer.frame_post_draw
			var part := view.get_texture().get_image()
			part.convert(Image.FORMAT_RGBA8)
			if pose == 0:
				var grounded := shadow.duplicate()
				grounded.blend_rect(part, Rect2i(Vector2i.ZERO, CELL), Vector2i.ZERO)
				part = grounded
			elif pose == POSES - 1:
				part = _spine_crop(part)
			var target := Vector2i(combo % 8, pose * 4 + (combo >> 3)) * CELL
			atlas.blit_rect(part, Rect2i(Vector2i.ZERO, CELL), target)
	var detail_atlas := Image.create_empty(DETAIL.x * 8, DETAIL.y * 4, false, Image.FORMAT_RGBA8)
	view.size = DETAIL
	_aim(camera, 0)
	for combo in 32:
		model.shell_color = combo >> 2
		model.symbol = combo % 4
		await RenderingServer.frame_post_draw
		var part := view.get_texture().get_image()
		part.convert(Image.FORMAT_RGBA8)
		detail_atlas.blit_rect(part, Rect2i(Vector2i.ZERO, DETAIL), Vector2i(combo % 8, combo >> 3) * DETAIL)
	var status := atlas.save_png(OUTPUT)
	if status == OK:
		status = detail_atlas.save_png(DETAIL_OUTPUT)
	if status != OK:
		push_error("Cannot save cassette artwork: %s" % error_string(status))
	else:
		print("Baked 32 cassettes in six poses, plus repair close-ups.")
	quit(int(status != OK))

func _contact_shadow() -> Image:
	var shadow := Image.create_empty(CELL.x, CELL.y, false, Image.FORMAT_RGBA8)
	for y in CELL.y:
		for x in CELL.x:
			var edge := (Vector2(x, y) - Vector2(107, 77)).abs() - Vector2(84, 47)
			var distance := maxf(0, edge.max(Vector2.ZERO).length() + minf(0, maxf(edge.x, edge.y)) - 7)
			var opacity := 0.44 * exp(-distance * distance / 70.0) * (1.0 - smoothstep(7.0, 9.0, distance))
			shadow.set_pixel(x, y, Color(0.13, 0.07, 0.05, opacity))
	return shadow

func _aim(camera: Camera3D, pose: int) -> void:
	var t := float(pose) / (POSES - 1)
	var elevation := lerpf(1.03, 0.055, t)
	camera.position = Vector3(0, sin(elevation), cos(elevation)) * 6.0
	camera.look_at(Vector3.ZERO)
	camera.rotate_object_local(Vector3.BACK, PI * t / 2.0)
	# Leave space for the silhouette's diagonal during the turn.
	camera.size = [1.97, 2.36, 2.56, 2.72, 2.80, 2.82][pose]

func _spine_crop(image: Image) -> Image:
	var region := image.get_used_rect()
	if not region.has_area():
		return image
	var occupied := image.get_region(region)
	occupied.resize(175, 136, Image.INTERPOLATE_LANCZOS)
	var cell := Image.create_empty(CELL.x, CELL.y, false, Image.FORMAT_RGBA8)
	cell.blit_rect(occupied, Rect2i(Vector2i.ZERO, occupied.get_size()), Vector2i(16, 4))
	return cell
