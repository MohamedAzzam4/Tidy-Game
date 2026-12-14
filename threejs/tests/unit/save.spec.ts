import { describe, expect, it } from 'vitest';
import {
  LEGACY_SENSITIVITY_KEY,
  LEGACY_VOLUME_PREFIX,
  REJECTED_KEY,
  SAVE_KEY,
  SAVE_VERSION,
  bootOptionsFrom,
  capacityFor,
  defaultSettings,
  emptyRun,
  freshSave,
  inspectSave,
  probeStorage,
  parseSave,
  readLegacySettings,
  recordOnly,
  removeLegacySettings,
  validateSave,
  writeSaveTo,
  type SaveFile,
  type SaveStorage,
  type SavedRun,
  type SavedTape,
} from '../../src/game/save';
import { TAPES_TOTAL } from '../../src/game/constants';
import { ROWS, SLOTS_PER_ROW, TAPE_SIZE } from '../../src/three/layout';
import { TRAY_SLOTS } from '../../src/three/tray';
import { spoolsBalance, spoolsSpent } from '../../src/game/skills';

/**
 * T-SAVE (T4.1a): the save file's shape and its rules.
 *
 * The rules are the point. A file this code accepts is one the shell will act
 * on, so every rejection here is a board the player never has to see: a tray
 * that disagrees with the capacity, a slot holding two tapes, a support chain
 * that loops, a pose that is not a rotation. What no test here can check is
 * whether a restored pose is inside a table or under the floor — that needs the
 * room's collider set, and it is a visual pass on the user's machine.
 */

const CONTEXT = { tapeSizePercent: 150 };

const looseTape = (id: number): SavedTape => ({
  id,
  state: 'loose',
  row: null,
  slot: null,
  defect: null,
  repaired: false,
  pose: [0, 0.1, 0, 0, 0, 0, 1],
  supportId: null,
  surfaceId: 'floor-centre',
});

const fullRun = (capacity: number): SavedRun => ({
  ...emptyRun(capacity),
  tapes: Array.from({ length: TAPES_TOTAL }, (_, id) => looseTape(id)),
});

const makeSave = (patch: Partial<SaveFile> = {}): SaveFile => ({
  ...freshSave(7, true, CONTEXT.tapeSizePercent),
  run: fullRun(capacityFor({})),
  ...patch,
});

const fakeStorage = (): SaveStorage & { dump: Map<string, string> } => {
  const dump = new Map<string, string>();
  return {
    dump,
    getItem: (key) => dump.get(key) ?? null,
    setItem: (key, value) => {
      dump.set(key, value);
    },
    removeItem: (key) => {
      dump.delete(key);
    },
  };
};

const problemsFor = (save: unknown): string[] => validateSave(save, CONTEXT);

describe('the save round-trips and a fresh one is valid', () => {
  it('accepts the save a fresh boot writes', () => {
    expect(problemsFor(makeSave())).toEqual([]);
  });

  it('round-trips through JSON without losing or inventing a field', () => {
    const save = makeSave();
    const parsed = parseSave(JSON.stringify(save), CONTEXT);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.save).toEqual(save);
  });

  it('stores a seated tape by row and slot, and a loose one by pose', () => {
    const save = makeSave();
    const row = ROWS[0];
    const seated = save.run.tapes.find((tape) => tape.id === 0)!;
    seated.state = 'shelved';
    seated.row = row.index;
    seated.slot = 0;
    seated.pose = null;
    seated.supportId = null;
    seated.surfaceId = null;
    expect(problemsFor(save)).toEqual([]);
  });

  it('measures a real 512-tape save, so the cost is known rather than guessed', () => {
    const save = makeSave();
    for (const tape of save.run.tapes) {
      tape.pose = [0.42, 0.1, -1.3, 0, 0.0523, 0, 0.9986];
    }
    const bytes = JSON.stringify(save).length;
    expect(bytes).toBeLessThan(200_000);
  });
});

