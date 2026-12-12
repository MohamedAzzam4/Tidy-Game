# Code digest: the code the Step 2 plan describes

Numbered excerpts taken from branch `threejs-experiment` at commit 41f34ef.

Files marked FULL are printed entire. Files marked SKELETON print only
declarations and section banners, enough to check a path, a line number or a
constant, not enough to read the logic.


## Layout of `threejs/src`

```
   417  threejs/src/audio/sfx.ts
   442  threejs/src/game/achievements.ts
    84  threejs/src/game/bench.ts
   134  threejs/src/game/constants.ts
   414  threejs/src/game/model.ts
   192  threejs/src/game/notebook.ts
   119  threejs/src/game/repair.ts
   114  threejs/src/game/ripple.ts
    73  threejs/src/game/rng.ts
   670  threejs/src/game/save.ts
  1962  threejs/src/game/shell.ts
   216  threejs/src/game/skills.ts
   452  threejs/src/game/worldgen.ts
   139  threejs/src/main.ts
   119  threejs/src/three/bench-view.ts
   169  threejs/src/three/board.ts
    68  threejs/src/three/cameras.ts
   485  threejs/src/three/cassettes.ts
   387  threejs/src/three/debug.ts
   417  threejs/src/three/decals.ts
    20  threejs/src/three/dispose.ts
   267  threejs/src/three/drag.ts
   664  threejs/src/three/factory-view.ts
   172  threejs/src/three/formats.ts
   212  threejs/src/three/game-tuning.ts
   216  threejs/src/three/hud.ts
   356  threejs/src/three/ink.ts
   320  threejs/src/three/input.ts
  1125  threejs/src/three/interaction.ts
   363  threejs/src/three/layout.ts
   193  threejs/src/three/lighting.ts
   341  threejs/src/three/materials.ts
   157  threejs/src/three/notebook-view.ts
   206  threejs/src/three/player.ts
  1323  threejs/src/three/probe.ts
  1955  threejs/src/three/room.ts
   287  threejs/src/three/tape-art.ts
   319  threejs/src/three/tape-physics.ts
   118  threejs/src/three/tray.ts
```

## `threejs/package.json` scripts and dependencies

```json
{
  "name": "tidy-tapes-3d",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite --port 3100 --strictPort",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview --port 3100 --strictPort",
    "test": "vitest run",
    "test:e2e": "playwright test"
  },
  "dependencies": {
    "@dimforge/rapier3d-compat": "0.12.0",
    "three": "0.186.1"
  },
  "devDependencies": {
    "@playwright/test": "^1.65.0",
    "@types/pngjs": "^6.0.5",
    "@types/three": "^0.186.0",
    "jsdom": "^31.0.1",
    "pngjs": "^7.0.0",
    "typescript": "^5.6.0",
    "vite": "^7.0.0",
    "vitest": "^3.0.0"
  }
}
```

## Test files

```
threejs/tests/e2e/bench.spec.ts
threejs/tests/e2e/debug.spec.ts
threejs/tests/e2e/drag.spec.ts
threejs/tests/e2e/factory.spec.ts
threejs/tests/e2e/hover.spec.ts
threejs/tests/e2e/input.spec.ts
threejs/tests/e2e/journey.spec.ts
threejs/tests/e2e/readingsurface.spec.ts
threejs/tests/e2e/rowcomplete.spec.ts
threejs/tests/e2e/shell.spec.ts
threejs/tests/e2e/swap.spec.ts
threejs/tests/e2e/tray.spec.ts
threejs/tests/e2e/walk.spec.ts
threejs/tests/e2e/webgl-capture.spec.ts
threejs/tests/unit/achievements.spec.ts
threejs/tests/unit/bench-view.spec.ts
threejs/tests/unit/bench.spec.ts
threejs/tests/unit/board.spec.ts
threejs/tests/unit/cassettes.spec.ts
threejs/tests/unit/decals.spec.ts
threejs/tests/unit/drag.spec.ts
threejs/tests/unit/formats.spec.ts
threejs/tests/unit/game-tuning.spec.ts
threejs/tests/unit/hud.spec.ts
threejs/tests/unit/input.spec.ts
threejs/tests/unit/interaction.spec.ts
threejs/tests/unit/lighting.spec.ts
threejs/tests/unit/materials.spec.ts
threejs/tests/unit/model.spec.ts
threejs/tests/unit/mute.spec.ts
threejs/tests/unit/notebook-view.spec.ts
threejs/tests/unit/notebook.spec.ts
threejs/tests/unit/repair.spec.ts
threejs/tests/unit/ripple.spec.ts
threejs/tests/unit/room.spec.ts
threejs/tests/unit/save.spec.ts
threejs/tests/unit/sfx.spec.ts
threejs/tests/unit/skills.spec.ts
threejs/tests/unit/spatial-room.spec.ts
threejs/tests/unit/spatial.spec.ts
threejs/tests/unit/tape-physics.micro.spec.ts
threejs/tests/unit/tray.spec.ts
threejs/tests/visual/probe.spec.ts
```


## `threejs/src/three/layout.ts` (FULL, 363 lines)

