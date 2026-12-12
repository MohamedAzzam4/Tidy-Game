import { describe, expect, it } from 'vitest';
import { SAVE_VERSION_V2, loadV2, trayOrder, type SaveV2 } from '../../src/game/save-v2';

const surfaces = ['floor', 'table-1', 'table-2', 'cart', 'tray-2'];

const base = (over: Partial<SaveV2> = {}): SaveV2 => ({
  version: SAVE_VERSION_V2,
  activeFormats: ['standard', 'transparent', 'double_wide'],
  tapes: [],
  stacks: [],
  skills: { tray: true },
  milestones: { rows: [], combos: [], cabinets: [], job: false },
  achievements: [],
  camera: { x: 0, y: 1.62, z: 4.3, yaw: 0, pitch: 0 },
  ...over,
});

describe('save v2', () => {
  it('rejects a v1 file with the message the game already shows, and says nothing else', () => {
    const result = loadV2({ version: 1, tapes: [], rows: 64 }, surfaces);
    expect(result.status).toBe('rejected');
    if (result.status === 'rejected') expect(result.problems).toEqual(['unknown save version 1']);
  });

  it('round-trips the active set, the tray order and the stacks', () => {
    const save = base({
      tapes: [
        { id: 0, format: 'standard', group: 0, slot: 0, home: 'cabinet', pose: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 } },
        { id: 2048, format: 'standard', group: 0, slot: 1, home: 'tray', traySlot: 2, pose: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 } },
        { id: 2049, format: 'standard', group: 0, slot: 2, home: 'tray', traySlot: 0, pose: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 } },
      ],
      stacks: [{ surfaceId: 'table-1', layers: [[0], [2048]] }],
    });
    const result = loadV2(JSON.parse(JSON.stringify(save)), surfaces);
    expect(result.status).toBe('loaded');
    if (result.status !== 'loaded') return;
    expect(result.save.activeFormats).toEqual(['standard', 'transparent', 'double_wide']);
    // The tray files in its own order, not in the order the tapes were written.
    expect(trayOrder(result.save)).toEqual([2049, 2048]);
    expect(result.save.stacks).toEqual([{ surfaceId: 'table-1', layers: [[0], [2048]] }]);
  });

  it('returns a tape to its cabinet when its surface no longer exists', () => {
    const save = base({
      tapes: [
        { id: 7, format: 'micro', group: 1, slot: 3, home: 'surface', surfaceId: 'side-right', pose: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 } },
      ],
    });
    const result = loadV2(save, surfaces);
    expect(result.status).toBe('loaded');
    if (result.status !== 'loaded') return;
    expect(result.save.tapes[0].home).toBe('cabinet');
    expect(result.save.tapes[0].surfaceId).toBeUndefined();
  });

  it('drops a stack whose surface is gone, and keeps the rest', () => {
    const save = base({
      stacks: [
        { surfaceId: 'side-right', layers: [[1]] },
        { surfaceId: 'table-2', layers: [[2]] },
      ],
    });
    const result = loadV2(save, surfaces);
    expect(result.status).toBe('loaded');
    if (result.status !== 'loaded') return;
    expect(result.save.stacks).toEqual([{ surfaceId: 'table-2', layers: [[2]] }]);
  });

  it('refuses a tray tape with no slot, because the tray order would be lost', () => {
    const save = base({
      tapes: [
        { id: 9, format: 'standard', group: 2, slot: 0, home: 'tray', pose: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 } },
      ],
    });
    const result = loadV2(save, surfaces);
    expect(result.status).toBe('rejected');
  });
});