describe('a save the shell cannot trust is rejected, with a reason', () => {
  const cases: Array<[string, () => unknown]> = [
    ['unknown version', () => ({ ...makeSave(), version: 2 })],
    ['a tape size from another page', () => ({ ...makeSave(), tapeSizePercent: 100 })],
    ['a tray that is not the derived capacity', () => {
      const save = makeSave();
      save.run.tray = [null];
      return save;
    }],
    ['a tray holding a tape twice', () => {
      const save = makeSave();
      save.run.tray = [3, 3, null, null, null];
      return save;
    }],
    ['a tape both in the tray and in a row', () => {
      const save = makeSave();
      save.run.tray = [3, null, null, null, null];
      const tape = save.run.tapes[3];
      tape.state = 'shelved';
      tape.row = ROWS[0].index;
      tape.slot = 0;
      tape.pose = null;
      return save;
    }],
    ['the same tape twice', () => {
      const save = makeSave();
      save.run.tapes[5] = { ...save.run.tapes[5], id: 4 };
      return save;
    }],
    ['a partial tape list', () => {
      const save = makeSave();
      save.run.tapes = save.run.tapes.slice(0, 100);
      return save;
    }],
    ['a shelved tape with no row', () => {
      const save = makeSave();
      save.run.tapes[0] = { ...save.run.tapes[0], state: 'shelved', pose: null };
      return save;
    }],
    ['two tapes in one slot', () => {
      const save = makeSave();
      for (const id of [0, 1]) {
        save.run.tapes[id] = {
          ...save.run.tapes[id],
          state: 'shelved',
          row: ROWS[0].index,
          slot: 0,
          pose: null,
        };
      }
      return save;
    }],
    ['a slot outside the row', () => {
      const save = makeSave();
      save.run.tapes[0] = {
        ...save.run.tapes[0],
        state: 'shelved',
        row: ROWS[0].index,
        slot: SLOTS_PER_ROW,
        pose: null,
      };
      return save;
    }],
    ['a pose that is not a rotation', () => {
      const save = makeSave();
      save.run.tapes[0].pose = [0, 0.1, 0, 0, 0, 0, 0.5];
      return save;
    }],
    ['a support chain that loops', () => {
      const save = makeSave();
      save.run.tapes[0].supportId = 1;
      save.run.tapes[1].supportId = 0;
      return save;
    }],
    ['a support chain longer than a stack', () => {
      const save = makeSave();
      for (let id = 0; id < 12; id += 1) save.run.tapes[id].supportId = id + 1;
      return save;
    }],
    ['a support that names a tape not in the file', () => {
      const save = makeSave();
      save.run.tapes[0].supportId = 900;
      return save;
    }],
    ['a surface the room does not declare', () => {
      const save = makeSave();
      save.run.tapes[0].surfaceId = 'moon';
      return save;
    }],
    ['a defect the game does not have', () => {
      const save = makeSave();
      (save.run.tapes[0] as unknown as { defect: string }).defect = 'melted';
      return save;
    }],
    ['a milestone id outside the board', () => {
      const save = makeSave();
      save.run.milestones.rowIds = [ROWS.length];
      return save;
    }],
    ['the same milestone recorded twice', () => {
      const save = makeSave();
      save.run.milestones.groupIds = [2, 2];
      return save;
    }],
    ['a volume outside the slider', () => {
      const save = makeSave();
      save.settings.volumes.master = 9;
      return save;
    }],
    ['an unlock that is not a boolean', () => {
      const save = makeSave();
      (save.record.unlocked as unknown as Record<string, number>).wide = 1;
      return save;
    }],
    ['something that is not JSON at all', () => 'not a save'],
  ];

  for (const [name, build] of cases) {
    it(`rejects ${name}`, () => {
      const value = build();
      const problems = typeof value === 'string'
        ? parseSave(value, CONTEXT).ok ? [] : ['refused']
        : problemsFor(value);
      expect(problems.length).toBeGreaterThan(0);
    });
  }
});