```ts
    1  /**
    2   * The only placement source. Every world position in the build derives from
    3   * here: room shell, bays, rows, stations, stacks and scatter surfaces.
    4   *
    5   * Frame: the approved Godot build's world frame, metres, Y up, -Z forward,
    6   * origin at the room centre. `room.gd:19-21` gives ROOM_X/ROOM_Z as
    7   * half-extents, so the room is 8.0 x 7.0 x 3.2 m.
    8   *
    9   * Tape: the user's OQ-1 answer, 92 x 60 mm footprint with the approved
   10   * 15.75 mm thickness. TAPE_W is the long dimension that stands vertical in a
   11   * row, TAPE_H the thickness (the spine width along the row), TAPE_D the depth
   12   * into the shelf.
   13   */
   14  
   15  export const ROOM = { halfX: 4.0, halfZ: 3.5, height: 3.2 } as const;
   16  
   17  /**
   18   * T3.1b, the player. `plan.md` §8.1's eye height and fov, and the two numbers
   19   * derived in `plan-m3.md` §3.2: the body radius the bench reach is measured
   20   * with, and the reach itself (bench half-length 0.95 + radius 0.25).
   21   *
   22   * The spawn is the home station's x and z with the eye at `PLAYER_EYE` and the
   23   * yaw from that station's look-at (`layout.ts:193`), not `shelves`.
   24   */
   25  export const PLAYER_EYE = 1.62;
   26  export const PLAYER_RADIUS = 0.25;
   27  export const PLAYER_FOV = 60;
   28  export const BENCH_REACH_M = 1.2;
   29  export const PLAYER_SPAWN = { x: -0.1, z: 0.6 } as const;
   30  
   31  const defaultTapeSize = 150;
   32  const requestedTapeSize = typeof window === 'undefined' ? defaultTapeSize
   33    : Number(new URLSearchParams(window.location.search).get('tapeSize') || defaultTapeSize);
   34  const tapeSizeMin = 75;
   35  const tapeSizeMax = 150;
   36  export const TAPE_SIZE = {
   37    defaultPercent: defaultTapeSize,
   38    min: tapeSizeMin,
   39    max: tapeSizeMax,
   40    percent: Number.isFinite(requestedTapeSize)
   41      ? Math.min(tapeSizeMax, Math.max(tapeSizeMin, Math.round(requestedTapeSize)))
   42      : defaultTapeSize,
   43  };
   44  export const TAPE_SCALE = TAPE_SIZE.percent / 100;
   45  export const TAPE_W = 0.092 * TAPE_SCALE;
   46  export const TAPE_H = 0.01575 * TAPE_SCALE;
   47  export const TAPE_D = 0.06 * TAPE_SCALE;
   48  
   49  export const SLOTS_PER_ROW = 8;
   50  /** Thickness plus 1.75 mm: the approved 0.0135 pitch was smaller than the tape. */
   51  export const SLOT_PITCH = 0.0175 * TAPE_SCALE;
   52  export const ROW_LEN = SLOTS_PER_ROW * SLOT_PITCH;
   53  
   54  export const COLOR_COUNT = 8;
   55  export const SYMBOL_COUNT = 4;
   56  export const GROUP_COUNT = COLOR_COUNT * SYMBOL_COUNT;
   57  export const ROWS_PER_GROUP = 2;
   58  
   59  /** Board surface above the level constant the approved build used. */
   60  export const BOARD_TOP = 0.025;
   61  
   62  export type Wall = 'right' | 'back';
   63  export type BayKind = 'row' | 'decor';
   64  
   65  export interface Bay {
   66    id: string;
   67    wall: Wall;
   68    level: number;
   69    window: number;
   70    kind: BayKind;
   71    x: number;
   72    y: number;
   73    z0: number;
   74  }
   75  
   76  export interface Row {
   77    index: number;
   78    group: number;
   79    colorId: number;
   80    symbolId: number;
   81    bayId: string;
   82    wall: Wall;
   83    x: number;
   84    y: number;
   85    z0: number;
   86  }
   87  
   88  export interface Group {
   89    id: number;
   90    colorId: number;
   91    symbolId: number;
   92    rowIds: [number, number];
   93  }
   94  
   95  export interface CameraPreset {
   96    name: string;
   97    position: readonly [number, number, number];
   98    lookAt: readonly [number, number, number];
   99    fov: number;
  100  }
  101  
  102  const RIGHT_LEVELS = [0.82, 1.2, 1.58, 1.96] as const;
  103  const RIGHT_WINDOWS = [-2.02, -1.6, -1.18, -0.76, -0.34, 0.08, 0.5, 0.92] as const;
  104  const BACK_LEVELS = [0.79, 1.16, 1.53, 1.9] as const;
  105  const BACK_WINDOWS = [-2.72, -2.38, -2.04, -1.7, -1.36, -1.02, -0.68, -0.34] as const;
  106  
  107  /** Slot centres, from `tape_manager.gd` (the shelf face, not the carcass). */
  108  const RIGHT_SLOT_X = 3.7;
  109  const BACK_SLOT_X = -3.31;
  110  
  111  export function rowY(level: number): number {
  112    return level + BOARD_TOP + TAPE_W / 2;
  113  }
  114  
  115  function buildBays(): Bay[] {
  116    const bays: Bay[] = [];
  117    RIGHT_LEVELS.forEach((level, li) => {
  118      RIGHT_WINDOWS.forEach((window, wi) => {
  119        bays.push({
  120          id: `right-l${li}-w${wi}`,
  121          wall: 'right',
  122          level,
  123          window,
  124          kind: 'row',
  125          x: RIGHT_SLOT_X,
  126          y: rowY(level),
  127          z0: window,
  128        });
  129      });
  130    });
  131    BACK_LEVELS.forEach((level, li) => {
  132      BACK_WINDOWS.forEach((window, wi) => {
  133        bays.push({
  134          id: `back-l${li}-w${wi}`,
  135          wall: 'back',
  136          level,
  137          window,
  138          kind: 'row',
  139          x: BACK_SLOT_X,
  140          y: rowY(level),
  141          z0: window,
  142        });
  143      });
  144    });
  145    return bays;
  146  }
  147  
  148  export const BAYS: readonly Bay[] = buildBays();
  149  const RIGHT_BAYS = BAYS.filter((bay) => bay.wall === 'right');
  150  const BACK_BAYS = BAYS.filter((bay) => bay.wall === 'back');
  151  
  152  /**
  153   * Each group gets one bay on either side, with all bays above the low cabinets.
  154   */
  155  function buildRows(): { rows: Row[]; decor: Bay[] } {
  156    const rows: Row[] = [];
  157    const used = new Set<string>();
  158    for (let group = 0; group < GROUP_COUNT; group += 1) {
  159      const picks = [RIGHT_BAYS[group], BACK_BAYS[group]];
  160      for (const bay of picks) {
  161        used.add(bay.id);
  162        rows.push({
  163          index: rows.length,
  164          group,
  165          colorId: Math.floor(group / SYMBOL_COUNT),
  166          symbolId: group % SYMBOL_COUNT,
  167          bayId: bay.id,
  168          wall: bay.wall,
  169          x: bay.x,
  170          y: bay.y,
  171          z0: bay.z0,
  172        });
  173      }
  174    }
  175    const decor = BAYS.filter((bay) => !used.has(bay.id)).map((bay) => ({ ...bay, kind: 'decor' as const }));
  176    return { rows, decor };
  177  }
  178  
  179  const built = buildRows();
  180  export const ROWS: readonly Row[] = built.rows;
  181  export const DECOR_BAYS: readonly Bay[] = built.decor;
  182  export const BAYS_FINAL: readonly Bay[] = [...ROWS.map((row) => ({ ...BAYS.find((bay) => bay.id === row.bayId)!, kind: 'row' as const })), ...DECOR_BAYS];
  183  
  184  export const GROUPS: readonly Group[] = Array.from({ length: GROUP_COUNT }, (_, id) => {
  185    const rowsOfGroup = ROWS.filter((row) => row.group === id);
  186    return {
  187      id,
  188      colorId: Math.floor(id / SYMBOL_COUNT),
  189      symbolId: id % SYMBOL_COUNT,
  190      rowIds: [rowsOfGroup[0].index, rowsOfGroup[1].index] as [number, number],
  191    };
  192  });
  193  
  194  export function slotWorld(row: Row, slot: number): { x: number; y: number; z: number } {
  195    return { x: row.x, y: row.y, z: row.z0 + slot * SLOT_PITCH };
  196  }
  197  
  198  export interface Box {
  199    min: { x: number; y: number; z: number };
  200    max: { x: number; y: number; z: number };
  201  }
  202  
  203  /** The row's grab volume: the row of slots inflated by half a tape all round. */
  204  export function rowChannel(row: Row): Box {
  205    const centreZ = row.z0 + ((SLOTS_PER_ROW - 1) * SLOT_PITCH) / 2;
  206    const halfZ = ROW_LEN / 2 + TAPE_H / 2;
  207    const halfX = TAPE_D / 2 + TAPE_D / 2;
  208    const halfY = TAPE_W / 2 + TAPE_W / 2;
  209    return {
  210      min: { x: row.x - halfX, y: row.y - halfY, z: centreZ - halfZ },
  211      max: { x: row.x + halfX, y: row.y + halfY, z: centreZ + halfZ },
  212    };
  213  }
  214  
  215  export const STATIONS = {
  216    home: { name: 'Home', position: [-0.1, 1.56, 0.6], lookAt: [-0.95, 1.05, -2.9], fov: 62 },
  217    desk: { name: 'Desk', position: [-0.75, 1.35, -0.55], lookAt: [-1.8, 0.92, -1.5], fov: 58 },
  218    shelves: { name: 'Shelves', position: [1.7, 1.6, 0.35], lookAt: [3.5, 1.45, -1.0], fov: 70 },
  219    bench: { name: 'Bench', position: [1.55, 1.45, 0.55], lookAt: [2.6, 0.95, 1.6], fov: 62 },
  220  } as const satisfies Record<string, CameraPreset>;
  221  
  222  /** The six approved shots (`room.gd:1204-1212`), used verbatim. */
  223  export const DIAGNOSTIC_CAMERAS: readonly CameraPreset[] = [
  224    { name: '01_room', position: [-0.1, 1.56, 0.6], lookAt: [-0.95, 1.05, -2.9], fov: 62 },
  225    { name: '02_pile', position: [-0.75, 1.35, -0.55], lookAt: [-1.8, 0.92, -1.5], fov: 58 },
  226    { name: '03_bench', position: [1.55, 1.45, 0.55], lookAt: [2.6, 0.95, 1.6], fov: 62 },
  227    { name: '04_shelf', position: [1.7, 1.6, 0.35], lookAt: [3.5, 1.45, -1.0], fov: 70 },
  228    { name: '05_macro', position: [-1.15, 1.12, -0.85], lookAt: [-1.6, 0.9, -1.3], fov: 46 },
  229    { name: '06_backright', position: [0.9, 1.45, 1.1], lookAt: [2.75, 1.1, -3.2], fov: 68 },
  230  ];
  231  
  232  /**
  233   * T3.2 - the bench's own view, declared for the look gate and for tests only.
  234   *
  235   * It is never applied to the camera. The close-up the user asked for at 06:09 is
  236   * a lens on the player's own eye (`PLAYER_FOV` 60 -> `BENCH_FOV` 34 while he
  237   * stands at the mat), and a camera that travelled to this pose would be the
  238   * "bench is a screen" that `plan-m3.md` 3.2 rules out. The pose is declared so
  239   * the frame the user is shown is reproducible and can be laid beside the M1
  240   * frames, and so a test can measure the bench without a player walking there.
  241   */
  242  export const REPAIR_VIEW = {
  243    position: [2.86, 1.55, 1.78],
  244    lookAt: [2.86, 0.87, 1.75],
  245    fov: 60,
  246    up: [0, 1, 0],
  247  } as const;
  248  
  249  /**
  250   * Reading-distance budget (user decision, 5 Dec 2026): the tape is measured at
  251   * ~0.9 m, the distance a player reads a tape from, not at a camera distance.
  252   * The room and shelf cameras keep their wide framing.
  253   *
  254   * Floor 55 px: the worst approved camera at 0.9 m is `04_shelf` (fov 70) at
  255   * 58.4 px, so 55 keeps a real margin without gating on a value the pipeline
  256   * clears trivially. The approved Godot build uses the same six camera presets
  257   * and the same tape dimensions, so its frames subtend the same size at 0.9 m.
  258   * The printed symbol lives on the row tag, so there is no per-tape symbol
  259   * budget any more.
  260   */
  261  export const LEGIBILITY = {
  262    tapeWidthPxAt900mm: { min: 55 },
  263  } as const;
  264  
  265  export const STACK_LIMITS = {
  266    maxHeight: 8,
  267    maxYawRad: (6 * Math.PI) / 180,
  268    maxOffsetM: 0.008,
  269  } as const;
  270  
  271  export const CENTRE_SCATTER = {
  272    id: 'floor-centre', kind: 'floor',
  273    centre: { x: 0.05, y: 0, z: 0.29 },
  274    half: { x: 1.9, y: 0, z: 1.25 },
  275  } as const;
  276  
  277  /** Scatter surfaces: the desk, two side tables and the floor patches. */
  278  export const SURFACES = [
  279    CENTRE_SCATTER,
  280    { id: 'desk', kind: 'desk', centre: { x: -1.7, y: 0.82, z: -1.5 }, half: { x: 1.35, y: 0, z: 0.6 } },
  281    { id: 'side-left', kind: 'table', centre: { x: -3.1, y: 0.74, z: 1.2 }, half: { x: 0.35, y: 0, z: 0.3 } },
  282    { id: 'side-right', kind: 'table', centre: { x: 1.05, y: 0.74, z: 2.3 }, half: { x: 0.35, y: 0, z: 0.3 } },
  283    { id: 'floor-back', kind: 'floor', centre: { x: 0.2, y: 0, z: -2.6 }, half: { x: 1.4, y: 0, z: 0.6 } },
  284    { id: 'floor-left', kind: 'floor', centre: { x: -2.6, y: 0, z: -0.4 }, half: { x: 0.7, y: 0, z: 0.9 } },
  285    { id: 'floor-right', kind: 'floor', centre: { x: 2.4, y: 0, z: 1.9 }, half: { x: 0.8, y: 0, z: 0.7 } },
  286  ] as const;
  287  
  288  /**
  289   * T4.3b - the two containers the skills add, as support surfaces.
  290   *
  291   * They are not in `SURFACES` on purpose: `SCATTER_SURFACES` is that list
  292   * (`constants.ts`), and the opening pile is scattered over every entry in it, so
  293   * a cart the player has not bought must not be able to have tapes on it. They
  294   * are legal in a save (`save.ts` reads both lists), and the interaction counts
  295   * them as surfaces only while they are owned.
  296   *
  297   * Placement is a first pass and the user's to move: the cart stands in the floor
  298   * band in front of the right-hand shelves, the second tray in front of the back
  299   * shelves, both clear of the bench and the desk.
  300   */
  301  /**
  302   * Where the notebook lies (T5.2): on the right-hand side table, whose top is at
  303   * 0.74 m (`SURFACES`). Declared here rather than derived in the room so the prop
  304   * and the reach cannot disagree about where it is.
  305   */
  306  export const NOTEBOOK_AT = { x: 1.02, y: 0.74, z: 2.28 } as const;
  307  /** The bench's reach, reused: one arm's length is one arm's length (§6). */
  308  export const NOTEBOOK_REACH_M = 1.2;
  309  
  310  export const SKILL_SURFACES = [
  311    {
  312      id: 'cart',
  313      kind: 'table',
  314      centre: { x: 2.2, y: 0.78, z: -0.55 },
  315      half: { x: 0.36, y: 0, z: 0.2 },
  316    },
  317    {
  318      id: 'far-tray',
  319      kind: 'table',
  320      centre: { x: -2.75, y: 0.78, z: -2.65 },
  321      half: { x: 0.31, y: 0, z: 0.13 },
  322    },
  323  ] as const;
  324  
  325  export type SkillSurfaceId = (typeof SKILL_SURFACES)[number]['id'];
  326  
  327  export interface SupportGraph {
  328    surfaceId: string;
  329    /** Layer 0 rests on the surface, layer n on layer n-1. */
  330    layers: number[][];
  331  }
  332  
  333  /** Structural check for a generated stack; returns problems, empty means valid. */
  334  export function supportGraphSchema(graph: unknown): string[] {
  335    const problems: string[] = [];
  336    if (typeof graph !== 'object' || graph === null) return ['graph is not an object'];
  337    const candidate = graph as Partial<SupportGraph>;
  338    if (typeof candidate.surfaceId !== 'string' || candidate.surfaceId.length === 0) {
  339      problems.push('surfaceId missing');
  340    } else if (!SURFACES.some((surface) => surface.id === candidate.surfaceId)) {
  341      problems.push(`unknown surfaceId ${candidate.surfaceId}`);
  342    }
  343    if (!Array.isArray(candidate.layers) || candidate.layers.length === 0) {
  344      problems.push('layers missing');
  345      return problems;
  346    }
  347    if (candidate.layers.length > STACK_LIMITS.maxHeight) {
  348      problems.push(`stack taller than ${STACK_LIMITS.maxHeight}`);
  349    }
  350    const seen = new Set<number>();
  351    candidate.layers.forEach((layer, index) => {
  352      if (!Array.isArray(layer) || layer.length === 0) {
  353        problems.push(`layer ${index} is empty`);
  354        return;
  355      }
  356      for (const id of layer) {
  357        if (!Number.isInteger(id) || id < 0) problems.push(`layer ${index} has a bad tape id`);
  358        if (seen.has(id)) problems.push(`tape ${id} appears twice`);
  359        seen.add(id);
  360      }
  361    });
  362    return problems;
  363  }
```

