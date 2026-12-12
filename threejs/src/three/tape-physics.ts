import RAPIER from '@dimforge/rapier3d-compat';
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Box } from './layout';

const STEP = 1 / 120;
const OPENING_STEP = 1 / 60;
const GRAVITY = -9.81;
const WAKE_DISTANCE = 0.14;
const SUPPORT_IMPULSE = 0.012;
const IMPACT_THRESHOLD = SUPPORT_IMPULSE;
const MIN_STRIKE_SPEED = 0.1;

/**
 * The thinnest collider the solver can resolve at a crowded step.
 *
 * At the crowded timestep (1/60 s) a tape moving 1 m/s travels 16.7 mm per
 * step, so a microcassette at the 75% tape size (8.5 mm thick) can pass through
 * a table top in one step if CCD is downgraded. Two guards, both cheap: the
 * collider is never thinner than this, and CCD keeps its substeps whenever a
 * body on the board is thinner than it.
 */
const MIN_COLLIDER_THICKNESS = 0.012;

type ImpactSound = 'tape-clack' | 'tape-impact';
type BodyEntry = {
  body: RAPIER.RigidBody;
  collider: RAPIER.ColliderHandle;
  fixed: boolean;
  wasAsleep: boolean;
  incoming: Vector3;
  incomingStep: number;
  edgeSpeed: number;
};

