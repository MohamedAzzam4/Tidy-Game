import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  HOVER,
  hoverProgress,
  installInteraction,
  nudgeOffset,
  pickTopmost,
  proxiesFromInstances,
  surfaceTopUnder,
  type TapeProxy,
} from '../../src/three/interaction';
import { SKILL_SURFACES, SURFACES } from '../../src/three/layout';
import { CassettePools } from '../../src/three/cassettes';

/**
 * T-PICK / T-HOVER (T2.2): the rules, proven without a browser.
 *
 * The three picking claims the spec makes are each a case here: the tape under
 * the cursor is the one picked; a tape behind another is not picked through it;
 * and a tape that supports a loaded one is not picked at all. The hover claims
 * are that the nudge is exactly the approved lift and scale over the approved
 * duration, and that hovering writes the instance matrix and nothing else.
 */

const box = (id: number, min: [number, number, number], max: [number, number, number], loaded = false): TapeProxy => ({
  id,
  loaded,
  box: new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)),
});

const rayDownZ = (origin: [number, number, number] = [0, 0, 0]): THREE.Ray =>
  new THREE.Ray(new THREE.Vector3(...origin), new THREE.Vector3(0, 0, -1));

describe('T-PICK: the tape under the cursor is the one picked', () => {
  it('picks the only tape the ray enters', () => {
    const pick = pickTopmost(rayDownZ(), [box(7, [-0.5, -0.5, -2], [0.5, 0.5, -1])]);
    expect(pick?.id).toBe(7);
    expect(pick?.distance).toBeCloseTo(1, 6);
  });

  it('picks the near tape, not the one behind it', () => {
    const pick = pickTopmost(rayDownZ(), [
      box(1, [-0.5, -0.5, -3, ], [0.5, 0.5, -2]),
      box(2, [-0.5, -0.5, -1], [0.5, 0.5, 0]),
    ]);
    expect(pick?.id).toBe(2);
  });

  it('refuses to pick through a loaded tape instead of returning the one behind', () => {
    const pick = pickTopmost(rayDownZ(), [
      box(1, [-0.5, -0.5, -3], [0.5, 0.5, -2]),
      box(2, [-0.5, -0.5, -1], [0.5, 0.5, 0], true),
    ]);
    expect(pick).toBeNull();
  });

  it('a tape that supports a loaded one cannot be picked even when it is the only hit', () => {
    expect(pickTopmost(rayDownZ(), [box(9, [-0.5, -0.5, -2], [0.5, 0.5, -1], true)])).toBeNull();
  });

  it('a ray into the gap between two rows picks nothing', () => {
    const left = box(1, [-0.2, -0.5, -2], [-0.02, 0.5, -1]);
    const right = box(2, [0.02, -0.5, -2], [0.22, 0.5, -1]);
    expect(pickTopmost(rayDownZ(), [left, right])).toBeNull();
  });

  it('a ray that misses everything picks nothing', () => {
    expect(pickTopmost(rayDownZ([5, 5, 0]), [box(1, [-0.5, -0.5, -2], [0.5, 0.5, -1])])).toBeNull();
  });
});

