import * as THREE from 'three';
import { disposeAll, registerDisposable } from './three/dispose';
import { randomSeed } from './game/rng';
import { bootProbe } from './three/probe';
import { bootFactory } from './three/factory-view';
import { bootShop } from './shop-view';
import { CassettePools } from './three/cassettes';
import { applyPreset } from './three/cameras';
import { installDebug } from './three/debug';
import { bootGame } from './game/shell';
import {
  REJECTED_KEY,
  SAVE_KEY,
  bootOptionsFrom,
  inspectSave,
  probeStorage,
  type SaveFile,
  type SaveStorage,
} from './game/save';
import { TAPE_SIZE } from './three/layout';
import { CABINETS, deriveCabinet } from './three/cabinets';
import { createShopJob } from './game/shop-job';
import {
  SHOP_SAVE_KEY,
  createShopRecord,
  decodeShopRecord,
  encodeShopRecord,
  planShopBoot,
  type BootPlan,
  type ShopRecord,
} from './game/shop-save';
import { SHOP_LAYOUT } from './three/shop-layout';
import type { LayoutHashInput } from './game/shop-save';

/**
 * Boot the app: one renderer, one scene, one requestAnimationFrame loop.
 * Phase 2 scaffolding (T0.2). The room, layout and ink pass arrive in T1.x.
 */
export function boot(): void {
  const renderer = registerDisposable(
    new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }),
  );
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.8;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e8d6b4');

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.02, 60);
  camera.position.set(0, 1.62, 1.4);
  camera.lookAt(0, 1.2, 0);

  const sun = new THREE.DirectionalLight('#ffd9a0', 2.4);
  sun.position.set(2.5, 3.2, 2.0);
  scene.add(sun);
  scene.add(new THREE.AmbientLight('#c08a3e', 0.8));

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6),
    new THREE.MeshToonMaterial({ color: '#c08a3e' }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.6;
  scene.add(floor);

  // Scaffolding cassettes, drawn through the same pools the game will use, so
  // `__TIDY_DEBUG__` exists on the game page and not only on /?probe=1.
  const shells = ['#b25449', '#e0a93f', '#8fa173', '#4f8a86'];
  const pools = new CassettePools({ capacity: shells.length });
  scene.add(pools.group);
  const matrix = new THREE.Matrix4();
  shells.forEach((color, index) => {
    matrix.compose(
      new THREE.Vector3((index - 1.5) * 0.11, 1.1, 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.7, 0.6 + index * 0.3, 0.15)),
      new THREE.Vector3(1, 1, 1),
    );
    pools.writeMatrix(index, matrix);
    pools.writeColor(index, new THREE.Color(color));
  });

  // The debug surface is installed on both boots. The game scene has no boards
  // yet (T1.6), so `boxes()` reports the tapes and props it has.
  installDebug({
    scene,
    renderer,
    camera,
    tapes: pools.shell,
    surfaces: new Map(),
    setCamera: (name) => applyPreset(camera, name),
  });

  const timer = new THREE.Timer();
  let frames = 0;

  const onResize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  const onLost = (event: Event): void => {
    event.preventDefault();
    renderer.setAnimationLoop(null);
  };
  const onRestored = (): void => {
    disposeAll();
    boot();
  };
  renderer.domElement.addEventListener('webglcontextlost', onLost);
  renderer.domElement.addEventListener('webglcontextrestored', onRestored);

  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    pools.group.rotation.y += dt * 0.4;
    renderer.render(scene, camera);
    if (++frames === 1) {
      (window as unknown as { __booted: boolean }).__booted = true;
    }
  });
}

// --- P01a: the save is read before anything writes -------------------------
//
// The run is read once, before the shell exists, and nothing on this path may
// write to it. The old path read the file, copied a bad one aside and deleted
// the original in the same breath, so a boot that could not read his run
// destroyed it; a URL whose size disagreed with the file did the same. Now the
// only writes on this path are the two the player asks for on the recovery
// screen: an export, and — after a successful export — a fresh room with the
// old bytes kept under `REJECTED_KEY`.

const urlForSize = (percent: number): string => {
  const url = new URL(window.location.href);
  if (percent === TAPE_SIZE.defaultPercent) url.searchParams.delete('tapeSize');
  else url.searchParams.set('tapeSize', String(percent));
  return url.toString();
};