## `threejs/src/three/formats.ts` (FULL, 172 lines)

```ts
    1  /**
    2   * The five cassette formats, as numbers.
    3   *
    4   * Approved by the user on 2026-12-12 (WhatsApp, the Architectural & Visual
    5   * Upgrade Specification, Step 1). The rules that live here and nowhere else:
    6   *
    7   *  - **Every format is a multiplier on the game's own base unit.** The base is
    8   *    the OQ-1 tape in `layout.ts`: `TAPE_W` (the long edge, standing vertical
    9   *    when seated), `TAPE_D` (the depth into the shelf) and `TAPE_H` (the
   10   *    thickness along the row). The specification calls the same three axes
   11   *    W / H / D with D as thickness, so this file never uses a bare `D`: the
   12   *    fields are `width`, `depth`, `thickness` and nothing else. Reading the
   13   *    spec's "2.2 D" as this codebase's `TAPE_D` would build a 198 mm tape.
   14   *
   15   *  - **The multiplier is applied to the scaled base, not to the 92 mm design
   16   *    size.** `TAPE_W/D/H` in `layout.ts` already carry the player's tape-size
   17   *    setting (75-150%, default 150%), so a format multiplies *those* and the
   18   *    factory never re-applies the setting. At the default 150% a standard tape
   19   *    is 138 x 90 x 23.6 mm and a double album is 47.25 mm thick. `buildFormats`
   20   *    takes a scale that is relative to the configured size, for a probe that
   21   *    wants a half-size board; 1 is the game's own.
   22   *
   23   *  - **Thickness drives the slot pitch.** The row packing is the format's own
   24   *    thickness plus the gap the approved board already uses
   25   *    (`SLOT_PITCH - TAPE_H`, 2.6 mm at 150%), so SP-3 keeps holding per
   26   *    format instead of only for the standard tape.
   27   *
   28   *  - **The double album's 2.0 is a thickness multiplier**, confirmed by the
   29   *    user on 2026-12-12 after the plan flagged that the spec's 2.2 read as
   30   *    depth would build a 198 mm tape. He chose 2.0 rather than 2.2 so the
   31   *    case reads as a double album without going bulky on the shelf.
   32   */
   33  
   34  import { GROUP_COUNT, SLOTS_PER_ROW, SLOT_PITCH, TAPE_D, TAPE_H, TAPE_W } from './layout';
   35  
   36  export type FormatId = 'standard' | 'double_wide' | 'micro' | 'transparent' | 'slipcase';
   37  
   38  /** Which printed card a format carries. The spine never carries a number. */
   39  export type DecalFace = 'face' | 'spine';
   40  
   41  export interface FormatSpec {
   42    id: FormatId;
   43    title: string;
   44    /** Multipliers on the base unit (`TAPE_W`, `TAPE_D`, `TAPE_H`). */
   45    width: number;
   46    depth: number;
   47    thickness: number;
   48    shell: 'opaque' | 'translucent';
   49    faces: readonly DecalFace[];
   50    /**
   51     * How much of the face's depth the printed card covers. 1 for a full card;
   52     * the transparent format prints a frosted strip along one edge only, and its
   53     * atlas cell is that fraction as tall, so the art is never squashed into a
   54     * strip five times shorter than the cell it was drawn in.
   55     */
   56    faceCoverage: number;
   57  }
   58  
   59  export const FORMAT_SPECS: readonly FormatSpec[] = [
   60    {
   61      id: 'standard',
   62      title: 'Standard cassette',
   63      width: 1,
   64      depth: 1,
   65      thickness: 1,
   66      shell: 'opaque',
   67      faces: ['face', 'spine'],
   68      faceCoverage: 1,
   69    },
   70    {
   71      id: 'double_wide',
   72      title: 'Double-wide album',
   73      width: 1.05,
   74      depth: 1.08,
   75      thickness: 2.0,
   76      shell: 'opaque',
   77      faces: ['face', 'spine'],
   78      faceCoverage: 1,
   79    },
   80    {
   81      id: 'micro',
   82      title: 'Microcassette',
   83      width: 0.55,
   84      depth: 0.58,
   85      thickness: 0.72,
   86      shell: 'opaque',
   87      faces: ['face', 'spine'],
   88      faceCoverage: 1,
   89    },
   90    {
   91      id: 'transparent',
   92      title: 'Transparent cassette',
   93      width: 1,
   94      depth: 1,
   95      thickness: 1,
   96      shell: 'translucent',
   97      faces: ['face', 'spine'],
   98      faceCoverage: 0.2,
   99    },
  100    {
  101      id: 'slipcase',
  102      title: 'Cardboard slipcase',
  103      width: 1.06,
  104      depth: 1.06,
  105      thickness: 1.18,
  106      shell: 'opaque',
  107      faces: ['face', 'spine'],
  108      faceCoverage: 1,
  109    },
  110  ];
  111  
  112  export interface Format extends FormatSpec {
  113    /** Metres, already multiplied by `TAPE_SCALE`. */
  114    widthM: number;
  115    depthM: number;
  116    thicknessM: number;
  117    /** The row packing for this format: thickness plus the approved gap. */
  118    slotPitch: number;
  119    /** One row of eight, for this format. */
  120    rowLength: number;
  121  }
  122  
  123  /** The gap the approved board keeps between two seated tapes. Derived, never copied. */
  124  export const SLOT_GAP = SLOT_PITCH - TAPE_H;
  125  
  126  export function buildFormats(relativeScale = 1): readonly Format[] {
  127    return FORMAT_SPECS.map((spec) => {
  128      const thicknessM = TAPE_H * relativeScale * spec.thickness;
  129      const slotPitch = thicknessM + SLOT_GAP * relativeScale;
  130      return {
  131        ...spec,
  132        widthM: TAPE_W * relativeScale * spec.width,
  133        depthM: TAPE_D * relativeScale * spec.depth,
  134        thicknessM,
  135        slotPitch,
  136        rowLength: slotPitch * SLOTS_PER_ROW,
  137      };
  138    });
  139  }
  140  
  141  /** The five formats at the current tape size. */
  142  export const FORMATS: readonly Format[] = buildFormats();
  143  
  144  const BY_ID = new Map<FormatId, Format>(FORMATS.map((format) => [format.id, format]));
  145  
  146  export function formatOf(id: FormatId): Format {
  147    const format = BY_ID.get(id);
  148    if (!format) throw new Error(`no format ${id}`);
  149    return format;
  150  }
  151  
  152  export const FORMAT_IDS: readonly FormatId[] = FORMAT_SPECS.map((spec) => spec.id);
  153  
  154  /**
  155   * The board's shape, approved 2026-12-12: **one row per group per format**.
  156   *
  157   * Every active cabinet holds all 32 colour-symbol groups, one row of eight
  158   * each, so a format always shows the full 8 x 4 matrix the reference chart
  159   * draws. One cabinet is 32 rows and 256 slots; the game's length is the set of
  160   * active cabinets, exactly as the user's modular rule asks.
  161   */
  162  export const ROWS_PER_GROUP_PER_FORMAT = 1;
  163  export const GROUPS_PER_FORMAT = GROUP_COUNT;
  164  export const ROWS_PER_FORMAT = GROUPS_PER_FORMAT * ROWS_PER_GROUP_PER_FORMAT;
  165  export const SLOTS_PER_FORMAT = ROWS_PER_FORMAT * SLOTS_PER_ROW;
  166  
  167  /** Today's board size, and the default set: two cabinets, 512 tapes. */
  168  export const DEFAULT_ACTIVE_FORMATS: readonly FormatId[] = ['standard', 'micro'];
  169  
  170  export function slotsFor(formats: readonly FormatId[]): number {
  171    return formats.length * SLOTS_PER_FORMAT;
  172  }
```