describe('proxies come from the rendered pool, not from a second copy of the poses', () => {
  it('reads world boxes off the instance matrices and skips parked instances', () => {
    const pools = new CassettePools({ capacity: 3 });
    const matrix = new THREE.Matrix4();
    matrix.compose(new THREE.Vector3(1, 2, 3), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    pools.writeMatrix(0, matrix);
    matrix.compose(new THREE.Vector3(-1, 0, 0), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    pools.writeMatrix(1, matrix);
    // Instance 2 stays parked at zero scale: it is not on screen and not pickable.

    const proxies = proxiesFromInstances(pools.shell, () => false);
    expect(proxies.map((proxy) => proxy.id)).toEqual([0, 1]);
    const first = proxies.find((proxy) => proxy.id === 0)!;
    expect(first.box.getCenter(new THREE.Vector3()).toArray().map((value) => Number(value.toFixed(3)))).toEqual([1, 2, 3]);
  });
});

describe('T-HOVER: the nudge is the approved lift and scale, over the approved time', () => {
  // These assertions pin the relationship between the curve and the constants.
  // The absolute numbers are pinned from outside the code under test by
  // `tests/e2e/hover.spec.ts`, which measures a rendered box: if both the
  // constants and the curve changed together, only that test would notice.
  it('is exactly +0.015 m and 1.05x at the end, and nothing at the start', () => {
    expect(nudgeOffset(0)).toEqual({ lift: 0, scale: 1 });
    const end = nudgeOffset(1);
    expect(end.lift).toBeCloseTo(HOVER.liftM, 6);
    expect(end.scale).toBeCloseTo(HOVER.scale, 6);
    expect(HOVER.liftM).toBe(0.015);
    expect(HOVER.scale).toBe(1.05);
    expect(HOVER.durationMs).toBe(80);
  });

  it('clamps outside 0..1 and reaches full travel at 80 ms', () => {
    expect(nudgeOffset(-3)).toEqual({ lift: 0, scale: 1 });
    expect(nudgeOffset(4).lift).toBeCloseTo(0.015, 6);
    expect(hoverProgress(0)).toBe(0);
    expect(hoverProgress(80)).toBe(1);
    expect(hoverProgress(40)).toBeCloseTo(0.75, 6); // ease-out, not linear
    expect(hoverProgress(400)).toBe(1);
  });
});

describe('hovering writes the instance matrix and nothing else', () => {
  const stubDom = () => {
    const target = {
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    };
    return target as unknown as HTMLElement;
  };

  it('lifts the hovered instance and restores it exactly on leave', () => {
    const pools = new CassettePools({ capacity: 1 });
    const pose = new THREE.Matrix4().compose(
      new THREE.Vector3(0, 1, 0),
      new THREE.Quaternion(),
      new THREE.Vector3(1, 1, 1),
    );
    pools.writeMatrix(0, pose);

    const camera = new THREE.PerspectiveCamera(60, 800 / 600, 0.02, 60);
    camera.position.set(0, 1, 2);
    camera.lookAt(0, 1, 0);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();

    const interaction = installInteraction({
      camera,
      dom: stubDom(),
      tapes: pools.shell,
      isLoaded: () => false,
      reducedMotion: false,
    });

    // The tape sits at the centre of the view, so NDC (0, 0) is on it.
    interaction.setPointer(0, 0);
    expect(interaction.hovered()).toBe(0);

    interaction.update(performance.now() + 1000);
    const hoveredMatrix = new THREE.Matrix4();
    pools.shell.getMatrixAt(0, hoveredMatrix);
    const hoveredPosition = new THREE.Vector3();
    const hoveredScale = new THREE.Vector3();
    hoveredMatrix.decompose(hoveredPosition, new THREE.Quaternion(), hoveredScale);
    expect(hoveredPosition.y).toBeCloseTo(1 + HOVER.liftM, 5);
    expect(hoveredScale.x).toBeCloseTo(HOVER.scale, 5);

    // Pointer to the corner: nothing there, so the pose goes back untouched.
    interaction.setPointer(-0.99, 0.99);
    expect(interaction.hovered()).toBeNull();
    const restored = new THREE.Matrix4();
    pools.shell.getMatrixAt(0, restored);
    expect(restored.elements.map((value) => Number(value.toFixed(6)))).toEqual(
      pose.elements.map((value) => Number(value.toFixed(6))),
    );
    interaction.dispose();
  });

  it('reduced motion keeps the hover selection and moves nothing', () => {
    const pools = new CassettePools({ capacity: 1 });
    const pose = new THREE.Matrix4().compose(new THREE.Vector3(0, 1, 0), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    pools.writeMatrix(0, pose);
    const camera = new THREE.PerspectiveCamera(60, 800 / 600, 0.02, 60);
    camera.position.set(0, 1, 2);
    camera.lookAt(0, 1, 0);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    const interaction = installInteraction({
      camera,
      dom: stubDom(),
      tapes: pools.shell,
      isLoaded: () => false,
      reducedMotion: true,
    });
    interaction.setPointer(0, 0);
    expect(interaction.hovered()).toBe(0);
    interaction.update(performance.now() + 1000);
    const after = new THREE.Matrix4();
    pools.shell.getMatrixAt(0, after);
    expect(after.elements.map((value) => Number(value.toFixed(6)))).toEqual(
      pose.elements.map((value) => Number(value.toFixed(6))),
    );
    interaction.dispose();
  });
});

describe('a dropped tape comes to rest on what is under it (T4.3b)', () => {
  const cart = SKILL_SURFACES.find((surface) => surface.id === 'cart')!;
  const farTray = SKILL_SURFACES.find((surface) => surface.id === 'far-tray')!;
  const over = { x: cart.centre.x, z: cart.centre.z };

  it('falls to the floor where no table top is under it', () => {
    expect(surfaceTopUnder(SURFACES, { x: 0, z: 0 }, 0.5)).toBe(0);
  });

  it('is the floor above the cart until the cart is bought', () => {
    expect(surfaceTopUnder(SURFACES, over, 0.9)).toBe(0);
  });

  it('rests on the cart once the cart is a surface', () => {
    expect(surfaceTopUnder([...SURFACES, ...SKILL_SURFACES], over, 0.9)).toBeCloseTo(cart.centre.y, 6);
  });

  it('rests on the second tray at the far wall', () => {
    const there = { x: farTray.centre.x, z: farTray.centre.z };
    expect(surfaceTopUnder([...SURFACES, ...SKILL_SURFACES], there, 0.9)).toBeCloseTo(farTray.centre.y, 6);
  });

  it('ignores a top that is above the tape it would have to hold', () => {
    expect(surfaceTopUnder([...SURFACES, ...SKILL_SURFACES], over, 0.5)).toBe(0);
  });

  it('takes the highest top it is over, not the first one found', () => {
    const low = { centre: { x: 0.2, y: 0.4, z: -0.2 }, half: { x: 0.5, z: 0.5 } };
    const high = { centre: { x: 0.2, y: 0.9, z: -0.2 }, half: { x: 0.3, z: 0.3 } };
    expect(surfaceTopUnder([low, high], { x: 0.2, z: -0.2 }, 1.2)).toBeCloseTo(0.9, 6);
    expect(surfaceTopUnder([high, low], { x: 0.2, z: -0.2 }, 1.2)).toBeCloseTo(0.9, 6);
  });

  it('needs the tape inside the footprint, not merely near it', () => {
    const outside = { x: cart.centre.x + cart.half.x + 0.05, z: cart.centre.z };
    expect(surfaceTopUnder([...SURFACES, ...SKILL_SURFACES], outside, 0.9)).toBe(0);
  });
});
