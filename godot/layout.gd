extends RefCounted

const MIN_POINT := Vector2(70, 90)
const MAX_POINT := Vector2(2730, 1730)
const COVER := Vector2(52.6, 35)
const ZONES := [Rect2(560, 560, 1820, 930), Rect2(396, 620, 156, 860), Rect2(560, 1500, 2120, 230),
	Rect2(200, 190, 600, 350), Rect2(1990, 190, 390, 350)]

class TidyRng:
	const GAMMA := -7046029254386353131
	var state: int

	func _init(seed_value: int) -> void:
		state = seed_value ^ GAMMA

	func next_bits() -> int:
		state += GAMMA
		var z := state
		z = (z ^ unsigned_shift(z, 30)) * -4658895280553007687
		z = (z ^ unsigned_shift(z, 27)) * -7723592293110705685
		return z ^ unsigned_shift(z, 31)

	func unsigned_shift(value: int, bits: int) -> int:
		return (value >> bits) & ((1 << (64 - bits)) - 1)

	func next() -> float:
		return unsigned_shift(next_bits(), 11) / 9007199254740992.0

	func jitter(spread: float) -> float:
		return (next() - next()) * spread

	func shuffle(values: Array) -> void:
		for i in range(values.size() - 1, 0, -1):
			var j := floori(next() * (i + 1))
			var earlier: Variant = values[j]
			values[j] = values[i]
			values[i] = earlier

	func fork(tag: String) -> TidyRng:
		var hash_value := 2166136261
		for i in tag.length():
			hash_value = ((hash_value ^ tag.unicode_at(i)) * 16777619) & 0xffffffff
		return TidyRng.new(next_bits() ^ hash_value)

var obstacles: Array[Rect2]

func generate(seed_value: int) -> Array[Dictionary]:
	var rng := TidyRng.new(seed_value)
	var counts := rng.fork("counts")
	var layout := rng.fork("layout")
	var scatter := rng.fork("scatter")
	var defect_rng := rng.fork("defects")
	var group_counts: Array[int] = []
	var total := 0
	for group in 32:
		var count := roundi(16.0 * (0.7 + counts.next() * 0.3))
		group_counts.append(count)
		total += count
	var order := range(32)
	counts.shuffle(order)
	var next_group := 0
	while total < 405:
		var group: int = order[next_group % 32]
		next_group += 1
		if group_counts[group] < 16:
			group_counts[group] += 1
			total += 1
	var tapes: Array[Dictionary] = []
	for group in 32:
		for copy in group_counts[group]:
			tapes.append({"combo": group, "defect": "", "row": -1, "slot": -1})
	scatter.shuffle(tapes)
	var defect_indices := range(total)
	scatter.shuffle(defect_indices)
	var defects := ["rewind", "sticker", "paint"]
	defect_rng.shuffle(defects)
	for i in roundi(total * 0.11):
		tapes[defect_indices[i]].defect = defects[i % 3]
	var points := _scatter(total, layout, scatter)
	_separate(points)
	for i in tapes.size():
		tapes[i].pos = points[i].snappedf(0.1)
		tapes[i].rotation = floorf(scatter.jitter(0.12) * 100.0 + 0.5) / 100.0
	return tapes

func _scatter(total: int, layout: TidyRng, scatter: TidyRng) -> Array[Vector2]:
	var piles: Array[Vector2] = []
	var total_area := 0.0
	for zone: Rect2 in ZONES:
		var cols := maxi(1, roundi(zone.size.x / 300.0))
		var rows := maxi(1, roundi(zone.size.y / 260.0))
		for col in cols:
			for row in rows:
				piles.append(zone.position + Vector2((col + 0.5) * zone.size.x / cols + layout.jitter(60),
					(row + 0.5) * zone.size.y / rows + layout.jitter(45)))
		total_area += zone.get_area()
	var stray_order := range(total)
	scatter.shuffle(stray_order)
	var strays := {}
	for i in floori(total * 0.28):
		strays[stray_order[i]] = true
	var pile_order := range(piles.size())
	scatter.shuffle(pile_order)
	var points: Array[Vector2] = []
	for i in total:
		var point: Vector2
		if strays.has(i):
			var roll := layout.next() * total_area
			for zone: Rect2 in ZONES:
				roll -= zone.get_area()
				if roll <= 0.0:
					point = zone.position + zone.size * Vector2(layout.next(), layout.next())
					break
		else:
			point = piles[pile_order[i % piles.size()]] + Vector2(scatter.jitter(115), scatter.jitter(85))
		point = point.clamp(MIN_POINT, MAX_POINT)
		for attempt in 3:
			if not _blocked(point):
				break
			for rect in obstacles:
				if rect.grow(0.001).has_point(point):
					point = _push_off(point, rect)
			point = point.clamp(MIN_POINT, MAX_POINT)
		points.append(point)
	return points