describe('the loader trusts the stored unlock list (D8, R2)', () => {
  it('loads a save with three correct filings and every unlock still on', () => {
    const save = makeSave();
    save.record.unlocked = { 'reading-glass': true, 'shelf-chart': true, lamp: true, tray: true };
    const row = ROWS[0];
    const groupTapes = save.run.tapes.filter((tape) => tape.id < 3);
    groupTapes.forEach((tape, slot) => {
      tape.state = 'shelved';
      tape.row = row.index;
      tape.slot = slot;
      tape.pose = null;
    });

    const storage = fakeStorage();
    writeSaveTo(storage, save);
    const outcome = inspectSave(storage, CONTEXT);

    expect(outcome.status).toBe('valid');
    if (outcome.status !== 'valid') return;
    expect(Object.keys(outcome.save.record.unlocked).sort()).toEqual(['lamp', 'reading-glass', 'shelf-chart', 'tray']);
    expect(outcome.save.run.tapes.filter((tape) => tape.state === 'shelved')).toHaveLength(3);
  });

  it('derives the capacity from the unlock list rather than storing it', () => {
    expect(capacityFor({})).toBe(TRAY_SLOTS);
    // Nothing in the catalogue grants a slot yet, so an unknown unlock changes
    // nothing: capacity is one number computed from one list (R5).
    expect(capacityFor({ anything: true })).toBe(TRAY_SLOTS);
  });
});

describe('the loader reads and never writes (P01a, supersedes R15/D9)', () => {
  it('reports empty when there is no save', () => {
    expect(inspectSave(fakeStorage(), CONTEXT).status).toBe('empty');
  });

  it('leaves an unreadable file exactly where it is, and says why', () => {
    const storage = fakeStorage();
    storage.setItem(SAVE_KEY, '{"version":1}');
    const outcome = inspectSave(storage, CONTEXT);
    expect(outcome.status).toBe('invalid');
    if (outcome.status !== 'invalid') return;
    expect(outcome.raw).toBe('{"version":1}');
    expect(outcome.problems.length).toBeGreaterThan(0);
    // The whole point of P01a: the bytes he saved are still the bytes on disk,
    // and no copy was made or removed behind his back.
    expect(storage.getItem(SAVE_KEY)).toBe('{"version":1}');
    expect(storage.getItem(REJECTED_KEY)).toBeNull();
  });

  it('says the same thing on the second and third boot, with the same bytes', () => {
    const storage = fakeStorage();
    storage.setItem(SAVE_KEY, '{"version":1}');
    const first = inspectSave(storage, CONTEXT);
    const second = inspectSave(storage, CONTEXT);
    const third = inspectSave(storage, CONTEXT);
    expect(first.status).toBe('invalid');
    expect(second).toEqual(first);
    expect(third).toEqual(first);
    expect(storage.getItem(SAVE_KEY)).toBe('{"version":1}');
  });

  it('reads a good file after a bad one without clearing the bad one itself', () => {
    const storage = fakeStorage();
    storage.setItem(SAVE_KEY, '{"version":1}');
    expect(inspectSave(storage, CONTEXT).status).toBe('invalid');
    writeSaveTo(storage, makeSave());
    expect(inspectSave(storage, CONTEXT).status).toBe('valid');
  });

  it('reports a file saved at another size as a size mismatch, not as corrupt', () => {
    const storage = fakeStorage();
    writeSaveTo(storage, makeSave());
    const other = { tapeSizePercent: TAPE_SIZE.percent === 150 ? 125 : 150 };
    const outcome = inspectSave(storage, other);
    expect(outcome.status).toBe('size-mismatch');
    if (outcome.status !== 'size-mismatch') return;
    expect(outcome.savedPercent).toBe(TAPE_SIZE.percent);
    expect(outcome.pagePercent).toBe(other.tapeSizePercent);
    expect(outcome.save.tapeSizePercent).toBe(TAPE_SIZE.percent);
    // Nothing was rewritten to fit the page.
    expect(storage.getItem(SAVE_KEY)).not.toBeNull();
  });

  it('treats a size the build cannot draw as an invalid file, not a mismatch', () => {
    const storage = fakeStorage();
    const save = makeSave();
    save.tapeSizePercent = 400;
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    const outcome = inspectSave(storage, CONTEXT);
    expect(outcome.status).toBe('invalid');
  });

  it('reports a storage that refuses the read instead of throwing', () => {
    const denied: SaveStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    const outcome = inspectSave(denied, CONTEXT);
    expect(outcome.status).toBe('blocked');
    if (outcome.status !== 'blocked') return;
    expect(outcome.problems[0]).toContain('denied');
  });

  it('probes the storage property itself, which can throw before any call', () => {
    expect(probeStorage(() => {
      throw new Error('SecurityError');
    }).status).toBe('blocked');
    expect(probeStorage(() => null).status).toBe('blocked');
    const ready = probeStorage(() => fakeStorage());
    expect(ready.status).toBe('ready');
    if (ready.status !== 'ready') return;
    expect(ready.storage.getItem(SAVE_KEY)).toBeNull();
  });
});