const exportBytesAs = (raw: string, name: string): void => {
  const blob = new Blob([raw], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${name}.json`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const exportBytes = (raw: string): void => {
  const blob = new Blob([raw], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${SAVE_KEY}.json`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

interface RecoveryAction {
  label: string;
  primary?: boolean;
  disabled?: boolean;
  note?: string;
  run(): void;
}

interface RecoveryScreen {
  heading: string;
  reasons: string[];
  bytes: string | null;
  actions: RecoveryAction[];
}

const clearRecovery = (): void => {
  document.querySelector('[data-save-recovery]')?.remove();
};

/**
 * A non-writing screen: it says what is wrong and offers the ways out. Nothing
 * here touches storage except the actions the player presses.
 */
const showRecovery = (screen: RecoveryScreen): void => {
  clearRecovery();
  const panel = document.createElement('section');
  panel.dataset.saveRecovery = '';
  panel.setAttribute('role', 'alertdialog');
  panel.setAttribute('aria-labelledby', 'save-recovery-heading');
  panel.style.cssText = [
    'position:fixed', 'inset:0', 'z-index:9999', 'display:flex', 'flex-direction:column',
    'gap:.75rem', 'padding:2.5rem', 'background:#f6ecd8', 'color:#2c1b15',
    'font:16px/1.5 system-ui, sans-serif', 'overflow:auto',
  ].join(';');

  const heading = document.createElement('h1');
  heading.id = 'save-recovery-heading';
  heading.textContent = screen.heading;
  heading.style.cssText = 'margin:0;font-size:1.5rem';
  panel.append(heading);

  const list = document.createElement('ul');
  list.dataset.saveRecoveryReasons = '';
  list.style.cssText = 'margin:0;padding-left:1.25rem;max-width:60ch';
  for (const reason of screen.reasons) {
    const item = document.createElement('li');
    item.textContent = reason;
    list.append(item);
  }
  panel.append(list);

  const kept = document.createElement('p');
  kept.style.cssText = 'margin:0;max-width:60ch';
  kept.textContent = screen.bytes === null
    ? 'There is nothing to read or export on this page yet.'
    : 'Your file has not been changed. Export a copy before you choose anything else.';
  panel.append(kept);

  const row = document.createElement('div');
  row.style.cssText = 'display:flex;flex-wrap:wrap;gap:.75rem';
  for (const action of screen.actions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = action.label;
    button.dataset.recoveryAction = action.label;
    button.disabled = action.disabled === true;
    button.style.cssText = [
      'font:inherit', 'padding:.5rem 1rem', 'border:1px solid #2c1b15', 'border-radius:.35rem',
      'cursor:pointer', 'background:' + (action.primary ? '#2c1b15' : 'transparent'),
      'color:' + (action.primary ? '#f6ecd8' : '#2c1b15'),
    ].join(';');
    button.addEventListener('click', action.run);
    row.append(button);
  }
  panel.append(row);

  const notes = screen.actions.filter((action) => action.note);
  if (notes.length > 0) {
    const footnote = document.createElement('p');
    footnote.style.cssText = 'margin:0;max-width:60ch;opacity:.8';
    footnote.textContent = notes.map((action) => `${action.label}: ${action.note}`).join(' ');
    panel.append(footnote);
  }

  document.body.append(panel);
};

/**
 * Read the run and either start the room or explain why it cannot start.
 *
 * `attempt` is re-entrant on purpose: Retry re-reads the original key without a
 * reload, so a permission that comes back is picked up in place, and the same
 * bytes produce the same warning on every boot.
 */
const bootRoom = (): void => {
  const params = new URLSearchParams(window.location.search);
  const playerCamera = params.get('camera') !== 'preset';
  // Survives Retry: an export already made stays made.
  let backedUp = false;

  const start = (storage: SaveStorage, save: SaveFile | null): void => {
    const fromSave = save ? bootOptionsFrom(save) : null;
    const seed = fromSave?.seed ?? (playerCamera ? randomSeed() : 1);
    const legacy = probeStorage(() => window.sessionStorage);
    bootGame({
      container: document.body,
      seed,
      playerCamera,
      startOnFloor: fromSave?.startOnFloor ?? playerCamera,
      trayCapacity: fromSave?.trayCapacity,
      save,
      // A file this build cannot read never reaches the shell any more: it is
      // handled here, before anything writable exists.
      saveRejected: null,
      storage,
      legacySession: legacy.status === 'ready' ? legacy.storage : undefined,
    });
  };

  const attempt = (): void => {
    clearRecovery();
    const probe = probeStorage(() => window.localStorage);
    if (probe.status === 'blocked') {
      showRecovery({
        heading: 'Your save cannot be reached',
        reasons: probe.problems,
        bytes: null,
        actions: [{ label: 'Retry', primary: true, run: attempt }],
      });
      return;
    }
    const storage = probe.storage;
    const outcome = inspectSave(storage, { tapeSizePercent: TAPE_SIZE.percent });

    if (outcome.status === 'valid') {
      start(storage, outcome.save);
      return;
    }
    if (outcome.status === 'empty') {
      start(storage, null);
      return;
    }
    if (outcome.status === 'blocked') {
      // `inspectSave` only reports blocked when the storage it was handed
      // refuses a read; the probe said it was reachable, so say so plainly.
      showRecovery({
        heading: 'Your save cannot be reached',
        reasons: outcome.problems,
        bytes: null,
        actions: [{ label: 'Retry', primary: true, run: attempt }],
      });
      return;
    }

    if (outcome.status === 'size-mismatch') {
      const saved = outcome.savedPercent;
      showRecovery({
        heading: 'This room was saved at another tape size',
        reasons: [
          `The save was written at ${saved}% and this page asked for ${outcome.pagePercent}%.`,
          'Nothing has been changed. Resuming opens the room at the size the file was saved at.',
        ],
        bytes: outcome.raw,
        actions: [
          {
            label: `Resume at ${saved}%`,
            primary: true,
            note: 'opens the saved size; the file is not rewritten',
            run: () => window.location.assign(urlForSize(saved)),
          },
          { label: 'Retry', run: attempt },
          { label: 'Export a copy', run: () => exportBytes(outcome.raw) },
        ],
      });
      return;
    }

    // Invalid. Keep the bytes, say why, and offer the fresh room only once a
    // copy exists, so the file is never replaced without a backup.
    const raw = outcome.raw;
    const freshRoom = (): void => {
      if (!backedUp) return;
      // The copy goes somewhere the new run cannot overwrite, and only then is
      // the run key cleared. If the copy cannot be written, nothing is cleared.
      try {
        storage.setItem(REJECTED_KEY, raw);
      } catch {
        showRecovery({
          heading: 'The copy could not be kept',
          reasons: ['This browser refused to store the backup, so nothing was cleared.'],
          bytes: raw,
          actions: [
            { label: 'Retry', primary: true, run: attempt },
            { label: 'Export a copy', run: () => exportBytes(raw) },
          ],
        });
        return;
      }
      try {
        storage.removeItem(SAVE_KEY);
      } catch {
        // The copy is safe and the original is still there, so the next boot
        // explains itself again rather than starting a room on top of it.
      }
      window.location.reload();
    };

    showRecovery({
      heading: 'Your saved run could not be read',
      reasons: outcome.problems,
      bytes: raw,
      actions: [
        { label: 'Retry', primary: true, run: attempt },
        {
          label: 'Export a copy',
          run: () => {
            exportBytes(raw);
            backedUp = true;
            attempt();
          },
        },
        {
          label: 'Start a fresh room',
          disabled: !backedUp,
          note: 'export a copy first; the old file is kept as a backup',
          run: freshRoom,
        },
      ],
    });
  };

  attempt();
};

// --- P03a: the shop's storage boundary, behind ?playShop=1 ------------------
//
// The order the plan asks for, and the reason it is one function rather than a
// few lines at the bottom of this file: select the route, guard the storage
// getters, read the v3 envelope, decide the size, and only then say what the
// page is. Nothing on this path writes. The shop's own gameplay arrives in
// P03c; what this proves is that the boundary is real through the real entry -
// a fresh profile, a resumable one, a v1 record explained, and a broken one
// held in recovery with every automatic write suppressed.
/**
 * P03c: the shop-mini fixture, if this page is allowed to have one.
 *
 * Four gates, all of which have to hold: a development build, a loopback host,
 * the `fixture=shop-mini` parameter, and an init script that put the job on
 * `window.__SHOP_FIXTURE__`. A page cannot ask for it by itself, and a built
 * page never carries the code path's data. Its record lives under its own key
 * (see `tests/e2e/fixtures/shop-mini.ts`), so a fixture run cannot touch a real
 * profile.
 */
const readShopFixture = (): {
  specs: import('./three/cabinets').CabinetSpec[];
  seed: number;
  sizePercent: number;
} | null => {
  if (!import.meta.env.DEV) return null;
  if (params.get('fixture') !== 'shop-mini') return null;
  const host = window.location.hostname;
  if (host !== 'localhost' && host !== '127.0.0.1' && host !== '[::1]') return null;
  const injected = (window as unknown as {
    __SHOP_FIXTURE__?: { specs: import('./three/cabinets').CabinetSpec[]; seed: number; sizePercent: number };
  }).__SHOP_FIXTURE__;
  if (!injected || !Array.isArray(injected.specs) || injected.specs.length === 0) return null;
  if (!Number.isFinite(injected.seed) || !Number.isFinite(injected.sizePercent)) return null;
  return injected;
};

const bootPlayShop = (): void => {
  const probe = probeStorage(() => window.localStorage);
  if (probe.status === 'blocked') {
    showRecovery({
      heading: 'The shop cannot reach its save',
      reasons: probe.problems,
      bytes: null,
      actions: [{ label: 'Retry', primary: true, run: bootPlayShop }],
    });
    return;
  }

  const storage = probe.storage;
  const fixture = readShopFixture();
  if (fixture) {
    // The fixture skips the envelope: its record is made here, from its own job,
    // and written under its own key. Nothing in the real profile is read or
    // written, so a fixture run cannot grant or lose a live player progress.
    // The page derives the cabinets and creates the job with the same functions
    // the real route uses, so the fixture is a legal shop rather than a stub.
    const cabinets = fixture.specs.map((spec) => deriveCabinet(spec));
    const job = createShopJob(cabinets, fixture.seed);
    const fixtureKey = 'tidy-tapes-3d-shop-fixture-v3';
    // A fixture reload resumes its own file, the same way the real route does.
    // Without this the fixture would write a record it never reads, and a reload
    // journey would prove nothing.
    let storedFixture: string | null = null;
    try {
      storedFixture = storage.getItem(fixtureKey);
    } catch {
      storedFixture = null;
    }
    const decodedFixture = storedFixture === null ? null : decodeShopRecord(storedFixture, { job });
    let record: ShopRecord = decodedFixture !== null && decodedFixture.kind === 'ok'
      ? decodedFixture.record
      : createShopRecord({
        sizePercent: fixture.sizePercent,
        seed: job.seed,
        job,
        layout: SHOP_LAYOUT as unknown as LayoutHashInput,
        nowMs: Date.now(),
      });
    let flushTimer: number | null = null;
    let firstDirtyAt = 0;
    const write = (): void => {
      flushTimer = null;
      firstDirtyAt = 0;
      const next: ShopRecord = { ...record, revision: record.revision + 1, savedAtMs: Date.now() };
      const encoded = encodeShopRecord(next);
      if (encoded.kind === 'ok') {
        storage.setItem(fixtureKey, encoded.text);
        record = next;
      }
    };
    const schedule = (next: ShopRecord): void => {
      record = next;
      const now = Date.now();
      if (firstDirtyAt === 0) firstDirtyAt = now;
      if (flushTimer !== null) window.clearTimeout(flushTimer);
      flushTimer = window.setTimeout(write, Math.max(0, Math.min(now + 250, firstDirtyAt + 1000) - now));
    };
    window.addEventListener('pagehide', () => {
      if (flushTimer !== null) write();
    });
    bootShop(document.body, {
      play: true,
      note: `shop profile · fixture · ${job.rows.length} rows in ${job.cabinets.length} cabinets`,
      job,
      cabinets,
      record,
      onRecordChange: schedule,
    });
    return;
  }
  let stored: string | null = null;
  let v1Present = false;
  try {
    stored = storage.getItem(SHOP_SAVE_KEY);
  } catch {
    stored = null;
  }
  try {
    v1Present = storage.getItem(SAVE_KEY) !== null;
  } catch {
    v1Present = false;
  }

  const requestedRaw = params.get('tapeSize');
  const requestedSize = requestedRaw === null ? null : Number(requestedRaw);

  const plan: BootPlan = planShopBoot({
    stored,
    requestedSize,
    v1Present,
    isValidSize: (sizePercent) =>
      Number.isInteger(sizePercent) && sizePercent >= TAPE_SIZE.min && sizePercent <= TAPE_SIZE.max,
    // The job comes from the catalogue this build ships, so the hash it makes
    // is the hash a record written by this build carries. P03b makes the job
    // size-specific; until then a size is a range check.
    jobForSize: (_sizePercent, seed) => createShopJob(CABINETS, seed),
  });

  if (plan.kind === 'recovery') {
    const resumeAt = plan.offerResumeAt;
    showRecovery({
      heading: "The shop's saved run could not be read",
      reasons: [
        `${plan.detail} (${plan.reason}).`,
        'Nothing has been changed, and the shop will not write while this screen is open.',
        ...(resumeAt === null ? [] : [`The file was saved at ${resumeAt}%, so resuming is offered at that size.`]),
      ],
      bytes: stored,
      actions: [
        { label: 'Retry', primary: true, run: bootPlayShop },
        { label: 'Export the original', run: () => exportBytesAs(stored ?? '', SHOP_SAVE_KEY) },
        ...(resumeAt === null
          ? []
          : [{ label: `Resume at ${resumeAt}%`, run: () => window.location.assign(urlForSize(resumeAt)) }]),
        { label: 'Open the original room', run: () => window.location.assign(roomUrl()) },
      ],
    });
    return;
  }

  // P03b: the boundary held, so hand the route to the shop itself. The note
  // says which profile this is; the shop's own gameplay is P03c.
  const separate =
    plan.kind === 'fresh' && plan.v1Present
      ? ' · the original room keeps its own save under its own key'
      : '';
  const note =
    plan.kind === 'resume'
      ? `shop profile · revision ${plan.record.revision} at ${plan.sizePercent}%${separate} · walk with WASD, click to look`
      : `shop profile · new at ${plan.sizePercent}%${separate} · walk with WASD, click to look`;
  // P03b: the room stocks the job, not the catalogue - the seed is the record's
  // on a resume and a fresh one on a new profile.
  const seed = plan.kind === 'resume' ? plan.record.seed : randomSeed();
  const job = createShopJob(CABINETS, seed);
  const sizePercent = plan.kind === 'resume' ? plan.record.sizePercent : plan.sizePercent;
  // P03c: the record the room plays. A resume keeps its own; a new profile gets
  // one hashed against this job and this layout, so the writer below cannot
  // produce a file the reader would refuse.
  let record: ShopRecord = plan.kind === 'resume'
    ? plan.record
    // The layout's own types are narrower than the hash's input, so the cast is
    // the one place the two meet; the hash itself reads the file as it is.
    : createShopRecord({ sizePercent, seed, job, layout: SHOP_LAYOUT as unknown as LayoutHashInput, nowMs: Date.now() });

  // The writer. One serialized write, after the quiet window the plan asks for
  // (250 ms after the last change, 1 s from the first), and immediately when the
  // page is hidden or left, so a close is not a lost row.
  let flushTimer: number | null = null;
  let firstDirtyAt = 0;
  let writing = false;
  const write = (): void => {
    flushTimer = null;
    firstDirtyAt = 0;
    if (writing) return;
    writing = true;
    try {
      const next: ShopRecord = { ...record, revision: record.revision + 1, savedAtMs: Date.now() };
      const encoded = encodeShopRecord(next);
      if (encoded.kind === 'ok') {
        storage.setItem(SHOP_SAVE_KEY, encoded.text);
        record = next;
      }
    } catch {
      // A refused write leaves the record as it was, so the next flush retries
      // rather than pretending the bytes landed.
    } finally {
      writing = false;
    }
  };
  const schedule = (next: ShopRecord): void => {
    record = next;
    const now = Date.now();
    if (firstDirtyAt === 0) firstDirtyAt = now;
    if (flushTimer !== null) window.clearTimeout(flushTimer);
    const quiet = 250;
    const until = Math.min(now + quiet, firstDirtyAt + 1000) - now;
    flushTimer = window.setTimeout(write, Math.max(0, until));
  };
  window.addEventListener('pagehide', () => {
    if (flushTimer !== null) write();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && flushTimer !== null) write();
  });

  bootShop(document.body, { play: true, note, job, record, onRecordChange: schedule });
};

const roomUrl = (): string => {
  const url = new URL(window.location.href);
  url.searchParams.delete('playShop');
  return url.toString();
};

const params = new URLSearchParams(window.location.search);
if (params.has('factory')) {
  // Step 1: the five-format factory sheet, on the real game page.
  bootFactory(document.body);
} else if (params.has('shop')) {
  // Step 2, phase 1: the shop beside the old room, on the real page.
  bootShop(document.body);
} else if (params.has('playShop')) {
  // P03a: the shop's storage boundary, through its real entry.
  bootPlayShop();
} else if (params.has('probe')) {
  bootProbe(document.body);
} else {
  // T2.7: the game page is the game now, not the T0.2 scaffold: the room, the
  // pools and the model boot together and a drop files into the model.
  bootRoom();
}