## `threejs/src/three/board.ts` (FULL, 169 lines)

```ts
    1  /**
    2   * The slots-first board: the 1:1 tape-to-slot invariant, built rather than
    3   * asserted.
    4   *
    5   * The user's rule since 2026-11-30 is that a board holds exactly as many tapes
    6   * as it has slots, with every slot filled at the end. The old generator did it
    7   * the other way round: it made 16 tapes per group and then found rows to hold
    8   * them, so the invariant held only because two constants happened to agree.
    9   * With five formats that agreement stops being obvious, so this module inverts
   10   * the order: **lay out the slots first, then create one tape per slot.** A tape
   11   * that starts loose still owns its home slot; nothing can be created that has
   12   * nowhere to go, and nothing can be created twice.
   13   *
   14   * Pure: no Three.js, no DOM, no timers. The live 512-tape board keeps its own
   15   * generator until Step 2 swaps it onto this one; Step 1 proves the invariant
   16   * here, over every active-format set, and the factory page enumerates the same
   17   * (format, group) grid.
   18   */
   19  
   20  import { SYMBOL_COUNT } from './layout';
   21  import {
   22    DEFAULT_ACTIVE_FORMATS,
   23    FORMAT_IDS,
   24    GROUPS_PER_FORMAT,
   25    ROWS_PER_GROUP_PER_FORMAT,
   26    SLOTS_PER_FORMAT,
   27    type FormatId,
   28  } from './formats';
   29  import { SLOTS_PER_ROW } from './layout';
   30  import { Rng } from '../game/rng';
   31  
   32  export interface PlannedRow {
   33    index: number;
   34    format: FormatId;
   35    group: number;
   36    colorId: number;
   37    symbolId: number;
   38    /** First slot index of this row in `BoardPlan.slots`. */
   39    slotStart: number;
   40  }
   41  
   42  export interface PlannedSlot {
   43    index: number;
   44    row: number;
   45    slot: number;
   46    format: FormatId;
   47    group: number;
   48  }
   49  
   50  export interface BoardPlan {
   51    active: readonly FormatId[];
   52    rows: PlannedRow[];
   53    slots: PlannedSlot[];
   54    /** Slots per format, so a test can assert the cabinet size directly. */
   55    perFormat: Record<string, number>;
   56  }
   57  
   58  /**
   59   * Lay out every slot for a set of active formats. Rows come in format order,
   60   * then group order, then slot order, so the plan is deterministic and a test
   61   * can name a slot by (format, group, slot) instead of by index.
   62   */
   63  export function planSlots(active: readonly FormatId[] = DEFAULT_ACTIVE_FORMATS): BoardPlan {
   64    const seen = new Set<FormatId>();
   65    for (const id of active) {
   66      if (!FORMAT_IDS.includes(id)) throw new Error(`unknown format ${id}`);
   67      if (seen.has(id)) throw new Error(`format ${id} is active twice`);
   68      seen.add(id);
   69    }
   70    const rows: PlannedRow[] = [];
   71    const slots: PlannedSlot[] = [];
   72    const perFormat: Record<string, number> = {};
   73    for (const format of active) {
   74      perFormat[format] = 0;
   75      for (let group = 0; group < GROUPS_PER_FORMAT; group += 1) {
   76        for (let repeat = 0; repeat < ROWS_PER_GROUP_PER_FORMAT; repeat += 1) {
   77          const row: PlannedRow = {
   78            index: rows.length,
   79            format,
   80            group,
   81            colorId: Math.floor(group / SYMBOL_COUNT),
   82            symbolId: group % SYMBOL_COUNT,
   83            slotStart: slots.length,
   84          };
   85          rows.push(row);
   86          for (let slot = 0; slot < SLOTS_PER_ROW; slot += 1) {
   87            slots.push({ index: slots.length, row: row.index, slot, format, group });
   88          }
   89          perFormat[format] += SLOTS_PER_ROW;
   90        }
   91      }
   92    }
   93    return { active: [...active], rows, slots, perFormat };
   94  }
   95  
   96  export interface PlannedTape {
   97    id: number;
   98    format: FormatId;
   99    group: number;
  100    colorId: number;
  101    symbolId: number;
  102    /** The tape's home: the row and slot it belongs in. */
  103    row: number;
  104    slot: number;
  105  }
  106  
  107  /**
  108   * One tape per slot, in slot order. `id` is the slot index, which is what makes
  109   * the id <-> home map a bijection with no second table to keep in step.
  110   */
  111  export function tapesFromSlots(plan: BoardPlan): PlannedTape[] {
  112    return plan.slots.map((slot) => ({
  113      id: slot.index,
  114      format: slot.format,
  115      group: slot.group,
  116      colorId: Math.floor(slot.group / SYMBOL_COUNT),
  117      symbolId: slot.group % SYMBOL_COUNT,
  118      row: slot.row,
  119      slot: slot.slot,
  120    }));
  121  }
  122  
  123  /**
  124   * Which tapes start loose, seeded. Loose tapes keep their home slot in the
  125   * plan; the model fills it when the player files them. Returns ids in a stable
  126   * order so a seed replays exactly.
  127   */
  128  export function chooseLoose(plan: BoardPlan, seed: number, rate: number): number[] {
  129    const count = Math.min(plan.slots.length, Math.max(0, Math.round(plan.slots.length * rate)));
  130    const rng = new Rng(seed).fork('loose');
  131    const ids = plan.slots.map((slot) => slot.index);
  132    for (let i = ids.length - 1; i > 0; i -= 1) {
  133      const j = Math.floor(rng.next() * (i + 1));
  134      [ids[i], ids[j]] = [ids[j], ids[i]];
  135    }
  136    return ids.slice(0, count).sort((a, b) => a - b);
  137  }
  138  
  139  /**
  140   * The invariant, as a check a test can run and a page can report: every slot
  141   * holds exactly one tape's home, and every tape has exactly one home.
  142   */
  143  export function checkOneToOne(plan: BoardPlan, tapes: readonly PlannedTape[]): string[] {
  144    const problems: string[] = [];
  145    if (tapes.length !== plan.slots.length) {
  146      problems.push(`${tapes.length} tapes for ${plan.slots.length} slots`);
  147    }
  148    const homes = new Set<string>();
  149    const ids = new Set<number>();
  150    for (const tape of tapes) {
  151      const home = `${tape.row}:${tape.slot}`;
  152      if (homes.has(home)) problems.push(`two tapes share home ${home}`);
  153      homes.add(home);
  154      if (ids.has(tape.id)) problems.push(`tape id ${tape.id} appears twice`);
  155      ids.add(tape.id);
  156      const slot = plan.slots[tape.id];
  157      if (!slot || slot.row !== tape.row || slot.slot !== tape.slot) {
  158        problems.push(`tape ${tape.id} is not at its slot's home`);
  159      }
  160      if (slot && slot.group !== tape.group) problems.push(`tape ${tape.id} has the wrong group`);
  161      if (slot && slot.format !== tape.format) problems.push(`tape ${tape.id} has the wrong format`);
  162    }
  163    for (const slot of plan.slots) {
  164      if (!homes.has(`${slot.row}:${slot.slot}`)) problems.push(`slot ${slot.index} has no tape`);
  165    }
  166    return problems;
  167  }
  168  
  169  export const PER_FORMAT_SLOTS = SLOTS_PER_FORMAT;
