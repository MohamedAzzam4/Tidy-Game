extends SceneTree

func _initialize() -> void:
	call_deferred("_run")

func _cam(root3: Node3D) -> void:
	var cam := Camera3D.new()
	cam.fov = 40
	root3.add_child(cam)
	cam.global_position = Vector3(0.0, 0.62, 0.62)
	cam.look_at(Vector3(0, 0.34, 0), Vector3.UP)

func _run() -> void:
	var root3 := Node3D.new()
	root.add_child(root3)
	_cam(root3)
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color("#2a1a12")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("#9c7a5c")
	e.ambient_light_energy = 0.3
	e.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.environment = e
	root3.add_child(env)
	var key := DirectionalLight3D.new()
	key.light_color = Color("#ffdcb0")
	key.light_energy = 0.8
	key.rotation_degrees = Vector3(-40, 30, 0)
	root3.add_child(key)

	# A: shader outline as a separate sibling mesh
	var a := Cassette.single(Color("#c8463c"))
	a.position = Vector3(-0.16, 0.34, 0)
	a.rotation_degrees = Vector3(0, 15, 0)
	root3.add_child(a)
	var ao := MeshInstance3D.new()
	ao.mesh = Cassette.mesh()
	ao.material_override = Style.outline(2.5)
	ao.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	ao.transform = a.transform
	root3.add_child(ao)

	# B: StandardMaterial3D grow outline as a separate sibling mesh
	var b := Cassette.single(Color("#3f8f92"))
	b.position = Vector3(0.16, 0.34, 0)
	b.rotation_degrees = Vector3(0, 15, 0)
	root3.add_child(b)
	var bo := MeshInstance3D.new()
	bo.mesh = Cassette.mesh()
	var om := StandardMaterial3D.new()
	om.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	om.albedo_color = Color("#2b1a12")
	om.cull_mode = BaseMaterial3D.CULL_FRONT
	om.grow = true
	om.grow_amount = 0.0035
	bo.material_override = om
	bo.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	bo.transform = b.transform
	root3.add_child(bo)

	await process_frame
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/probe3.png")
	print("PROBE3 shot")
	quit()
