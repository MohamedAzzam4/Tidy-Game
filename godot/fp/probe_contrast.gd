extends SceneTree
## Contrast probe: one cassette per palette shell colour, symbols printed,
## laid on the sunlit floor, rendered close. The PIL side measures the real
## pixel contrast between the symbol (ink core / cream outline) and each shell.

const GameData = preload("res://fp/game_data.gd")

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	root.size = Vector2i(1280, 720)
	var scene = load("res://fp/room.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	await process_frame
	var grid := Node3D.new()
	scene.add_child(grid)
	var packed: PackedScene = load("res://fp/cassette.tscn")
	var centers := []
	for i in 12:
		var t: Node3D = packed.instantiate()
		t.spine_only = true
		t.shell = Style.SHELL[i]
		grid.add_child(t)
		var px := -0.45 + float(i % 6) * 0.18
		var pz := -0.16 + float(i / 6) * 0.22
		t.position = Vector3(px, Cassette.H * 0.5 + 0.001, pz)
		t.set_symbol(GameData.SYMBOLS[i % 4])
		centers.append(t.position)
	scene.player.freeze(true)
	var cam: Camera3D = scene.cam
	cam.global_position = Vector3(-0.02, 0.85, 0.72)
	cam.look_at(Vector3(-0.02, 0.0, -0.06), Vector3.UP)
	cam.fov = 38.0
	for j in 4:
		await process_frame
	for i in centers.size():
		print("TAPE ", i, " px=", cam.unproject_position(centers[i]))
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/probe_contrast.png")
	print("SHOT probe_contrast")
	quit()
