extends SceneTree

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	var root3 := Node3D.new()
	root.add_child(root3)
	var cam := Camera3D.new()
	cam.fov = 45
	root3.add_child(cam)
	cam.global_position = Vector3(0, 0.5, 1.2)
	cam.look_at(Vector3(0, 0.35, 0), Vector3.UP)
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color("#20140e")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("#ffffff")
	e.ambient_light_energy = 0.5
	e.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.environment = e
	root3.add_child(env)

	var box := MeshLib.box(Vector3(0.3, 0.12, 0.3), 1.0)
	# 1: plain box, no outline
	var a := MeshInstance3D.new()
	a.mesh = box
	a.material_override = Style.toon(Color("#c8463c"), "", 1.0, {"outline": 0.0})
	a.position = Vector3(-0.42, 0.35, 0)
	root3.add_child(a)
	# 2: plain box + separate outline node (should show a fat dark rim)
	var b := MeshInstance3D.new()
	b.mesh = box
	b.material_override = Style.toon(Color("#c8463c"), "", 1.0, {"outline": 0.0})
	b.position = Vector3(0, 0.35, 0)
	root3.add_child(b)
	b.add_child(Style.outline_node(box, 0, 3.0))
	# 3: box drawn ONLY with the outline material (silhouette test)
	var c := MeshInstance3D.new()
	c.mesh = box
	c.material_override = Style.outline(3.0)
	c.position = Vector3(0.42, 0.35, 0)
	root3.add_child(c)
	# 4: cube behind the middle box to see occlusion behaviour
	var d := MeshInstance3D.new()
	d.mesh = box
	d.material_override = Style.toon(Color("#4a72bd"), "", 1.0, {"outline": 0.0})
	d.position = Vector3(0, 0.35, -0.45)
	root3.add_child(d)

	await process_frame
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/probe6.png")
	print("PROBE6 shot")
	quit()