```

## `threejs/src/three/lighting.ts` (FULL, 193 lines)

```ts
    1  import * as THREE from 'three';
    2  
    3  /**
    4   * The lighting rig and the tone curve, ported from the approved build.
    5   *
    6   * Every number here carries the line it came from. `room.gd:246-292` builds
    7   * the rig and `room.gd:233-241` sets the environment; this module is the only
    8   * place either is expressed, so a test can read the constants instead of
    9   * scraping them out of a scene graph.
   10   *
   11   * Two deliberate departures from the Godot source, both recorded in
   12   * `LESSONS_LEARNED.md`:
   13   *
   14   * - The sun's energy is 1.75, not 0.70. three's `DirectionalLight` energy and
   15   *   Godot's `light_energy` are not the same unit; 0.70 in Godot renders far
   16   *   darker here, and 1.75 is the value that matches the reference desk sample
   17   *   after ACES.
   18   * - The room-side fill (`roomFill`) does not exist in the approved build,
   19   *   which gets its back-wall light from the window. This probe has no window
   20   *   until T1.6, so the fill stands in for it and must be removed when the
   21   *   window lands.
   22   */
   23  
   24  export interface LightSpec {
   25    readonly colour: string;
   26    readonly energy: number;
   27    readonly position: readonly [number, number, number];
   28  }
   29  
   30  export const LIGHTING = {
   31    /** `room.gd:233-234`: ACES at exposure 0.80. */
   32    toneMapping: 'ACESFilmic' as const,
   33    exposure: 0.8,
   34    /**
   35     * `room.gd:247-255`: sun #ffeecb, shadowed, rotation (-38, 168, 0).
   36     *
   37     * The rotation was the approved build's, and it stood the sun outside the
   38     * room's left flank, so nothing about the window was in the light's path.
   39     * The sun now stands outside the back wall on the window's own line, aimed at
   40     * the window's centre (x -1.05, y 1.80, z -3.5), at 30 degrees of elevation -
   41     * direction (0, -0.5, 0.866) - so the light rakes through the opening and the
   42     * mullion cross lands in the patch on the floor and the desk.
   43     */
   44    sun: {
   45      colour: '#ffeecb',
   46      energy: 1.75,
   47      position: [-1.05, 7.8, -13.89] as const,
   48      target: [-1.05, 1.8, -3.5] as const,
   49      shadowMapSize: 2048,
   50      /**
   51       * Ortho half-extent: every surface the sun can reach, not only the shaft's
   52       * footprint. Measured in the shadow camera's own axes, the room needs 5.05
   53       * on the -x side (the right wall and the floor beside it) and 4.71 at the
   54       * top-front corner; 4.5 left both outside, which is a hard edge where
   55       * shadowing stops rather than where the light does. 5.5 covers both and
   56       * still leaves ~5.4 mm per texel at 2048, so a 60 mm mullion reads as a bar.
   57       */
   58      frustum: 5.5,
   59      near: 0.5,
   60      far: 30,
   61      /** Godot `shadow_bias` 0.04 and `shadow_normal_bias` 2.5, in metres. */
   62      bias: -0.0004,
   63      normalBias: 0.02,
   64    } as const,
   65    /** `room.gd:258-262`: cool sky bounce, no shadows. */
   66    sky: { colour: '#dfd4c4', energy: 1.15, position: [-2.0, 5.0, -6.0] } as const,
   67    /** Stand-in for the window until T1.6; not in the approved rig. */
   68    roomFill: { colour: '#ffe9c9', energy: 0.3, position: [-0.5, 2.6, 4.0] } as const,
   69    /** `room.gd:279-283`: cool directional, no shadows. */
   70    cool: { colour: '#a8bcd6', energy: 0.85, position: [-4.0, 2.5, 3.0] } as const,
   71    /** `room.gd:284-288`: warm bounce off the floor. */
   72    bounce: { colour: '#ffc79a', energy: 0.22, position: [0.5, -3.0, 1.5] } as const,
   73    /** `room.gd:264-277`: the two shelf fills, omni in Godot, point here. */
   74    shelfFill: { colour: '#ffd9b0', energy: 1.6, position: [-3.0, 1.5, -1.1], distance: 3.6 } as const,
   75    shelfFillRight: { colour: '#ffd9b0', energy: 1.3, position: [2.6, 1.6, -2.6], distance: 3.2 } as const,
   76    /** Desk-local fill; not in the approved rig, added for the probe's stack. */
   77    tableFill: { colour: '#ffe3bd', energy: 0.55, position: [-1.35, 1.75, -1.05], distance: 3.2 } as const,
   78    /** Low warm ambient so nothing reads near black before the window exists. */
   79    ambient: { colour: '#e8d6b4', energy: 0.3 } as const,
   80    /** No SSAO anywhere in this build; contact AO is baked into quads. */
   81    ssao: false,
   82  } as const;
   83  
   84  export interface LightingRig {
   85    sun: THREE.DirectionalLight;
   86    sky: THREE.DirectionalLight;
   87    roomFill: THREE.DirectionalLight;
   88    cool: THREE.DirectionalLight;
   89    bounce: THREE.DirectionalLight;
   90    shelfFill: THREE.PointLight;
   91    shelfFillRight: THREE.PointLight;
   92    tableFill: THREE.PointLight;
   93    /** The desk lamp: the only shadow-casting point light in the room. */
   94    lamp: THREE.SpotLight;
   95    ambient: THREE.AmbientLight;
   96  }
   97  
   98  /**
   99   * The tone curve and colour pipeline. One place, so the exposure cannot drift
  100   * between the probe and the game, and so a test can assert the shipped value
  101   * rather than a copy of it.
  102   */
  103  export function applyToneMapping(renderer: THREE.WebGLRenderer): void {
  104    renderer.outputColorSpace = THREE.SRGBColorSpace;
  105    renderer.toneMapping = THREE.ACESFilmicToneMapping;
  106    renderer.toneMappingExposure = LIGHTING.exposure;
  107    renderer.shadowMap.enabled = true;
  108    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  109  }
  110  
  111  /** Build the rig and add it to `scene`. */
  112  export function createLightingRig(scene: THREE.Scene): LightingRig {
  113    const sun = new THREE.DirectionalLight(LIGHTING.sun.colour, LIGHTING.sun.energy);
  114    sun.position.set(...LIGHTING.sun.position);
  115    sun.castShadow = true;
  116    sun.shadow.mapSize.set(LIGHTING.sun.shadowMapSize, LIGHTING.sun.shadowMapSize);
  117    sun.shadow.camera.left = -LIGHTING.sun.frustum;
  118    sun.shadow.camera.right = LIGHTING.sun.frustum;
  119    sun.shadow.camera.top = LIGHTING.sun.frustum;
  120    sun.shadow.camera.bottom = -LIGHTING.sun.frustum;
  121    sun.shadow.camera.near = LIGHTING.sun.near;
  122    sun.shadow.camera.far = LIGHTING.sun.far;
  123    sun.shadow.bias = LIGHTING.sun.bias;
  124    sun.shadow.normalBias = LIGHTING.sun.normalBias;
  125    sun.target.position.set(...LIGHTING.sun.target);
  126    sun.name = 'sun';
  127    scene.add(sun);
  128    scene.add(sun.target);
  129  
  130    const directional = (name: string, spec: LightSpec): THREE.DirectionalLight => {
  131      const light = new THREE.DirectionalLight(spec.colour, spec.energy);
  132      light.position.set(...spec.position);
  133      light.name = name;
  134      scene.add(light);
  135      return light;
  136    };
  137  
  138    const point = (name: string, spec: LightSpec & { readonly distance: number }): THREE.PointLight => {
  139      const light = new THREE.PointLight(spec.colour, spec.energy, spec.distance, 2);
  140      light.position.set(...spec.position);
  141      light.name = name;
  142      scene.add(light);
  143      return light;
  144    };
  145  
  146    /**
  147     * The desk lamp as a real light (user's direction, 2026-12-06): the engine
  148     * computes the pool instead of the room painting one. It sits where the shade
  149     * is and points at the desk under it; the cone half-angle is the shade's own
  150     * 0.34 rad, opened to 0.55 so light spills past the rim.
  151     *
  152     * The shadow camera is tight on purpose. With near 0.05 and far 3.0 the map
  153     * returned shadow everywhere and the light contributed nothing at all -
  154     * measured, four desk pixels byte-identical at two energies - and at near
  155     * 0.15 / far 1.2 the pool appears. A lamp 0.37 m above its desk needs no more
  156     * than that.
  157     */
  158    // `distance` 0 on purpose: three's `SpotLightShadow.updateMatrices` sets
  159    // `camera.far = light.distance || camera.far`, so a non-zero distance
  160    // silently overwrites whatever far plane is configured here. With 3.0 the
  161    // far plane was 3.0 and the 1.2 below was never in effect - a pinned number
  162    // the renderer discarded. Zero hands the far plane back to the camera.
  163    const lamp = new THREE.SpotLight('#ffd9a0', 0.6, 0, 0.55, 0.5, 2);
  164    lamp.position.set(-2.765, 1.19, -1.9);
  165    lamp.target.position.set(-2.765, 0.82, -1.9);
  166    lamp.castShadow = true;
  167    lamp.shadow.mapSize.set(1024, 1024);
  168    lamp.shadow.camera.near = 0.15;
  169    lamp.shadow.camera.far = 1.2;
  170    lamp.shadow.bias = -0.0006;
  171    lamp.shadow.normalBias = 0.01;
  172    lamp.name = 'lamp';
  173    scene.add(lamp);
  174    scene.add(lamp.target);
  175    lamp.target.updateMatrixWorld();
  176  
  177    const ambient = new THREE.AmbientLight(LIGHTING.ambient.colour, LIGHTING.ambient.energy);
  178    ambient.name = 'ambient';
  179    scene.add(ambient);
  180  
  181    return {
  182      sun,
  183      sky: directional('sky', LIGHTING.sky),
  184      roomFill: directional('roomFill', LIGHTING.roomFill),
  185      cool: directional('cool', LIGHTING.cool),
  186      bounce: directional('bounce', LIGHTING.bounce),
  187      shelfFill: point('shelfFill', LIGHTING.shelfFill),
  188      shelfFillRight: point('shelfFillRight', LIGHTING.shelfFillRight),
  189      tableFill: point('tableFill', LIGHTING.tableFill),
  190      lamp,
  191      ambient,
  192    };
  193  }
