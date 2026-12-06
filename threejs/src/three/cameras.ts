import * as THREE from 'three';
import { DIAGNOSTIC_CAMERAS, STATIONS, type CameraPreset } from './layout';

/**
 * Camera presets: the six approved diagnostic shots and the four player
 * stations, applied through one function so a preset cannot drift between the
 * probe, the debug surface and the game.
 *
 * The transforms themselves live in `layout.ts`, which is the only placement
 * source in this build. This module is the behaviour, not a second copy of the
 * numbers.
 */

export { STATIONS };
export type { CameraPreset };

/** The six approved shots, `room.gd:1204-1212`, used verbatim. */
export const PRESETS: readonly CameraPreset[] = DIAGNOSTIC_CAMERAS;

export const PRESET_NAMES = PRESETS.map((preset) => preset.name) as readonly string[];

/**
 * Who is writing the camera this frame (T3.1b).
 *
 * `'preset'` is a diagnostic camera: it frames a shot, it is not a body, and it
 * is what the page boots into so the approved frames are unaffected. `'player'`
 * is the walker's eye, which owns position and rotation every frame while it is
 * the mode. The switch is explicit: `setCamera` makes it `'preset'`, and asking
 * for `'player'` hands the camera back to the walker, which snaps to the eye on
 * the next frame.
 */
export type CameraMode = 'player' | 'preset';

export interface CameraModeState {
  mode(): CameraMode;
  set(next: CameraMode): void;
}

export const createCameraMode = (initial: CameraMode = 'preset'): CameraModeState => {
  let mode: CameraMode = initial;
  return { mode: () => mode, set: (next) => { mode = next; } };
};

export function presetByName(name: string): CameraPreset {
  const preset = PRESETS.find((entry) => entry.name === name);
  if (!preset) {
    throw new Error(`unknown camera preset "${name}"; known: ${PRESET_NAMES.join(', ')}`);
  }
  return preset;
}

/**
 * Point a camera at a preset and update its projection. Both matrices are
 * updated immediately: a caller that reads `camera.matrixWorld` right after
 * this must see the new pose, not the previous frame's.
 */
export function applyPreset(camera: THREE.PerspectiveCamera, preset: CameraPreset | string): void {
  const resolved = typeof preset === 'string' ? presetByName(preset) : preset;
  camera.position.set(...resolved.position);
  camera.fov = resolved.fov;
  camera.up.set(0, 1, 0);
  camera.lookAt(new THREE.Vector3(...resolved.lookAt));
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
}

/** Station names are the player-facing cameras (plan §8). */
export const STATION_NAMES = Object.keys(STATIONS) as readonly (keyof typeof STATIONS)[];
