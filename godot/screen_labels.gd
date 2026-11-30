extends Node2D
## Screen-space labels for the 3D table. Keeping them here means cabinet names and
## counters stay at a fixed pixel size instead of being squashed by the table transform.

var board: Node2D

func _ready() -> void:
	if board == null:
		var candidate := get_node_or_null("../Board")
		if candidate != null and candidate.has_method("draw_screen_labels"):
			board = candidate

func _draw() -> void:
	if board != null and is_instance_valid(board):
		board.draw_screen_labels(self)