```

## `threejs/src/three/tray.ts` (FULL, 118 lines)

```ts
    1  /**
    2   * T2.5 — the carry tray, as rules. Five slots, loaded in the order the player
    3   * fills them, and a batch drop that files in tray order.
    4   *
    5   * The tray is deliberately model-agnostic: it holds tape ids and asks two
    6   * questions of the caller — may this tape enter, and may this tape file. That
    7   * keeps the defect rule (OQ-3: every defect blocks filing) in the model, where
    8   * it belongs, and lets the tray be tested without a board.
    9   *
   10   * Rules from `spec.md` US4:
   11   *  - five slots; a double-click loads the first free slot;
   12   *  - a full tray keeps the tape where it is, with the hint and the invalid sound;
   13   *  - damaged tapes may sit in the tray and cannot file until repaired;
   14   *  - a header drop on a row files what fits, in tray order, and the rest stay;
   15   *  - a drop anywhere else cancels and files nothing.
   16   */
   17  
   18  export const TRAY_SLOTS = 5;
   19  
   20  export interface TrayState {
   21    /** Tape ids by slot, `null` for an empty slot. Length is always TRAY_SLOTS. */
   22    slots: Array<number | null>;
   23  }
   24  
   25  export const emptyTray = (): TrayState => ({ slots: Array.from({ length: TRAY_SLOTS }, () => null) });
   26  
   27  export const trayCount = (tray: TrayState): number => tray.slots.filter((id) => id !== null).length;
   28  
   29  export const trayIsFull = (tray: TrayState): boolean => trayCount(tray) >= TRAY_SLOTS;
   30  
   31  export const firstFreeSlot = (tray: TrayState): number => tray.slots.findIndex((id) => id === null);
   32  
   33  /** Tape ids in the order they were loaded, which is the order a batch files. */
   34  export const trayOrder = (tray: TrayState): number[] =>
   35    tray.slots.filter((id): id is number => id !== null);
   36  
   37  export interface LoadResult {
   38    tray: TrayState;
   39    /**
   40     * 'loaded', 'full' (no slot free), 'already' (it is in the tray), or
   41     * 'refused' (the caller's gate says this is not a tape that may be carried).
   42     */
   43    outcome: 'loaded' | 'full' | 'already' | 'refused';
   44    slot: number | null;
   45  }
   46  
   47  /**
   48   * Load one tape into the first free slot. A full tray is a refusal, not a
   49   * queue: the tape stays where the player double-clicked it.
   50   */
   51  export function loadTape(
   52    tray: TrayState,
   53    tapeId: number,
   54    mayEnter: (tapeId: number) => boolean = () => true,
   55  ): LoadResult {
   56    // The entry gate is a rule, not a convention: an id that is not a tape in
   57    // play never enters the tray, whatever the caller passes.
   58    if (!mayEnter(tapeId)) return { tray, outcome: 'refused', slot: null };
   59    if (tray.slots.includes(tapeId)) {
   60      return { tray, outcome: 'already', slot: tray.slots.indexOf(tapeId) };
   61    }
   62    if (trayIsFull(tray)) return { tray, outcome: 'full', slot: null };
   63    const slot = firstFreeSlot(tray);
   64    const slots = tray.slots.slice();
   65    slots[slot] = tapeId;
   66    return { tray: { slots }, outcome: 'loaded', slot };
   67  }
   68  
   69  /** Take one tape out, by slot or by id. Emptying a slot leaves the order intact. */
   70  export function unloadTape(tray: TrayState, which: { slot: number } | { tapeId: number }): { tray: TrayState; tapeId: number | null } {
   71    const slot = 'slot' in which ? which.slot : tray.slots.indexOf(which.tapeId);
   72    if (slot < 0 || slot >= TRAY_SLOTS) return { tray, tapeId: null };
   73    const tapeId = tray.slots[slot];
   74    if (tapeId === null) return { tray, tapeId: null };
   75    const slots = tray.slots.slice();
   76    slots[slot] = null;
   77    return { tray: { slots }, tapeId };
   78  }
   79  
   80  export interface BatchTarget {
   81    /** Free slots in the target row, in the order they would be filled. */
   82    free: number;
   83    /** May this tape file here? A blocking defect says no, and it stays. */
   84    canFile: (tapeId: number) => boolean;
   85  }
   86  
   87  export interface BatchResult {
   88    /** Tape ids that filed, in tray order. */
   89    filed: number[];
   90    /** Tape ids that stayed, in tray order. */
   91    stayed: number[];
   92    /** Slots the batch consumed. */
   93    used: number;
   94    tray: TrayState;
   95  }
   96  
   97  /**
   98   * Header drop. Files what fits, in tray order, and leaves the rest exactly where
   99   * they were. A blocked tape is skipped, not a stopper: the tapes behind it in
  100   * the tray still file if the row has room, which is what "tray tapes without
  101   * blocking defects file ... until the row is full" says.
  102   */
  103  export function batchFile(tray: TrayState, target: BatchTarget): BatchResult {
  104    const order = trayOrder(tray);
  105    const filed: number[] = [];
  106    const stayed: number[] = [];
  107    let free = Math.max(0, target.free);
  108    for (const tapeId of order) {
  109      if (free > 0 && target.canFile(tapeId)) {
  110        filed.push(tapeId);
  111        free -= 1;
  112      } else {
  113        stayed.push(tapeId);
  114      }
  115    }
  116    const slots = tray.slots.map((id) => (id !== null && filed.includes(id) ? null : id));
  117    return { filed, stayed, used: filed.length, tray: { slots } };
  118  }
