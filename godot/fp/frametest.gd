extends SceneTree
func _initialize() -> void: call_deferred("_run")
func _scan(n: Node, out: Array) -> void:
	if n.has_meta("glb"): out.append(n)
	for c in n.get_children(): _scan(c, out)
func _run() -> void:
	root.size = Vector2i(1280, 720)
	var scene = load("res://fp/room.tscn").instantiate()
	root.add_child(scene)
	for i in 5: await process_frame
	scene.player.freeze(true)
	var cam: Camera3D = scene.cam
	var sh = scene.shots()[0]
	cam.global_position = sh["pos"]
	cam.look_at(sh["look"], Vector3.UP)
	cam.fov = sh.get("fov", 72.0)
	await process_frame
	var found: Array = []
	_scan(scene, found)
	var vp: Vector2 = Vector2(1280, 720)
	for w in found:
		var p: Vector3 = w.global_position
		var behind: bool = cam.is_position_behind(p)
		var sp: Vector2 = cam.unproject_position(p)
		var inframe: bool = (not behind) and sp.x >= 0 and sp.y >= 0 and sp.x <= vp.x and sp.y <= vp.y
		print("PROP ", w.get_meta("glb").get_file(), " pos=", p.snapped(Vector3(0.01,0.01,0.01)), " behind=", behind, " screen=", sp.round(), " inframe=", inframe)
	quit()
