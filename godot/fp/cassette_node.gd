@tool
## One cassette as a real, selectable node. The mesh is generated from `shell`
## so every instance is the same small scene but keeps its own colour, and the
## node can be dragged, rotated and scaled in the editor like any other.
extends Node3D

const CassetteScript = preload("res://fp/cassette.gd")

@export var shell: Color = Color("#c8463c"):
	set(value):
		shell = value
		_rebuild()

func _ready() -> void:
	_rebuild()

func _rebuild() -> void:
	for c in get_children():
		c.free()
	var n: Node3D = CassetteScript.single(shell)
	for c in n.get_children():
		n.remove_child(c)
		add_child(c)
	n.free()