```

## `threejs/src/three/cameras.ts` (FULL, 68 lines)

```ts
    1  import * as THREE from 'three';
    2  import { DIAGNOSTIC_CAMERAS, STATIONS, type CameraPreset } from './layout';
    3  
    4  /**
    5   * Camera presets: the six approved diagnostic shots and the four player
    6   * stations, applied through one function so a preset cannot drift between the
    7   * probe, the debug surface and the game.
    8   *
    9   * The transforms themselves live in `layout.ts`, which is the only placement
   10   * source in this build. This module is the behaviour, not a second copy of the
   11   * numbers.
   12   */
   13  
   14  export { STATIONS };
   15  export type { CameraPreset };
   16  
   17  /** The six approved shots, `room.gd:1204-1212`, used verbatim. */
   18  export const PRESETS: readonly CameraPreset[] = DIAGNOSTIC_CAMERAS;
   19  
   20  export const PRESET_NAMES = PRESETS.map((preset) => preset.name) as readonly string[];
   21  
   22  /**
   23   * Who is writing the camera this frame (T3.1b).
   24   *
   25   * `'preset'` is a diagnostic camera: it frames a shot, it is not a body, and it
   26   * is what the page boots into so the approved frames are unaffected. `'player'`
   27   * is the walker's eye, which owns position and rotation every frame while it is
   28   * the mode. The switch is explicit: `setCamera` makes it `'preset'`, and asking
   29   * for `'player'` hands the camera back to the walker, which snaps to the eye on
   30   * the next frame.
   31   */
   32  export type CameraMode = 'player' | 'preset';
   33  
   34  export interface CameraModeState {
   35    mode(): CameraMode;
   36    set(next: CameraMode): void;
   37  }
   38  
   39  export const createCameraMode = (initial: CameraMode = 'preset'): CameraModeState => {
   40    let mode: CameraMode = initial;
   41    return { mode: () => mode, set: (next) => { mode = next; } };
   42  };
   43  
   44  export function presetByName(name: string): CameraPreset {
   45    const preset = PRESETS.find((entry) => entry.name === name);
   46    if (!preset) {
   47      throw new Error(`unknown camera preset "${name}"; known: ${PRESET_NAMES.join(', ')}`);
   48    }
   49    return preset;
   50  }
   51  
   52  /**
   53   * Point a camera at a preset and update its projection. Both matrices are
   54   * updated immediately: a caller that reads `camera.matrixWorld` right after
   55   * this must see the new pose, not the previous frame's.
   56   */
   57  export function applyPreset(camera: THREE.PerspectiveCamera, preset: CameraPreset | string): void {
   58    const resolved = typeof preset === 'string' ? presetByName(preset) : preset;
   59    camera.position.set(...resolved.position);
   60    camera.fov = resolved.fov;
   61    camera.up.set(0, 1, 0);
   62    camera.lookAt(new THREE.Vector3(...resolved.lookAt));
   63    camera.updateProjectionMatrix();
   64    camera.updateMatrixWorld(true);
   65  }
   66  
   67  /** Station names are the player-facing cameras (plan §8). */
   68  export const STATION_NAMES = Object.keys(STATIONS) as readonly (keyof typeof STATIONS)[];
