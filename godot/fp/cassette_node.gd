@tool
## One cassette as a real, selectable node. `spine_only` gives the cheap glb
## cassette used for piles and shelf rows; the full build is the detailed one.
##
## The spine build uses PER-SURFACE materials: the shell keeps its colour and
## side seam, and the printed-face surface keeps its cassette_face artwork
## (cream label + spool windows), so every tape reads as a real cassette.
## The printed symbol is one of four face variants with crisp #2C1B15 ink on
## the cream label, so it pops on every shell colour.
##
## Every cassette carries its gameplay data as editable exports and a
## lightweight StaticBody3D + BoxShape3D on collision layer 2 for picking.
## -1 ids mean "unassigned": the TapeManager fills them from its seed, and any
## value set by hand in the inspector wins.
extends Node3D

const CassetteScript = preload("res://fp/cassette.gd")
const StyleScript = preload("res://fp/style.gd")
const GameData = preload("res://fp/game_data.gd")

## Gameplay colour index (0..7, GameData.GAME_COLORS order). -1 = assign.
@export var color_id := -1
## Printed symbol index (0..3, GameData.SYMBOLS order). -1 = assign.
@export var symbol_id := -1
## none / LOOSE_RIBBON / TORN_STICKER / SCUFFED_SHELL (Sprint 2 repair bench).
@export var defect_type := "none"
## GameData.State: 0 DESK, 1 HELD, 2 SHELF, 3 REPAIR.
@export var tape_state := 0

@export var shell: Color = Color("#b25449"):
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
		mi.name = "Shell"
		mi.mesh = CassetteScript.mesh()
		var stickers: Array[int] = CassetteScript.sticker_surfaces()
		var shell_mat: Material = StyleScript.toon(shell, "cassette_side.png", 1.0, {"outline": 0.0})
		var face_mat: Material = _face_material()
		for si in mi.mesh.get_surface_count():
			mi.set_surface_override_material(si, face_mat if si in stickers else shell_mat)
		add_child(mi)
	else:
		var n: Node3D = CassetteScript.single(shell)
		for c in n.get_children():
			n.remove_child(c)
			add_child(c)
		n.free()
	_add_collision()

## The printed face: plain artwork until a symbol is assigned, then the
## matching ink-on-label variant.
func _face_material() -> Material:
	var tex := "cassette_face.png"
	if symbol_id >= 0 and symbol_id < GameData.SYMBOLS.size():
		tex = "cassette_face_%s.png" % GameData.SYMBOLS[symbol_id]
	return StyleScript.toon(Color.WHITE, tex, 1.0, {"outline": 0.0})

## Assign the printed symbol. Spine tapes swap their face texture; the full
## build gets a small decal quad over its label strip.
func set_symbol(idx: int) -> void:
	symbol_id = idx
	if spine_only:
		var mi := get_node_or_null("Shell")
		if mi != null:
			for si in CassetteScript.sticker_surfaces():
				mi.set_surface_override_material(si, _face_material())
		return
	var old := get_node_or_null("SymbolDecal")
	if old != null:
		remove_child(old)
		old.free()
	if idx < 0:
		return
	var mi2 := MeshInstance3D.new()
	mi2.name = "SymbolDecal"
	mi2.mesh = MeshLib.plane(Vector2(CassetteScript.W * 0.34, CassetteScript.D * 0.34))
	mi2.material_override = StyleScript.toon(Color.WHITE,
		"symbol_%s.png" % GameData.SYMBOLS[idx], 1.0, {"alpha_scissor": true, "outline": 0.0})
	mi2.position = Vector3(0, CassetteScript.H * 0.5 + 0.0022, -CassetteScript.D * 0.05)
	mi2.rotation_degrees = Vector3(-90, 0, 0)
	add_child(mi2)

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

func pick_body() -> StaticBody3D:
	return get_node_or_null("PickBody")

func set_pickable(on: bool) -> void:
	var b := pick_body()
	if b != null:
		b.collision_layer = 2 if on else 0

# ------------------------------------------------------------------- defects
## Attach simple, honest defect visuals (runtime only, on defective tapes).
func show_defect(kind: String) -> void:
	clear_defect()
	var holder := Node3D.new()
	holder.name = "DefectVisual"
	var W: float = CassetteScript.W
	var H: float = CassetteScript.H
	var D: float = CassetteScript.D
	match kind:
		"LOOSE_RIBBON":
			# a spilled loop of brown magnetic tape beside the shell
			var ring_mat := StandardMaterial3D.new()
			ring_mat.albedo_color = Color("#6b4428")
			ring_mat.roughness = 0.9
			# a curly spill: a tail off the shell edge that spirals into a loop
			var pts: Array[Vector3] = []
			var cx := W * 0.30
			var cz := D * 0.30
			for i in 5:
				pts.append(Vector3(cx - 0.06 + 0.012 * i, H * 0.5 + 0.002, cz + 0.012 - 0.003 * i))
			for i in 29:
				var a := 0.5 + TAU * 2.1 * float(i) / 28.0
				var r := 0.022 - 0.014 * float(i) / 28.0
				pts.append(Vector3(cx + cos(a) * r, H * 0.5 + 0.002 + 0.0004 * i, cz + sin(a) * r))
			for i in pts.size() - 1:
				var d := pts[i + 1] - pts[i]
				var seg := MeshInstance3D.new()
				seg.mesh = MeshLib.box(Vector3(d.length() * 1.15, 0.0014, 0.0045))
				seg.material_override = ring_mat
				seg.position = (pts[i] + pts[i + 1]) * 0.5
				seg.rotation.y = -atan2(d.z, d.x)
				holder.add_child(seg)
		"TORN_STICKER":
			# the label corner peels up, slightly crooked and grubby
			var peel := MeshInstance3D.new()
			peel.mesh = MeshLib.plane(Vector2(W * 0.30, D * 0.20))
			peel.material_override = StyleScript.toon(Color("#d9cdb2"), "", 1.0, {"outline": 0.0})
			peel.position = Vector3(-W * 0.26, H * 0.5 + 0.006, -D * 0.18)
			peel.rotation_degrees = Vector3(-72, 0, 14)
			holder.add_child(peel)
		"SCUFFED_SHELL":
			# two thin scratches across the face
			var scr_mat: Material = StyleScript.toon(Color("#7a5a44"), "", 1.0, {"outline": 0.0})
			for i in 2:
				var scr := MeshInstance3D.new()
				scr.mesh = MeshLib.box(Vector3(W * 0.5, 0.0008, 0.0022))
				scr.material_override = scr_mat
				scr.position = Vector3(0.01 * float(i), H * 0.5 + 0.0016 + 0.0006 * float(i), D * (0.05 + 0.14 * float(i)))
				scr.rotation.y = 0.35 - 0.5 * float(i)
				holder.add_child(scr)
	if holder.get_child_count() > 0:
		add_child(holder)
	else:
		holder.free()

func clear_defect() -> void:
	var old := get_node_or_null("DefectVisual")
	if old != null:
		remove_child(old)
		old.free()
