extends SceneTree
## Renders the same box-on-a-plane at three shadow distances so the shadow setup can be
## compared without the whole board in the way.

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	var vp := SubViewport.new()
	vp.size = Vector2i(420, 300)
	vp.own_world_3d = true
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(vp)

	var cam := Camera3D.new()
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = 330
	cam.position = Vector3(0, 700, 320)
	cam.rotation = Vector3(-PI * 0.5 + 0.384, 0, 0)
	vp.add_child(cam)
	cam.make_current()

	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.16, 0.09, 0.06)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.6, 0.65, 0.75)
	env.ambient_light_energy = 0.2
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	var we := WorldEnvironment.new()
	we.environment = env
	vp.add_child(we)

	var plane := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(500, 500)
	plane.mesh = pm
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.55, 0.38, 0.25)
	plane.material_override = mat
	vp.add_child(plane)

	var box := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(100, 9, 72)
	box.mesh = bm
	var bmat := StandardMaterial3D.new()
	bmat.albedo_color = Color(0.85, 0.3, 0.3)
	box.material_override = bmat
	box.position = Vector3(0, 4.5, 0)
	vp.add_child(box)

	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-52, -34, 0)
	light.light_energy = 1.0
	light.light_color = Color(1, 0.94, 0.9)
	light.shadow_enabled = true
	light.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	vp.add_child(light)

	for distance in [1200.0, 3000.0, 4600.0]:
		light.directional_shadow_max_distance = distance
		await process_frame
		await process_frame
		await RenderingServer.frame_post_draw
		vp.get_texture().get_image().save_png("res://.godot/shadow-%d.png" % int(distance))
		print("saved ", distance, "  bias=", light.shadow_bias, " normal_bias=", light.shadow_normal_bias)
	quit(0)