describe('"New game" keeps the record and the settings (D6, R16)', () => {
  it('clears the run, keeps the collection, the switches and the levels', () => {
    const save = makeSave();
    save.record.unlocked = { tray: true };
    save.record.achievements = [{ id: 'clear-floor', at: 1, correct: 12, playSeconds: 60 }];
    save.settings.volumes.master = 0.4;
    save.settings.muted = true;
    save.run.playSeconds = 900;
    save.run.milestones.rowIds = [1, 2];

    const kept = recordOnly(save);
    expect(kept.run.tapes).toEqual([]);
    expect(kept.run.playSeconds).toBe(0);
    expect(kept.run.milestones.rowIds).toEqual([]);
    expect(kept.run.tray).toEqual(Array.from({ length: capacityFor(save.record.unlocked) }, () => null));
    expect(kept.record).toEqual(save.record);
    expect(kept.settings).toEqual(save.settings);
    expect(problemsFor(kept)).toEqual([]);
  });

  it('a record-only save is a legal file: an empty run is 0 tapes, not a partial board', () => {
    expect(problemsFor(recordOnly(makeSave()))).toEqual([]);
  });
});

describe('what boot needs from a save (R13)', () => {
  it('takes the seed, the generator flag and the capacity from the file', () => {
    const save = makeSave({ seed: 4242, startOnFloor: false });
    expect(bootOptionsFrom(save)).toEqual({ seed: 4242, startOnFloor: false, trayCapacity: TRAY_SLOTS });
  });

  it('writes JSON that comes back as the same save', () => {
    const storage = fakeStorage();
    const save = makeSave();
    writeSaveTo(storage, save);
    const raw = storage.getItem(SAVE_KEY);
    expect(raw).not.toBeNull();
    const parsed = parseSave(raw, CONTEXT);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.save).toEqual(save);
  });

  it('refuses a file written by a different version of the schema', () => {
    const save = makeSave();
    const raw = JSON.stringify({ ...save, version: SAVE_VERSION + 1 });
    const parsed = parseSave(raw, CONTEXT);
    expect(parsed.ok).toBe(false);
  });
});

