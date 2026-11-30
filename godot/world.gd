extends RefCounted

const SIZE := Vector2(2800, 1800)
const CABINET := Vector2(240, 184)
const BENCH := Rect2(140, 1560, 360, 200)
const LAMP := Rect2(2245, 430, 150, 180)
const RETURN := Vector2(600, 1662)
const COLORS := [Color("#d94f4f"), Color("#e58a3c"), Color("#e3c04b"), Color("#7bb661"),
	Color("#4fa3a5"), Color("#5a8fd6"), Color("#9a6fc0"), Color("#e38fb8")]
const NAMES := ["Cherry", "Tangerine", "Honey", "Meadow", "Teal", "Sky", "Plum", "Bubblegum"]
const SYMBOLS := ["★", "♥", "☾", "ϟ"]
const DEFECTS := ["rewind", "sticker", "paint"]

var seed_value: int
var tapes: Array[Dictionary] = []
var rows: Array = []
var tray: Array[int] = [-1, -1, -1, -1, -1]
var awarded_rows: Array[int] = []
var awarded_cabinets: Array[int] = []
var settings := {"sound": true, "motion": true, "hover": true, "new_art": true}
var unlocked_count := 0

static func cabinet_pos(unit: int) -> Vector2:
	if unit < 8:
		return Vector2(860 + posmod(unit, 4) * 280, 140 + floori(unit / 4.0) * 220)
	return Vector2(140 if unit < 12 else 2400, 620 + posmod(unit, 4) * 220)

static func row_rect(row: int) -> Rect2:
	return Rect2(cabinet_pos(floori(row / 4.0)) + Vector2(6, 26 + row % 4 * 36), Vector2(228, 38))

static func seat(row: int, slot: int) -> Vector2:
	return cabinet_pos(floori(row / 4.0)) + Vector2(50 + slot * 24, 45 + row % 4 * 36)

static func color_of(combo: int) -> Color:
	return COLORS[floori(combo / 4.0)]

static func name_of(combo: int) -> String:
	return "%s %s" % [NAMES[floori(combo / 4.0)], SYMBOLS[combo % 4]]

func generate(seed_number: int) -> void:
	seed_value = seed_number
	for row in 64:
		rows.append([-1, -1, -1, -1, -1, -1, -1, -1])
	var layout := preload("res://layout.gd").new()
	for unit in 16:
		layout.obstacles.append(Rect2(cabinet_pos(unit), CABINET).grow(40))
	layout.obstacles.append(BENCH.grow(40))
	layout.obstacles.append(LAMP.grow(30))
	tapes = layout.generate(seed_number)

func blocks(tape: Dictionary) -> bool:
	return tape.defect == "rewind" or tape.defect == "sticker"

func take_out(id: int) -> void:
	var tape := tapes[id]
	if tape.row >= 0:
		rows[tape.row][tape.slot] = -1
		tape.row = -1
		tape.slot = -1
	var tray_slot := tray.find(id)
	if tray_slot >= 0:
		tray[tray_slot] = -1

func nearest_slot(row: int, preferred_slot: int, also_free: int = -2) -> int:
	var best := -1
	for slot in 8:
		if rows[row][slot] in [-1, also_free] and (best == -1 or absi(slot - preferred_slot) < absi(best - preferred_slot)):
			best = slot
	return best

func file(id: int, row: int, preferred_slot: int) -> int:
	if blocks(tapes[id]):
		return -1
	var best := nearest_slot(row, preferred_slot, id)
	if best == -1:
		return -1
	take_out(id)
	rows[row][best] = id
	tapes[id].row = row
	tapes[id].slot = best
	unlocked_count = maxi(unlocked_count, filed_count())
	return best

func carry(id: int) -> bool:
	var slot := tray.find(-1)
	if slot < 0 or tray.has(id):
		return false
	take_out(id)
	tray[slot] = id
	return true

func filed_count() -> int:
	var count := 0
	for row in rows:
		count += 8 - row.count(-1)
	return count

func verified(row: int) -> bool:
	for id: int in rows[row]:
		if id < 0 or tapes[id].combo != row % 32:
			return false
	return true

func cabinet_verified(unit: int) -> bool:
	for row in range(unit * 4, unit * 4 + 4):
		if not verified(row):
			return false
	return true

func complete() -> bool:
	for tape in tapes:
		if tape.row < 0 or tape.row % 32 != tape.combo:
			return false
	return true

func save_data() -> Dictionary:
	var records: Array = []
	for tape in tapes:
		records.append([tape.pos.x, tape.pos.y, tape.rotation, tape.defect, tape.row, tape.slot])
	return {"version": 1, "seed": seed_value, "tapes": records, "tray": tray,
		"rows": awarded_rows, "cabinets": awarded_cabinets, "progress": unlocked_count, "settings": settings}

func restore(data: Dictionary) -> bool:
	if data.get("version") != 1 or not data.get("seed") is float or not data.get("tapes") is Array:
		return false
	generate(int(data.seed))
	if tapes.size() != data.tapes.size() or not data.get("tray") is Array or data.tray.size() != 5:
		return false
	for id in tapes.size():
		var record: Variant = data.tapes[id]
		if not record is Array or record.size() != 6:
			return false
		for field in [0, 1, 2, 4, 5]:
			if not record[field] is float or not is_finite(record[field]):
				return false
		if record[3] not in ["", "rewind", "sticker", "paint"]:
			return false
		var row := int(record[4])
		var slot := int(record[5])
		if row < -1 or row >= 64 or slot < -1 or slot >= 8 or ((row == -1) != (slot == -1)):
			return false
		var tape := tapes[id]
		tape.pos = Vector2(record[0], record[1]).clamp(Vector2.ZERO, SIZE)
		tape.rotation = record[2]
		tape.defect = record[3]
		tape.row = row
		tape.slot = slot
		if row >= 0:
			if rows[row][slot] >= 0 or blocks(tape):
				return false
			rows[row][slot] = id
	for i in 5:
		if not data.tray[i] is float:
			return false
		var id := int(data.tray[i])
		if id < -1 or id >= tapes.size() or (id >= 0 and (tray.has(id) or tapes[id].row >= 0)):
			return false
		tray[i] = id
	if data.get("rows") is Array:
		for row: Variant in data.rows:
			if row is float and row >= 0 and row < 64:
				awarded_rows.append(int(row))
	if data.get("cabinets") is Array:
		for unit: Variant in data.cabinets:
			if unit is float and unit >= 0 and unit < 16:
				awarded_cabinets.append(int(unit))
	if data.get("settings") is Dictionary:
		for key in settings:
			if data.settings.get(key) is bool:
				settings[key] = data.settings[key]
	unlocked_count = maxi(filed_count(), clampi(int(data.progress), 0, tapes.size()) if data.get("progress") is float else 0)
	return true
