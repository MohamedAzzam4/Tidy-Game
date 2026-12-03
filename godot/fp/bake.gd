extends SceneTree
## Bake the generated room into a real scene file the editor can open.

func _own(n: Node, root: Node) -> void:
	for c in n.get_children():
		c.owner = root
		_own(c, root)

func _init() -> void:
	var scn: PackedScene = load("res://fp/room.tscn")
	var room: Node3D = scn.instantiate()
	room.build = true
	get_root().add_child(room)
	await process_frame
	await process_frame
	room.set_script(null)
	_own(room, room)
	var ps := PackedScene.new()
	var err := ps.pack(room)
	print("pack err=", err)
	if err == OK:
		print("save err=", ResourceSaver.save(ps, "res://fp/room_nodes.tscn"))
	quit()