describe('the settings the pre-save build left behind (T4.2a)', () => {
  const storages = () => ({ local: fakeStorage(), session: fakeStorage() });

  it('reads the sensitivity key and the mixer keys into the settings block', () => {
    const store = storages();
    store.local.setItem(LEGACY_SENSITIVITY_KEY, '180');
    store.session.setItem(LEGACY_VOLUME_PREFIX + 'master', '80');
    store.session.setItem(LEGACY_VOLUME_PREFIX + 'tape-pickup', '0');
    const settings = defaultSettings();
    const legacy = readLegacySettings(store, settings);
    expect(settings.sensitivity).toBe(1.8);
    expect(settings.volumes.master).toBe(0.8);
    expect(settings.volumes['tape-pickup']).toBe(0);
    expect(settings.volumes['tape-clack']).toBe(1);
    expect(legacy.fields).toEqual(['sensitivity', 'volumes.master', 'volumes.tape-pickup']);
    expect(legacy.keys).toEqual([
      LEGACY_SENSITIVITY_KEY,
      LEGACY_VOLUME_PREFIX + 'master',
      LEGACY_VOLUME_PREFIX + 'tape-pickup',
    ]);
  });

  it('changes nothing and asks for nothing when the keys are gone', () => {
    const settings = defaultSettings();
    const before = JSON.stringify(settings);
    const legacy = readLegacySettings(storages(), settings);
    expect(legacy).toEqual({ fields: [], keys: [] });
    expect(JSON.stringify(settings)).toBe(before);
  });

  it('clamps a value outside the old range and skips one that is not a number', () => {
    const store = storages();
    store.local.setItem(LEGACY_SENSITIVITY_KEY, '900');
    store.session.setItem(LEGACY_VOLUME_PREFIX + 'master', '-20');
    store.session.setItem(LEGACY_VOLUME_PREFIX + 'tape-impact', 'loud');
    const settings = defaultSettings();
    const legacy = readLegacySettings(store, settings);
    expect(settings.sensitivity).toBe(2.5);
    expect(settings.volumes.master).toBe(0);
    expect(settings.volumes['tape-impact']).toBe(1);
    expect(legacy.fields).toEqual(['sensitivity', 'volumes.master']);
  });

  it('keeps the old keys until it is told to delete them, and then only those', () => {
    const store = storages();
    store.local.setItem(LEGACY_SENSITIVITY_KEY, '120');
    store.session.setItem(LEGACY_VOLUME_PREFIX + 'master', '70');
    store.session.setItem('tidy-tapes-volume/retired-channel', '40');
    const legacy = readLegacySettings(store, defaultSettings());
    expect(store.local.getItem(LEGACY_SENSITIVITY_KEY)).toBe('120');
    expect(store.session.getItem(LEGACY_VOLUME_PREFIX + 'master')).toBe('70');
    removeLegacySettings(store, legacy.keys);
    expect(store.local.getItem(LEGACY_SENSITIVITY_KEY)).toBeNull();
    expect(store.session.getItem(LEGACY_VOLUME_PREFIX + 'master')).toBeNull();
    expect(store.session.getItem('tidy-tapes-volume/retired-channel')).toBe('40');
  });

  it('reports a failed write instead of throwing, so the keys are not deleted', () => {
    const full: SaveStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined,
    };
    expect(writeSaveTo(full, makeSave())).toBe(false);
    const store = storages();
    store.local.setItem(LEGACY_SENSITIVITY_KEY, '120');
    const legacy = readLegacySettings(store, defaultSettings());
    if (writeSaveTo(full, makeSave())) removeLegacySettings(store, legacy.keys);
    expect(store.local.getItem(LEGACY_SENSITIVITY_KEY)).toBe('120');
  });
});

describe('the collection in the record (T4.4)', () => {
  const earned = { id: 'full-house', at: 1700000000000, correct: 512, playSeconds: 3600 };

  it('round-trips an earned list with the moment each entry was earned', () => {
    const save = makeSave();
    save.record.achievements = [earned];
    expect(problemsFor(save)).toEqual([]);
    const storage = fakeStorage();
    writeSaveTo(storage, save);
    const parsed = parseSave(storage.getItem(SAVE_KEY), CONTEXT);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.save.record.achievements).toEqual([earned]);
  });

  it('rejects an achievement this build does not have', () => {
    const save = makeSave();
    save.record.achievements = [{ id: 'desk-again', at: 1, correct: 0, playSeconds: 0 }];
    expect(problemsFor(save)).toContain('record.achievements holds unknown achievement desk-again');
  });

  it('rejects an entry with no moment, and the same entry twice', () => {
    const noMoment = makeSave();
    noMoment.record.achievements = [{ id: 'by-hand', at: 1 } as never];
    expect(problemsFor(noMoment).join(' ')).toContain('has no moment');

    const twice = makeSave();
    twice.record.achievements = [earned, { ...earned, at: 2 }];
    expect(problemsFor(twice)).toContain('achievement full-house appears twice');
  });

  it('survives "New game": the run goes and the collection stays', () => {
    const save = makeSave();
    save.record.achievements = [earned];
    const cleared = recordOnly(save);
    expect(cleared.record.achievements).toEqual([earned]);
    expect(cleared.run.tapes).toEqual([]);
  });
});

describe('a tape can rest on what the skills added (T4.3b)', () => {
  it('accepts the cart and the second tray as surfaces, and nothing else', () => {
    const save = makeSave();
    const tape = save.run.tapes[0];
    for (const id of ['cart', 'far-tray']) {
      tape.surfaceId = id;
      expect(problemsFor(save), id).toEqual([]);
    }
    tape.surfaceId = 'nowhere';
    expect(problemsFor(save).join(' ')).toContain('unknown surface nowhere');
  });
});

