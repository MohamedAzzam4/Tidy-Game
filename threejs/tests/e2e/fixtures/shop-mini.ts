
/**
 * P03c — the shop-mini fixture.
 *
 * A legal, deterministic shop small enough that a whole run fits in one browser
 * test: two standard cabinets, four rows, twenty tapes, two label groups. It is
 * built from the same `deriveCabinet` and `createShopJob` the game uses, so what
 * the fixture proves about unlocks and completion is what the real job does at
 * 200 rows, not a shortcut.
 *
 * It is a test artefact and it stays one. `main.ts` accepts it only under
 * `import.meta.env.DEV`, only on loopback, only with `?fixture=shop-mini`, and
 * only when the page's own init script has put it on `window.__SHOP_FIXTURE__`.
 * It also gets its own storage key, so a fixture run can never write over a real
 * profile, and no preview control can grant a live player progress (plan §589).
 */

/**
 * The two cabinets, in campaign order, derived by the page from these specs.
 *
 * A standard cabinet at this size is two rows of five slots, so two of them are
 * four rows and twenty tapes: small enough that a whole run, including both
 * unlocks and completion, fits in one browser test. The box is the room's own
 * footprint, so the fixture stands where a real cabinet stands.
 */
export const SHOP_MINI_SPECS = [
  {
    id: 'standard-2',
    format: 'standard' as const,
    box: { min: { x: -2.83, y: 0, z: -3.1 }, max: { x: -2.47, y: 1.04, z: -2.7 } },
    facing: '+z' as const,
    cupboard: 0.8,
    kind: 'cubby' as const,
    compartments: 2,
    shelfHeight: 0.2,
  },
  {
    id: 'standard',
    format: 'standard' as const,
    box: { min: { x: -2.47, y: 0, z: -3.1 }, max: { x: -2.11, y: 1.04, z: -2.7 } },
    facing: '+z' as const,
    cupboard: 0.8,
    kind: 'cubby' as const,
    compartments: 2,
    shelfHeight: 0.2,
  },
];

export const SHOP_MINI_SEED = 424242;
export const SHOP_MINI_SIZE = 150;
/** Its own key: a fixture run can never touch a real profile. */
export const SHOP_MINI_SAVE_KEY = 'tidy-tapes-3d-shop-fixture-v3';


// The page builds the job and the record, not this file. `cabinets.ts` imports
// the layout JSON, which the test runner's own Node loader will not take, so the
// fixture ships plain data: the cabinet specs and the seed. The page derives the
// cabinets, creates the job and hashes the record with the same functions the
// real route uses, which is also what keeps the fixture legal.

/** What the init script hands the page: a description, and nothing that grants progress. */
export interface ShopMiniFixture {
  specs: typeof SHOP_MINI_SPECS;
  seed: number;
  sizePercent: number;
}

export const shopMiniFixture = (): ShopMiniFixture => ({
  specs: SHOP_MINI_SPECS,
  seed: SHOP_MINI_SEED,
  sizePercent: SHOP_MINI_SIZE,
});

/**
 * The init script, as a string, for `page.addInitScript`. It is JSON rather than
 * a function so the fixture is the same data in every browser and nothing in the
 * page has to know how it was made.
 */
export const shopMiniInitScript = (): string => `window.__SHOP_FIXTURE__ = ${JSON.stringify(shopMiniFixture())};`;
