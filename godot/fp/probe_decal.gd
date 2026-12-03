extends SceneTree
## Close-up probe: one registered gameplay tape, checking its symbol decal.

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	root.size = Vector2i(1280, 720)
	var scene = load("res://fp/room.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	await process_frame
	var mgr = scene.get_node("Gameplay").manager
	var tape = mgr.tapes[3]
	print("tape pos=", tape.global_position, " state=", tape.tape_state,
		" color_id=", tape.color_id, " symbol_id=", tape.symbol_id)
	var decal = tape.get_node_or_null("SymbolDecal")
	print("decal=", decal)
	if decal != null:
		var tex = decal.material_override.get_shader_parameter("tex")
		print("decal tex=", tex, " scissor=", decal.material_override.get_shader_parameter("alpha_scissor"))
		print("decal local pos=", decal.position, " rot=", decal.rotation_degrees)
	scene.player.freeze(true)
	var cam: Camera3D = scene.cam
	var tp: Vector3 = tape.global_position
	cam.global_position = tp + Vector3(0.10, 0.30, 0.28)
	cam.look_at(tp, Vector3.UP)
	cam.fov = 40.0
	for i in 4:
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://fp/shots/probe_decal.png")
	print("SHOT probe_decal")
	quit()