describe('the spool ledger in the file (T4.3a, T9.1)', () => {
  const paid = (count: number): number[] => Array.from({ length: count }, (_, row) => row);

  it('a fresh save has none, and the file is valid', () => {
    const save = makeSave();
    expect(save.record.paidRows).toEqual([]);
    expect(problemsFor(save)).toEqual([]);
  });

  it('round-trips the paid rows and the flags that were paid for', () => {
    const save = makeSave();
    save.record.paidRows = paid(10);
    save.record.unlocked = { lamp: true, cart: true };
    const parsed = parseSave(JSON.stringify(save), CONTEXT);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.save.record.paidRows).toEqual(paid(10));
    expect(parsed.save.record.unlocked).toEqual({ lamp: true, cart: true });
  });

  it('survives "New game": the paid rows are the record half', () => {
    const save = makeSave();
    save.record.paidRows = [0, 1, 2];
    expect(recordOnly(save).record.paidRows).toEqual([0, 1, 2]);
  });

  const rejected: Array<[string, (save: SaveFile) => void, string]> = [
    ['a paid row the board does not have', (save) => { save.record.paidRows = [ROWS.length]; }, 'record.paidRows'],
    ['a negative paid row', (save) => { save.record.paidRows = [-1]; }, 'record.paidRows'],
    ['a fractional paid row', (save) => { save.record.paidRows = [1.5]; }, 'record.paidRows'],
    ['the same row paid twice', (save) => { save.record.paidRows = [3, 3]; }, 'record.paidRows'],
    ['a paid set that is not a list', (save) => { (save.record as unknown as Record<string, unknown>).paidRows = 4; }, 'record.paidRows'],
  ];

  for (const [label, patch, expected] of rejected) {
    it(`rejects ${label}`, () => {
      const save = makeSave();
      patch(save);
      expect(problemsFor(save).join(' ')).toContain(expected);
    });
  }

  it('keeps an unlock the catalogue does not have, and charges nothing for it', () => {
    const save = makeSave();
    save.record.unlocked = { 'reading-glass': true, lamp: true };
    save.record.paidRows = paid(40);
    expect(problemsFor(save)).toEqual([]);
    expect(spoolsSpent(save.record)).toBe(30);
    expect(spoolsBalance(save.record)).toBe(10);
  });

  it('does not police the paid set against the run, so a re-price cannot brick a save', () => {
    // T9.1: this is the shape that used to be rejected — a run with three
    // finished rows beside a paid set of one. It is legal now: what a row pays
    // is a set membership, and the run's milestones are a view of it.
    const save = makeSave();
    save.run.milestones.rowIds = [0, 1, 2];
    save.record.paidRows = [0];
    expect(problemsFor(save)).toEqual([]);
  });

  it('fills the set for a file written before the ledger, from its own rows', () => {
    const save = makeSave();
    save.run.milestones.rowIds = [0, 1, 2, 3];
    const raw = JSON.parse(JSON.stringify(save)) as Record<string, unknown>;
    delete (raw.record as Record<string, unknown>).paidRows;
    const parsed = parseSave(JSON.stringify(raw), CONTEXT);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    // Four finished rows paid four spools; the player does not tidy them again.
    expect(parsed.save.record.paidRows).toEqual([0, 1, 2, 3]);
  });

  it('fills an empty set for an old file with nothing finished', () => {
    const raw = JSON.parse(JSON.stringify(makeSave())) as Record<string, unknown>;
    delete (raw.record as Record<string, unknown>).paidRows;
    const parsed = parseSave(JSON.stringify(raw), CONTEXT);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.save.record.paidRows).toEqual([]);
  });

  it('drops the old total and keeps the paid set the file already has', () => {
    const save = makeSave();
    save.record.paidRows = [0, 1, 2];
    const raw = JSON.parse(JSON.stringify(save)) as Record<string, unknown>;
    (raw.record as Record<string, unknown>).spools = 11;
    const parsed = parseSave(JSON.stringify(raw), CONTEXT);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.save.record.paidRows).toEqual([0, 1, 2]);
    expect((parsed.save.record as unknown as Record<string, unknown>).spools).toBeUndefined();
  });
});
