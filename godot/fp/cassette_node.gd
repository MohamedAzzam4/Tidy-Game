@tool
## One cassette as a real, selectable node. `spine_only` gives the cheap glb
## cassette used for shelf rows (shared mesh, shared palette material); the full
## build is the detailed one used on the desk.
##
## Sprint 1: every cassette carries its gameplay data as editable exports
## (color_id / symbol_id / defect_type / tape_state) and a lightweight
## StaticBody3D + BoxShape3D on collision layer 2 so camera raycasts can pick
## individual tapes. -1 ids mean "unassigned": the TapeManager fills them from
## its seed at runtime, and any value set by hand in the inspector wins.
extends Node3D

const CassetteScript = preload("res://fp/cassette.gd")
const StyleScript = preload("res://fp/style.gd")

## Gameplay colour index (0..11, Style.SHELL order). -1 = assign from shell.
@export var color_id := -1
## Printed symbol index (0..3, GameData.SYMBOLS order). -1 = assign from seed.
@export var symbol_id := -1
## none for now; wired for the Sprint 2 repair bench.
@export var defect_type := "none"
## GameData.State: 0 DESK, 1 HELD, 2 SHELF, 3 REPAIR.
@export var tape_state := 0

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
	else:
		var n: Node3D = CassetteScript.single(shell)
		for c in n.get_children():
			n.remove_child(c)
			add_child(c)
		n.free()
	_add_collision()

## Lightweight picking body: one static box the size of the shell, on its own
## layer so interaction raycasts see tapes and nothing else.
func _add_collision() -> void:
	var body := StaticBody3D.new()
	body.name = "PickBody"
	body.collision_layer = 2
	body.collision_mask = 0
	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(CassetteScript.W, maxf(CassetteScript.H, 0.02), CassetteScript.D)
	shape.shape = box
	body.add_child(shape)
	add_child(body)

## Draw the printed symbol on the face label (a small scissored decal quad).
## Called by the TapeManager for active gameplay tapes; shelf scenery tapes
## stay bare so the scene keeps its approved draw cost.
func set_symbol(sym: String) -> void:
	var old := get_node_or_null("SymbolDecal")
	if old != null:
		remove_child(old)
		old.free()
	if sym == "":
		return
	var mi := MeshInstance3D.new()
	mi.name = "SymbolDecal"
	mi.mesh = MeshLib.plane(Vector2(CassetteScript.W * 0.34, CassetteScript.D * 0.34))
	mi.material_override = StyleScript.toon(Color.WHITE, "symbol_%s.png" % sym, 1.0,
		{"alpha_scissor": true, "outline": 0.0})
	mi.position = Vector3(0, CassetteScript.H * 0.5 + 0.0022, -CassetteScript.D * 0.05)
	mi.rotation_degrees = Vector3(-90, 0, 0)
	add_child(mi)

func pick_body() -> StaticBody3D:
	return get_node_or_null("PickBody")

func set_pickable(on: bool) -> void:
	var b := pick_body()
	if b != null:
		b.collision_layer = 2 if on else 0
