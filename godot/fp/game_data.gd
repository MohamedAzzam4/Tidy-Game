extends RefCounted
## Sprint 1 gameplay constants, faithful to the shipped 2D game (README.md and
## src/game/config.ts): sort by BOTH shell colour and printed symbol; every
## group owns TWO identical matching rows, either is correct; 8 slots per row;
## a wrong row is accepted silently; a full correct row chimes.
##
## The 2D game ships 8 colours x 4 symbols = 32 groups. The 3D room's approved
## palette has 12 muted shell colours (Style.SHELL), so the 3D game runs
## 12 x 4 = 48 groups. The 4 symbols are the 2D game's SYMBOLS array.

const SYMBOLS: Array[String] = ["star", "heart", "moon", "bolt"]
const COLOR_COUNT := 12
const SYMBOL_COUNT := 4
const GROUPS := COLOR_COUNT * SYMBOL_COUNT  # 48
const ROWS_PER_GROUP := 2
const SLOTS_PER_ROW := 8

enum State { DESK, HELD, SHELF, REPAIR }

static func group_of(color_id: int, symbol_id: int) -> int:
	return color_id * SYMBOL_COUNT + symbol_id

## The two logical rows that accept a group, echoing the 2D game's g / g + 32.
static func rows_of_group(g: int) -> Array:
	return [g, g + GROUPS]
