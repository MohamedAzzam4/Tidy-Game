extends RefCounted
## Gameplay constants, faithful to the shipped 2D game (README.md and
## src/game/config.ts): 8 colours x 4 symbols = 32 groups; every group owns
## TWO identical matching rows, either is correct; 8 slots per row; a wrong
## row is accepted silently; a full correct row chimes. 432 desk tapes, like
## the shipped game, so shelf capacity (64 rows x 8 = 512) covers every tape.
##
## The 3D palette has 12 muted shells; gameplay uses the 8 that map to the 2D
## game's colour set (cherry, tangerine, honey, meadow, teal, sky, plum,
## bubblegum), as indexes into Style.SHELL.

const SYMBOLS: Array[String] = ["star", "heart", "moon", "bolt"]
const GAME_COLORS: Array[int] = [0, 2, 3, 4, 5, 6, 8, 9]
const COLOR_COUNT := 8
const SYMBOL_COUNT := 4
const GROUPS := COLOR_COUNT * SYMBOL_COUNT  # 32
const ROWS_PER_GROUP := 2
const SLOTS_PER_ROW := 8
const DESK_TAPE_TARGET := 432

## Hosted shelf bays (absolute z of each row's first slot; a row is
## SLOTS_PER_ROW x 0.0135 = 0.108 m long). room.gd keeps decorative tapes out
## of these windows; tape_manager.gd hosts the gameplay rows in them.
const RIGHT_LEVELS: Array[float] = [0.06, 0.44, 0.82, 1.20, 1.58, 1.96]
const RIGHT_WINDOWS: Array[float] = [-2.02, -1.60, -1.18, -0.76, -0.34, 0.08, 0.50]
const BACK_LEVELS: Array[float] = [0.05, 0.42, 0.79, 1.16, 1.53, 1.90]
const BACK_WINDOWS: Array[float] = [-2.72, -2.38, -2.04, -1.70]
const ROW_LEN := 0.108
const SLOT_PITCH := 0.0135

enum State { DESK, HELD, SHELF, REPAIR }

static func group_of(color_id: int, symbol_id: int) -> int:
	return color_id * SYMBOL_COUNT + symbol_id

static func in_window(z: float, windows: Array) -> bool:
	for w in windows:
		if z >= w - 0.02 and z <= w + ROW_LEN + 0.02:
			return true
	return false