```

## `threejs/src/three/room.ts` (SKELETON, 1955 lines)

```ts
   46  export const ROOM_COLOURS = {
   80  export const ROOM_DIMS = {
  114  type SurfaceId = (typeof SURFACES)[number]['id'];
  116  const SURFACE_BY_ID = new Map<string, (typeof SURFACES)[number]>(SURFACES.map((entry) => [entry.id, entry]));
  118  function surface(id: SurfaceId) {
  124  // --------------------------------------------------------------- textures
  131  function dataTexture(size: number, pixel: (x: number, y: number) => [number, number, number]): THREE.DataTexture {
  154  function hexToRgb(hex: string): [number, number, number] {
  159  const clamp255 = (value: number): number => Math.max(0, Math.min(255, Math.round(value)));
  162  export function woodGrainTexture(base = ROOM_COLOURS.wood, dark = ROOM_COLOURS.woodGrain, seed = 7): THREE.DataTexture {
  203  export function floorBoardTexture(base = ROOM_COLOURS.floor, seed = 11): THREE.DataTexture {
  237  export function plasterTexture(base = ROOM_COLOURS.wall, seed = 23): THREE.DataTexture {
  260  export function sunsetTexture(): THREE.DataTexture {
  291  export function texturedToon(map: THREE.Texture, color = '#ffffff'): THREE.MeshToonMaterial {
  301  function unlitMaterial(map: THREE.Texture, color = '#ffffff'): THREE.MeshBasicMaterial {
  312  // --------------------------------------------------------------- helpers
  314  interface Built {
  321  class Builder {
  452  // --------------------------------------------------------------- props
  454  export type PropMount = 'surface' | 'stack' | 'wall-back' | 'wall-left' | 'wall-right' | 'ceiling';
  456  export interface PropRecord {
  472  export const PROP_IDS = [
  490  // --------------------------------------------------------------- room shell
  492  export interface RoomOptions {
  499  export interface RoomBuild {
  510  export function buildRoom(options: RoomOptions = {}): THREE.Group {
  657  // --------------------------------------------------------------- decor bays
  665  export function buildDecorBays(): THREE.Group {
  697  const RIGHT_DECOR_X = 3.66;
  699  // --------------------------------------------------------------- side tables
  706  export function buildSideTables(): THREE.Group {
  732  // --------------------------------------------------------------- the row tabs
  750  export function buildRowTabs(): { group: THREE.Group; tabs: THREE.Object3D[] } {
  775  // --------------------------------------------------------- the skills' props
  778  export interface OwnedSkills {
  789  export const hasSkillSurface = (id: string): boolean =>
  792  const skillSurface = (id: SkillSurfaceId) => {
  810  export function buildSkillProps(owned: OwnedSkills): THREE.Group {
  889  // --------------------------------------------------------------- desk
  895  export function buildDesk(): THREE.Group {
  931  // --------------------------------------------------------------- shelves
  933  interface UnitExtent {
  947  function unitExtent(wall: 'right' | 'back'): UnitExtent {
  973  export function buildShelfBoards(): THREE.InstancedMesh {
  998  export function buildShelves(): { group: THREE.Group; surfaces: Map<string, THREE.Box3> } {
 1068  export const ROW_TAG = { width: 0.03, height: 0.058125, gapBeforeRow: 0.016 } as const;
 1071  export function buildRowLabels(atlas: THREE.Texture, matchLabels = false): THREE.InstancedMesh {
 1103  // --------------------------------------------------------------- bench
 1106  export function buildBench(): { group: THREE.Group; surfaces: Map<string, THREE.Box3> } {
 1162  // --------------------------------------------------------------- props
 1164  // --------------------------------------------------------------- plants
 1172  export type LeafOutline = (u: number, side: -1 | 1) => number;
 1179  export const MONSTERA_LEAF: LeafOutline = (u, side) => {
 1191  export interface LeafShape {
 1212  export function leafGeometry(outline: LeafOutline, shape: LeafShape): THREE.BufferGeometry {
 1259  function potGeometry(): THREE.BufferGeometry[] {
 1272  export const FIDDLE_LEAF: LeafOutline = (u, side) => {
 1284  export const SNAKE_LEAF: LeafOutline = (u, side) => {
 1291  function plantGroup(b: Builder, id: string, at: readonly [number, number, number]): THREE.Group {
 1299  function addMerged(
 1321  function fiddlePlant(
 1384  function snakePlant(
 1446  function pottedPlant(
 1530  export function buildProps(surfaces: Map<string, THREE.Box3>, includeDesk = true): { group: THREE.Group; props: PropRecord[] } {
 1799  // --------------------------------------------------------------- assembly
 1805  export function buildRoomScene(options: RoomOptions & { atlas?: THREE.Texture } = {}): RoomBuild {
 1886  export function rowChannels(): { row: Row; box: THREE.Box3 }[] {
 1906  export function loadClockArt(root: THREE.Object3D, url = '/room/clock_numerals.png'): Promise<void> {
 1935  export function loadPosterArt(root: THREE.Object3D, url = '/room/poster_cassette.jpg'): Promise<void> {
```

## `threejs/src/three/cassettes.ts` (SKELETON, 485 lines)

```ts
   44  export type TapePose = 'loose' | 'seated' | 'tray' | 'held' | 'repair';
   46  export interface Vec3 {
   57  const FLAT = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);
   58  const HELD_TILT = new THREE.Matrix4().makeRotationX(-0.21);
   59  const REPAIR_TURN = new THREE.Matrix4().makeRotationY(Math.PI / 2);
   62  const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
   64  const BASIS: Record<TapePose, THREE.Matrix4> = {
   77  export function poseFor(pose: TapePose, at: Vec3, yaw = 0): THREE.Matrix4 {
   86  export function tapeGeometry(): THREE.BoxGeometry {
   90  export interface CassettePoolOptions {
  103  interface FormatPools {
  116  export class CassettePools {
```

## `threejs/src/three/materials.ts` (SKELETON, 341 lines)

```ts
   16  export const SHELL = [
   22  export const GAME_COLORS = [0, 1, 2, 3, 4, 5, 6, 7] as const;
   25  export const KRAFT = '#d9c39a';
   27  export const INK = {
   41  export function shellColor(group: number): THREE.Color {
   52  export function shellForColorId(colorId: number): THREE.Color {
   57  const GRADIENT = (() => {
   67  export interface ToonOptions {
   89  export function toonMaterial(options: ToonOptions): THREE.MeshToonMaterial {
  105  export const SYMBOLS: Record<number, (ctx: CanvasRenderingContext2D, s: number) => void> = {
  145  export const ATLAS_COLS = 8;
  146  export const ATLAS_ROWS = 4;
  153  export function buildAtlas(matchLabels = false): THREE.CanvasTexture {
  210  export function loadAtlas(url = '/label-atlas.png'): Promise<THREE.Texture> {
  230  export function labelCellOffset(group: number): [number, number] {
  242  export function labelMaterial(atlas: THREE.Texture, preservePrint = false): THREE.ShaderMaterial {
  268  function displayColour(hex: string): THREE.Color {
  285  export function printedArtMaterial(hex: string, side: THREE.Side = THREE.FrontSide): THREE.ShaderMaterial {
  314  export function translucentShellMaterial(): THREE.MeshToonMaterial {
  338  export function tapeShellColor(format: string, group: number): THREE.Color {
```

## `threejs/src/three/tape-physics.ts` (SKELETON, 319 lines)

```ts
    5  const STEP = 1 / 120;
    6  const OPENING_STEP = 1 / 60;
    7  const GRAVITY = -9.81;
    8  const WAKE_DISTANCE = 0.14;
    9  const SUPPORT_IMPULSE = 0.012;
   10  const IMPACT_THRESHOLD = SUPPORT_IMPULSE;
   11  const MIN_STRIKE_SPEED = 0.1;
   22  const MIN_COLLIDER_THICKNESS = 0.012;
   24  type ImpactSound = 'tape-clack' | 'tape-impact';
   25  type BodyEntry = {
   35  export async function createTapePhysics(boxes: readonly Box[], dimensions: RAPIER.Vector) {
```

## `threejs/src/three/tape-art.ts` (SKELETON, 287 lines)

```ts
   31  export interface TapeArt {
   46  interface Part {
   54  function boxPart(
   67  function cylinderPart(
   82  function mergeParts(parts: readonly Part[], withBlock: boolean): THREE.BufferGeometry {
  121  function faceQuad(uLength: number, vLength: number, x: number, y: number, z: number): Part {
  131  function spineQuad(uLength: number, vLength: number, x: number, side: 1 | -1): Part {
  140  function shellParts(format: Format): Part[] {
  167  function decalParts(format: Format): Part[] {
  190  function reelParts(format: Format): Part[] {
  208  function hubParts(format: Format): Part[] {
  234  export function buildTapeArt(format: Format): TapeArt {
  262  export function disposeTapeArt(art: TapeArt): void {
  282  export const TAPE_TRIANGLE_BUDGET = 320;
  283  export const TRANSLUCENT_TRIANGLE_BUDGET = 700;
  285  export function triangleBudgetFor(format: Format): number {
```

## `threejs/src/three/decals.ts` (SKELETON, 417 lines)

```ts
   33  export interface AtlasBlock {
   42  export interface AtlasLayout {
   50  const CELL_W = 192;
   51  const COLS = 8;
   52  const ROWS = 4;
   59  export function atlasLayout(format: Format): AtlasLayout {
   70  export function cellOf(group: number): { col: number; row: number } {
   75  export function cellRect(block: AtlasBlock, group: number): { x: number; y: number; w: number; h: number } {
   90  export function cellUv(layout: AtlasLayout, block: AtlasBlock, group: number): [number, number] {
   95  export function decalOffsets(layout: AtlasLayout, group: number): { face: [number, number]; spine: [number, number] } {
  100  export function groupNumber(group: number): string {
  104  const colourOf = (colorId: number): string => SHELL[GAME_COLORS[colorId % GAME_COLORS.length]];
  106  type Ctx = CanvasRenderingContext2D;
  107  type Rect = { x: number; y: number; w: number; h: number };
  109  function fill(ctx: Ctx, x: number, y: number, w: number, h: number, colour: string): void {
  114  function stroke(ctx: Ctx, x: number, y: number, w: number, h: number, colour: string, width: number): void {
  120  function circle(ctx: Ctx, cx: number, cy: number, r: number, colour: string): void {
  127  function symbol(ctx: Ctx, symbolId: number, cx: number, cy: number, size: number, colour: string): void {
  135  function text(
  157  function windowArt(ctx: Ctx, x: number, y: number, w: number, h: number, colour: string): void {
  181  function bridge(ctx: Ctx, x: number, y: number, w: number, h: number, colour: string): void {
  191  function screws(ctx: Ctx, r: Rect, size: number): void {
  208  function drawStandardFace(ctx: Ctx, r: Rect, colour: string, symbolId: number, number: string): void {
  224  function drawMicroFace(ctx: Ctx, r: Rect, colour: string, symbolId: number, number: string): void {
  245  function drawDoubleFace(ctx: Ctx, r: Rect, colour: string, symbolId: number, number: string): void {
  268  function drawTransparentStrip(ctx: Ctx, r: Rect, colour: string, symbolId: number, number: string): void {
  281  function drawSlipcaseFace(ctx: Ctx, r: Rect, colour: string, symbolId: number, number: string): void {
  309  const FACE_PAINTERS: Record<
  326  function drawSpine(ctx: Ctx, r: Rect, colour: string, symbolId: number): void {
  337  export function drawDecals(ctx: Ctx, format: Format, layout: AtlasLayout): void {
  348  export interface DecalAtlas {
  354  export function buildDecalAtlas(format: Format): DecalAtlas {
  385  export function decalMaterial(atlas: THREE.Texture, layout: AtlasLayout): THREE.ShaderMaterial {
```

## `threejs/src/three/factory-view.ts` (SKELETON, 664 lines)

```ts
   33  export type FactoryView = 'sheet' | 'sheetb' | 'flat' | 'macro';
   35  export interface FaceStat {
   47  export interface SilhouettePair {
   53  const STAGE_BACKDROP = '#e8d6b4';
   54  const TABLE_TOP = 0.94;
   56  const SHEET_TILT = 0.45;
   57  const VIEWS: readonly FactoryView[] = ['sheet', 'sheetb', 'flat', 'macro'];
   59  export interface FactoryHandle {
   76  export function bootFactory(container: HTMLElement): FactoryHandle {
  614  function thresholdMask(pixels: Uint8Array, size: number, out: number): number[] {
  631  function sampleRect(
```

## `threejs/src/three/bench-view.ts` (SKELETON, 119 lines)

```ts
   19  const STATION_SPAN = 0.34;
   21  export interface RepairStation {
   38  export function buildRepairStation(top: THREE.Box3): RepairStation {
  117  export function applyBenchView(station: RepairStation, view: { crankAngle: number }): void {
```

## `threejs/src/three/ink.ts` (SKELETON, 356 lines)

```ts
    4  export interface InkOptions {
   23  function displayColor(hex: string): THREE.Color {
   33  const VERTEX = /* glsl */ `
   61  export class InkPass {
```

## `threejs/src/three/hud.ts` (SKELETON, 216 lines)

```ts
   13  export type MilestoneKind = 'row' | 'combo' | 'cabinet' | 'job';
   15  export interface Hud {
   58  export interface BannerEntry {
   63  export interface HudOptions {
   70  export function installHud(container: HTMLElement, options: HudOptions = {}): Hud {
```

## `threejs/src/three/input.ts` (SKELETON, 320 lines)

```ts
   14  export type Mode = 'walk-free' | 'walk-locked' | 'drag' | 'bench';
   16  export interface InputState {
   28  export interface InputEvent {
   52  export type Effect =
   66  export interface Transition {
   71  export interface MatrixRow {
   82  export const INPUT_MATRIX: readonly MatrixRow[] = [
  109  export const PITCH_CLAMP = 1.2;
  111  export const initialInput = (): InputState => ({
  123  export function reduce(state: InputState, event: InputEvent): Transition {
  236  export function clampPitch(pitch: number): number {
  240  export interface InputOptions {
  247  export interface Input {
  255  export function installInput(options: InputOptions): Input {
```

## `threejs/src/three/interaction.ts` (SKELETON, 1125 lines)

```ts
   18  export interface SkillSurfaceBox {
   34  export function surfaceTopUnder(
   47  export function surfaceUnder(
   91  export interface TapeProxy {
   98  export interface Pick {
  105  export const HOVER = {
  112  export function proxiesFromInstances(
  153  export function pickTopmost(ray: THREE.Ray, proxies: readonly TapeProxy[]): Pick | null {
  168  export function nudgeOffset(progress: number): { lift: number; scale: number } {
  174  export function hoverProgress(elapsedMs: number): number {
  179  export interface InteractionOptions {
  266  type SlotDrop = DropResult & { kind: 'slot'; row: number; slot: number; tape: number };
  267  const PLAYER_HOLD_DISTANCE = 0.75;
  268  const PICKUP_DURATION_MS = 145;
  269  const WALL_CLEARANCE = Math.hypot(TAPE_D, TAPE_H, TAPE_W) / 2 + 0.005;
  271  export interface DropResult {
  292  export interface DragState {
  331  export interface Interaction {
  372  export function installInteraction(options: InteractionOptions): Interaction {
  407    // ------------------------------------------------------------------ T2.3
  447    // ------------------------------------------------------------- T2.5 tray
```

## `threejs/src/main.ts` (SKELETON, 139 lines)

```ts
   17  export function boot(): void {
  107  const params = new URLSearchParams(window.location.search);
```

## `threejs/src/three/player.ts` (SKELETON, 206 lines)

```ts
   21  export interface Collider {
   30  export interface Move {
   37  export interface Walker {
   66  export function roomColliders(): Collider[] {
   76  const clamp = (value: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, value));
   78  export function createWalker(options: {
```