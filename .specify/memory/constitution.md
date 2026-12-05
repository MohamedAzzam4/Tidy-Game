# Project Constitution — Tidy Tapes 3D (threejs-experiment)

Short form. The full law for agents is `AGENTS.md`; this file is SpecKit's
project memory and must not contradict it.

1. **Look authority is the approved build.** Constants come from
   `docs/references/look-godot-fp.md` (file:line from
   `origin/3d-first-pass`). Prose documents, memory and reviewer claims never
   override a source file.
2. **The user's decisions are fixed rules.** tapes = slots exactly, every
   slot filled, length tuned by cabinet count; silent misfiles; stacking is
   core identity; no new commercial features. Open items (OQ-1, OQ-2) go to
   the user, never self-decided.
3. **Measure, never claim.** No test claim without run output; no visual
   claim without sampled pixels and the sample rectangle; no perf claim
   without measured numbers on named hardware.
4. **Tests must be able to fail.** Spatial and colour checks read rendered
   meshes and rendered pixels, not the config that placed them.
5. **One placement source.** `layout.ts` owns geometry; hand-typed world
   coordinates are a review FAIL.
6. **Branch discipline.** Work only on `threejs-experiment`; other branches
   are read-only references.