func _push_off(point: Vector2, rect: Rect2) -> Vector2:
	var distances := [rect.end.y - point.y, point.y - rect.position.y,
		point.x - rect.position.x, rect.end.x - point.x]
	match distances.find(distances.min()):
		0: return Vector2(point.x, rect.end.y + 14)
		1: return Vector2(point.x, rect.position.y - 14)
		2: return Vector2(rect.position.x - 14, point.y)
		_: return Vector2(rect.end.x + 14, point.y)

func _separate(points: Array[Vector2]) -> void:
	for pass_index in 14:
		var grid := _grid(points)
		for i in points.size():
			var cell := _cell(points[i])
			for x in range(-1, 2):
				for y in range(-1, 2):
					for j: int in grid.get(cell + Vector2i(x, y), []):
						if j <= i:
							continue
						var change := points[j] - points[i]
						if not _overlap(change):
							continue
						var shove := (COVER - change.abs()) / 2.0 + Vector2.ONE
						var push := Vector2(signf(change.x) * shove.x, 0) if shove.x < shove.y else Vector2(0, signf(change.y) * shove.y)
						if not _blocked(points[i] - push):
							points[i] -= push
						if not _blocked(points[j] + push):
							points[j] += push
	for attempt in 4:
		var grid := _grid(points)
		var final := attempt == 3
		for i in points.size():
			var origin := points[i]
			if _available(origin, i, points, grid):
				continue
			var candidate := _find_spot(origin, i, points, grid, final)
			if candidate != origin:
				grid[_cell(origin)].erase(i)
				points[i] = candidate
				_grid_add(grid, candidate, i)

func _find_spot(origin: Vector2, i: int, points: Array[Vector2], grid: Dictionary, final: bool) -> Vector2:
	var segments := 24 if final else 12
	var phase := (i % 11) * 0.23 if final else (i % 7) * 0.13
	for radius in range(40, 1201 if final else 641, 40):
		for spoke in segments:
			var angle := float(spoke) / segments * TAU + phase
			var candidate := origin + Vector2.from_angle(angle) * radius
			if _available(candidate, i, points, grid):
				return candidate
	if final:
		for y in range(200, 1711, 44):
			for x in range(90, 2711, 60):
				var candidate := Vector2(x, y)
				if _available(candidate, i, points, grid):
					return candidate
	return origin

func _grid(points: Array[Vector2]) -> Dictionary:
	var grid := {}
	for i in points.size():
		_grid_add(grid, points[i], i)
	return grid

func _grid_add(grid: Dictionary, point: Vector2, i: int) -> void:
	var cell := _cell(point)
	if not grid.has(cell):
		grid[cell] = []
	grid[cell].append(i)

func _cell(point: Vector2) -> Vector2i:
	return Vector2i(point / 128.0)

func _available(point: Vector2, i: int, points: Array[Vector2], grid: Dictionary) -> bool:
	if _blocked(point):
		return false
	var cell := _cell(point)
	for x in range(-1, 2):
		for y in range(-1, 2):
			for j: int in grid.get(cell + Vector2i(x, y), []):
				if j != i and _overlap(points[j] - point):
					return false
	return true

func _overlap(distance: Vector2) -> bool:
	return absf(distance.x) < COVER.x and absf(distance.y) < COVER.y

func _blocked(point: Vector2) -> bool:
	if point != point.clamp(MIN_POINT, MAX_POINT):
		return true
	for obstacle in obstacles:
		if obstacle.grow(0.001).has_point(point):
			return true
	return false
