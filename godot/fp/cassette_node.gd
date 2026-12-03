@tool
## One cassette as a real, selectable node. `spine_only` gives the cheap glb
## cassette used for shelf rows (shared mesh, shared palette material); the full
## build is the detailed one used on the desk.
extends Node3D

const CassetteScript = preload("res://fp/cassette.gd")
const StyleScript = preload("res://fp/style.gd")

@export var shell: Color = Color("#c8463c"):
	set(value):
		shell = value
		_rebuild()

@export var spine_only := false:
	set(value):
		spine_only = value
		_rebuild()

func _ready() -> void:
	_rebuild()

func _rebuild() -> void:
	for c in get_children():
		c.free()
	if spine_only:
		var mi := MeshInstance3D.new()
		mi.mesh = CassetteScript.mesh()
		mi.material_override = StyleScript.toon(shell, "cassette_side.png", 1.0, {"outline": 0.0})
		add_child(mi)
		return
	var n: Node3D = CassetteScript.single(shell)
	for c in n.get_children():
		n.remove_child(c)
		add_child(c)
	n.free()
