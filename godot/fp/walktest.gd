extends SceneTree
func _initialize() -> void:
	var room = load("res://fp/room.tscn").instantiate()
	root.add_child(room)
	await create_timer(1.5).timeout
	print("PLAYER_Y ", snappedf(room.player.global_position.y, 0.001), " ON_FLOOR ", room.player.is_on_floor(), " POS ", room.player.global_position)
	quit()
