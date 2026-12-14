import { describe, expect, it } from 'vitest';
import { ACHIEVEMENT_IDS } from '../../src/game/achievements';
import { EMPTY_SHOP_FACTS, SHOP_ACHIEVEMENTS, earnedShopAchievements, type ShopFacts } from '../../src/game/shop-achievements';

/**
 * P02c — the badges, adapted to a shop whose rows are not eight slots on two
 * walls. Each case below is one of the plan's adaptations, and the first test
 * is the one that keeps this list honest: the ids and their order are the save's.
 */
const facts = (patch: Partial<ShopFacts> = {}): ShopFacts => ({ ...EMPTY_SHOP_FACTS, ...patch });
const earned = (patch: Partial<ShopFacts>) => earnedShopAchievements(facts(patch));

describe('the shop badges (P02c)', () => {
  it('carries the room catalogue\'s ids, in its order', () => {
    expect(SHOP_ACHIEVEMENTS.map((entry) => entry.id)).toEqual([...ACHIEVEMENT_IDS]);
    expect(SHOP_ACHIEVEMENTS.find((entry) => entry.id === 'two-walls')?.name).toBe('Two Cabinets');
  });

  it('earns nothing on an untouched shop', () => {
    expect(earned({})).toEqual([]);
  });

  it('By Hand wants the row at its own length, One Trip five or the whole row', () => {
    expect(earned({ handFiledRows: ['c0/0'] })).toContain('by-hand');
    expect(earned({ carryLoads: [{ rowKey: 'c0/0', matching: 5, rowSlots: 24 }] })).toContain('one-trip');
    expect(earned({ carryLoads: [{ rowKey: 'c0/0', matching: 4, rowSlots: 24 }] })).not.toContain('one-trip');
    // A four-slot row is done by its whole length, not by five.
    expect(earned({ carryLoads: [{ rowKey: 'c0/0', matching: 4, rowSlots: 4 }] })).toContain('one-trip');
    expect(earned({ carryLoads: [{ rowKey: 'c0/0', matching: 3, rowSlots: 4 }] })).not.toContain('one-trip');
  });

  it('One Stack wants four from one stack, or the whole row when it is shorter', () => {
    expect(earned({ stackRows: [{ rowKey: 'c0/0', fromOneStack: 4, rowSlots: 24 }] })).toContain('one-stack');
    expect(earned({ stackRows: [{ rowKey: 'c0/0', fromOneStack: 3, rowSlots: 24 }] })).not.toContain('one-stack');
    expect(earned({ stackRows: [{ rowKey: 'c0/0', fromOneStack: 3, rowSlots: 3 }] })).toContain('one-stack');
  });

  it('Two Cabinets needs two distinct cabinets, Top and Bottom one cabinet\'s two ends', () => {
    expect(earned({ cabinetsTouched: ['c0', 'c0'] })).not.toContain('two-walls');
    expect(earned({ cabinetsTouched: ['c0', 'c1'] })).toContain('two-walls');
    const split = new Map([
      ['c0', { top: true, bottom: false }],
      ['c1', { top: false, bottom: true }],
    ]);
    expect(earned({ cabinetExtremes: split })).not.toContain('top-and-bottom');
    const one = new Map([['c0', { top: true, bottom: true }]]);
    expect(earned({ cabinetExtremes: one })).toContain('top-and-bottom');
  });

  it('Clear Floor needs the last delivery, a real removal and an empty floor', () => {
    expect(earned({ floor: { lastDeliveryIssued: false, removed: 1, rootedRemaining: 0 } })).not.toContain('clear-floor');
    expect(earned({ floor: { lastDeliveryIssued: true, removed: 0, rootedRemaining: 0 } })).not.toContain('clear-floor');
    expect(earned({ floor: { lastDeliveryIssued: true, removed: 2, rootedRemaining: 1 } })).not.toContain('clear-floor');
    expect(earned({ floor: { lastDeliveryIssued: true, removed: 1, rootedRemaining: 0 } })).toContain('clear-floor');
  });

  it('Clean Finish is denied by any misfile, ever', () => {
    expect(earned({ jobComplete: true })).toEqual(expect.arrayContaining(['full-house', 'clean-finish']));
    expect(earned({ jobComplete: true, everMisfiled: true })).toContain('full-house');
    expect(earned({ jobComplete: true, everMisfiled: true })).not.toContain('clean-finish');
  });
});