export async function createTapePhysics(boxes: readonly Box[], dimensions: RAPIER.Vector) {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = STEP;
  world.integrationParameters.numSolverIterations = 8;
  world.integrationParameters.allowedLinearError = 0.0003;
  world.integrationParameters.maxCcdSubsteps = 3;

  /**
   * Add static boxes to the world. A bought prop is furniture that did not exist
   * when the world was built, and rebuilding the world would throw away every
   * loose tape's body, so the world takes new boxes instead (T9.2).
   */
  const addBoxes = (list: readonly Box[]): void => {
    for (const { min, max } of list) {
      const halfX = (max.x - min.x) / 2;
      const halfY = (max.y - min.y) / 2;
      const halfZ = (max.z - min.z) / 2;
      if (!(halfX > 0 && halfY > 0 && halfZ > 0)) continue;
      world.createCollider(RAPIER.ColliderDesc.cuboid(halfX, halfY, halfZ)
        .setTranslation(min.x + halfX, min.y + halfY, min.z + halfZ)
        .setFriction(0.72));
    }
  };
  addBoxes(boxes);

  /** The thinnest format on the board, which decides the CCD substep count. */
  let minThickness = dimensions.z;
  const ccdSubsteps = (): number => (minThickness < MIN_COLLIDER_THICKNESS ? 3 : 1);

  const bodies = new Map<number, BodyEntry>();
  const byCollider = new Map<RAPIER.ColliderHandle, BodyEntry>();
  const byBody = new Map<RAPIER.RigidBodyHandle, BodyEntry>();
  const contacts = new RAPIER.EventQueue(true);
  let previousForces = new Map<string, number>();
  let forces = new Map<string, number>();
  const startingPairs = new Map<string, [number, number]>();
  const lastStrikeStep = new Map<string, number>();
  const strikes = new Map<string, { source: BodyEntry; other?: BodyEntry; force: number }>();
  let stepNumber = 0;
  let accumulator = 0;
  let activeTapes = 0;
  let crowdedStep = false;
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  const unitScale = new Vector3(1, 1, 1);
  const pose = new Matrix4();
  const pairKey = (a: number, b: number): string => a < b ? a + ':' + b : b + ':' + a;

  const captureVelocity = (body: RAPIER.RigidBody): void => {
    const entry = byBody.get(body.handle);
    if (!entry || entry.fixed) return;
    const linear = body.linvel();
    const angular = body.angvel();
    entry.incoming.set(linear.x, linear.y, linear.z);
    entry.edgeSpeed = 0.027 * Math.hypot(angular.x, angular.y, angular.z);
    entry.incomingStep = stepNumber;
  };

  const rememberContact = (a: number, b: number, started: boolean): void => {
    const key = pairKey(a, b);
    if (started) startingPairs.set(key, [a, b]);
    else {
      previousForces.delete(key);
      lastStrikeStep.delete(key);
    }
  };

  const take = (id: number): void => {
    const entry = bodies.get(id);
    if (!entry) return;
    const removed = entry.body.translation();
    bodies.delete(id);
    byCollider.delete(entry.collider);
    byBody.delete(entry.body.handle);
    world.removeRigidBody(entry.body);
    for (const other of bodies.values()) {
      if (other.fixed || !other.body.isSleeping()) continue;
      const neighbour = other.body.translation();
      if (Math.abs(neighbour.y - removed.y) < 0.45 &&
          Math.hypot(neighbour.x - removed.x, neighbour.z - removed.z) < WAKE_DISTANCE) {
        other.body.wakeUp();
      }
    }
  };

  const put = (id: number, matrix: Matrix4, fixed = false, asleep = false,
    launch?: { velocity: RAPIER.Vector; spin: RAPIER.Vector }, dims?: RAPIER.Vector): void => {
    take(id);
    matrix.decompose(position, rotation, scale);
    const descriptor = fixed
      ? RAPIER.RigidBodyDesc.fixed()
      : RAPIER.RigidBodyDesc.dynamic()
        .setSleeping(asleep)
        .setCcdEnabled(true)
        .setLinearDamping(0.45)
        .setAngularDamping(1.1);
    descriptor.setTranslation(position.x, position.y, position.z).setRotation(rotation);
    if (launch) descriptor.setLinvel(launch.velocity.x, launch.velocity.y, launch.velocity.z).setAngvel(launch.spin);
    const body = world.createRigidBody(descriptor);
    // A format may be thinner than the floor: the collider keeps the floor so
    // the solver has something to resolve, and the mesh keeps its real size.
    const size = dims ?? dimensions;
    const shape = RAPIER.ColliderDesc.cuboid(
      size.x / 2, size.y / 2, Math.max(size.z, MIN_COLLIDER_THICKNESS) / 2,
    ).setDensity(950).setFriction(0.76).setRestitution(0);
    if (!fixed) {
      shape.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS | RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setContactForceEventThreshold(SUPPORT_IMPULSE);
    }
    const collider = world.createCollider(shape, body).handle;
    const entry: BodyEntry = {
      body, collider, fixed, wasAsleep: asleep, incoming: new Vector3(), incomingStep: -1, edgeSpeed: 0,
    };
    bodies.set(id, entry);
    byCollider.set(collider, entry);
    byBody.set(body.handle, entry);
  };

  const dampRebound = (entry: BodyEntry | undefined): void => {
    if (!entry || entry.fixed) return;
    const velocity = entry.body.linvel();
    // Thin shells settle after a support hit while still carrying sideways momentum.
    if (velocity.y > 0.075) {
      entry.body.setLinvel({ x: velocity.x, y: Math.min(velocity.y * 0.10, 0.055), z: velocity.z }, false);
    }
  };

  const zeroVelocity = new Vector3();
  const relativeVelocity = new Vector3();
  const strikeSpeed = (a?: BodyEntry, b?: BodyEntry, normal?: RAPIER.Vector): number => {
    const first = a?.incomingStep === stepNumber;
    const second = b?.incomingStep === stepNumber;
    relativeVelocity.subVectors(first ? a.incoming : zeroVelocity, second ? b.incoming : zeroVelocity);
    const speed = normal ? Math.abs(relativeVelocity.dot(normal)) : relativeVelocity.length();
    return speed + (first ? a.edgeSpeed : 0) + (second ? b.edgeSpeed : 0);
  };

  const queueStrike = (key: string, first: BodyEntry | undefined, second: BodyEntry | undefined, force: number): void => {
    const source = first && !first.fixed ? first : second;
    if (!source || source.fixed || force <= (strikes.get(key)?.force ?? 0)) return;
    strikes.set(key, { source, other: source === first ? second : first, force });
  };

  const addContactOnsets = (): void => {
    for (const [key, [a, b]] of startingPairs) {
      const first = byCollider.get(a);
      const second = byCollider.get(b);
      const massA = first && !first.fixed ? first.body.mass() : 0;
      const massB = second && !second.fixed ? second.body.mass() : 0;
      if (!massA && !massB) continue;
      const colliderA = world.getCollider(a);
      const colliderB = world.getCollider(b);
      let speed = 0;
      let foundNormal = false;
      if (colliderA && colliderB) {
        world.contactPair(colliderA, colliderB, (manifold) => {
          foundNormal = true;
          speed = Math.max(speed, strikeSpeed(first, second, manifold.normal()));
        });
      }
      if (!foundNormal) speed = strikeSpeed(first, second);
      if (speed < MIN_STRIKE_SPEED) continue;
      const mass = massA && massB ? (massA * massB) / (massA + massB) : massA || massB;
      // CCD can report a collision before it reports any contact force. Estimate
      // the onset from the incoming normal speed, then keep the stronger measurement.
      queueStrike(key, first, second, Math.max(IMPACT_THRESHOLD, mass * speed));
    }
  };

  const readContact = (event: RAPIER.TempContactForceEvent, recordImpact = true): void => {
    const a = event.collider1();
    const b = event.collider2();
    const force = event.totalForceMagnitude();
    const first = byCollider.get(a);
    const second = byCollider.get(b);
    if (force < SUPPORT_IMPULSE) return;
    const normal = event.maxForceDirection();
    if (Math.abs(normal.y) > 0.5) {
      dampRebound(first);
      dampRebound(second);
    }
    if (!recordImpact) return;
    const key = pairKey(a, b);
    forces.set(key, Math.max(force, forces.get(key) ?? 0));
    if (force < IMPACT_THRESHOLD || force <= (strikes.get(key)?.force ?? 0)) return;

    const previous = previousForces.get(key);
    if (!startingPairs.has(key)) {
      // Ignore a force report echo from the same impact. A new collision bypasses this.
      if (stepNumber - (lastStrikeStep.get(key) ?? -Infinity) <= 2) return;
      if (previous !== undefined && force < Math.max(previous * 1.7, previous + 0.014)) return;
    }
    if (strikeSpeed(first, second, normal) < MIN_STRIKE_SPEED) return;
    queueStrike(key, first, second, force);
  };
  const readSilentContact = (event: RAPIER.TempContactForceEvent): void => readContact(event, false);

  return {
    addBoxes,
    put,
    /** Declare the thinnest format in play, which decides the CCD substeps. */
    setMinThickness(thickness: number): void {
      minThickness = thickness;
    },
    /** What the world is doing, for the microcassette guard and the reviewer. */
    stats(): { minThickness: number; ccdSubsteps: number; bodies: number } {
      return { minThickness, ccdSubsteps: ccdSubsteps(), bodies: bodies.size };
    },
    take,
    moving(id: number): boolean {
      const entry = bodies.get(id);
      return Boolean(entry && !entry.fixed && !entry.body.isSleeping());
    },
    step(
      dtMs: number,
      onPose: (id: number, matrix: Matrix4) => void,
      onImpact?: (sound: ImpactSound, force: number, at: RAPIER.Vector) => void,
      opening = false,
    ): void {
      // Release the opening budget only after the pile has mostly settled.
      const crowded = opening || activeTapes >= (crowdedStep ? 36 : 64);
      const step = crowded ? OPENING_STEP : STEP;
      if (crowdedStep !== crowded) {
        world.timestep = step;
        world.integrationParameters.numSolverIterations = crowded ? 4 : 8;
        world.integrationParameters.maxCcdSubsteps = crowded ? ccdSubsteps() : 3;
        crowdedStep = crowded;
      }
      const frameBudgetMs = crowded ? step * 1_000 : 50;
      accumulator += Math.min(Math.max(0, dtMs), frameBudgetMs) / 1000;
      if (accumulator < step) return;
      while (accumulator >= step) {
        stepNumber += 1;
        if (!onImpact) {
          world.step(contacts);
          accumulator -= step;
          contacts.drainContactForceEvents(readSilentContact);
          contacts.clear();
          previousForces.clear();
          lastStrikeStep.clear();
          continue;
        }
        startingPairs.clear();
        strikes.clear();
        world.forEachActiveRigidBody(captureVelocity);
        world.step(contacts);
        accumulator -= step;
        contacts.drainCollisionEvents(rememberContact);
        contacts.drainContactForceEvents(readContact);
        addContactOnsets();
        const usedForces = previousForces;
        previousForces = forces;
        forces = usedForces;
        forces.clear();
        for (const [key, { source, other, force }] of strikes) {
          lastStrikeStep.set(key, stepNumber);
          onImpact(other ? 'tape-clack' : 'tape-impact', force, source.body.translation());
        }
      }
      activeTapes = 0;
      for (const [id, entry] of bodies) {
        if (entry.fixed) continue;
        const asleep = entry.body.isSleeping();
        if (!asleep) activeTapes += 1;
        if (!asleep || !entry.wasAsleep) {
          const p = entry.body.translation();
          const q = entry.body.rotation();
          position.set(p.x, p.y, p.z);
          rotation.set(q.x, q.y, q.z, q.w);
          onPose(id, pose.compose(position, rotation, unitScale));
        }
        entry.wasAsleep = asleep;
      }
    },
    dispose(): void {
      contacts.free();
      world.free();
      bodies.clear();
      byCollider.clear();
      byBody.clear();
    },
  };
}
