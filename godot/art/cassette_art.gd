extends RefCounted

const TEXTURE := preload("res://assets/cassette-poses.png")
const PORTRAIT := preload("res://assets/cassette-repair.png")
const PORTRAIT_CELL := Vector2(520, 360)
const CELL := Vector2(208, 144)
const LAST_POSE := 5

static func region(combo: int, pose: int = 0) -> Rect2:
	return Rect2(Vector2(combo % 8, pose * 4 + (combo >> 3)) * CELL, CELL)

static func portrait_region(combo: int) -> Rect2:
	return Rect2(Vector2(combo % 8, combo >> 3) * PORTRAIT_CELL, PORTRAIT_CELL)

static func thumbnail(combo: int) -> AtlasTexture:
	var texture := AtlasTexture.new()
	texture.atlas = TEXTURE
	texture.region = region(combo)
	texture.filter_clip = true
	return texture
