import RAPIER from '@dimforge/rapier3d-compat';
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Box } from './layout';

const STEP = 1 / 120;
const GRAVITY = -9.81;
const WAKE_DISTANCE = 0.14;
const IMPACT_THRESHOLD = 0.035;
const SUPPORT_IMPULSE = 0.012;
const CONTACT_COOLDOWN = 0.09;
const MIX_COOLDOWN = 0.025;

type ImpactSound = 'tape-clack' | 'tape-impact';
type BodyEntry = {
  body: RAPIER.RigidBody;
  collider: RAPIER.ColliderHandle;
  fixed: boolean;
  wasAsleep: boolean;
  lastImpact: number;
};

export async function createTapePhysics(boxes: readonly Box[], dimensions: RAPIER.Vector) {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = STEP;
  world.integrationParameters.numSolverIterations = 8;
  world.integrationParameters.allowedLinearError = 0.0003;
  world.integrationParameters.maxCcdSubsteps = 3;

  for (const { min, max } of boxes) {
    const halfX = (max.x - min.x) / 2;
    const halfY = (max.y - min.y) / 2;
    const halfZ = (max.z - min.z) / 2;
    if (!(halfX > 0 && halfY > 0 && halfZ > 0)) continue;
    world.createCollider(RAPIER.ColliderDesc.cuboid(halfX, halfY, halfZ)
      .setTranslation(min.x + halfX, min.y + halfY, min.z + halfZ)
      .setFriction(0.72));
  }

  const bodies = new Map<number, BodyEntry>();
  const byCollider = new Map<RAPIER.ColliderHandle, BodyEntry>();
  const contacts = new RAPIER.EventQueue(true);
  let previousForces = new Map<string, number>();
  let forces = new Map<string, number>();
  let simulationTime = 0;
  let lastImpact = -Infinity;
  let accumulator = 0;
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  const unitScale = new Vector3(1, 1, 1);
  const pose = new Matrix4();
  const strongest: { force: number; source?: BodyEntry; other?: BodyEntry } = { force: 0 };

  const take = (id: number): void => {
    const entry = bodies.get(id);
    if (!entry) return;
    const removed = entry.body.translation();
    bodies.delete(id);
    byCollider.delete(entry.collider);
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

  const put = (id: number, matrix: Matrix4, fixed = false, asleep = false): void => {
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
    const body = world.createRigidBody(descriptor);
    const shape = RAPIER.ColliderDesc.cuboid(
      dimensions.x / 2, dimensions.y / 2, dimensions.z / 2,
    ).setDensity(950).setFriction(0.76).setRestitution(0);
    if (!fixed) {
      shape.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(SUPPORT_IMPULSE);
    }
    const collider = world.createCollider(shape, body).handle;
    const entry: BodyEntry = { body, collider, fixed, wasAsleep: asleep, lastImpact: -Infinity };
    bodies.set(id, entry);
    byCollider.set(collider, entry);
  };

  const dampRebound = (entry: BodyEntry | undefined): void => {
    if (!entry || entry.fixed) return;
    const velocity = entry.body.linvel();
    // Thin shells settle after a support hit while still carrying sideways momentum.
    if (velocity.y > 0.075) {
      entry.body.setLinvel({ x: velocity.x, y: Math.min(velocity.y * 0.10, 0.055), z: velocity.z }, false);
    }
  };

  const readContact = (event: RAPIER.TempContactForceEvent): void => {
    const a = event.collider1();
    const b = event.collider2();
    const force = event.totalForceMagnitude();
    const first = byCollider.get(a);
    const second = byCollider.get(b);
    if (force >= SUPPORT_IMPULSE && Math.abs(event.maxForceDirection().y) > 0.5) {
      dampRebound(first);
      dampRebound(second);
    }
    if (force < IMPACT_THRESHOLD) return;
    const key = a < b ? a + ':' + b : b + ':' + a;
    forces.set(key, force);
    if (force <= strongest.force || simulationTime - lastImpact < MIX_COOLDOWN) return;
    const previous = previousForces.get(key);
    // Sustained supporting pressure should stay quiet.
    if (previous !== undefined && force < Math.max(0.075, previous * 1.85)) return;
    const source = first && !first.fixed ? first : second;
    if (!source || source.fixed || simulationTime - source.lastImpact < CONTACT_COOLDOWN) return;
    strongest.force = force;
    strongest.source = source;
    strongest.other = source === first ? second : first;
  };

  return {
    put,
    take,
    moving(id: number): boolean {
      const entry = bodies.get(id);
      return Boolean(entry && !entry.fixed && !entry.body.isSleeping());
    },
    step(
      dtMs: number,
      onPose: (id: number, matrix: Matrix4) => void,
      onImpact?: (sound: ImpactSound, force: number, at: RAPIER.Vector) => void,
    ): void {
      accumulator += Math.min(Math.max(0, dtMs), 50) / 1000;
      if (accumulator < STEP) return;
      while (accumulator >= STEP) {
        world.step(contacts);
        accumulator -= STEP;
        simulationTime += STEP;
        strongest.force = 0;
        contacts.drainContactForceEvents(readContact);
        const usedForces = previousForces;
        previousForces = forces;
        forces = usedForces;
        forces.clear();
        const { source, other, force } = strongest;
        if (force && source && onImpact) {
          lastImpact = source.lastImpact = simulationTime;
          if (other && !other.fixed) other.lastImpact = simulationTime;
          onImpact(other ? 'tape-clack' : 'tape-impact', force, source.body.translation());
        }
      }
      for (const [id, entry] of bodies) {
        if (entry.fixed) continue;
        const asleep = entry.body.isSleeping();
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
    },
  };
}
