# Hardware FPS run

The FPS gate is the one number CI cannot produce: a software renderer cannot
pass or fail it. `plan.md` §11 puts it on the user's own machine at gates G2
and G4: **frame-time p95 over 60 s at 1920x1080, DPR 1, full board, idle and
dragging**, with hardware, browser build and numbers recorded here.

The drag half does not exist until T2.3 (there is no drag yet), so the G2 run
covers the idle half only. The G4 run repeats it with dragging.

## Local gameplay baseline, 2026-12-06

Two short hardware-accelerated Chrome runs of the 512-tape development build
at 1280 × 720, DPR 1, on an Intel i7-13650HX and NVIDIA RTX 4060 Laptop GPU.
The active segment picked up and dropped 11 tapes per run.

| Measure | Idle | Repeated drops |
| --- | ---: | ---: |
| Average FPS | 26–27 | 19–23 |
| Frame time p95 | 49.5–50.1 ms | 58.5–66.6 ms |
| Average Chrome CPU share across 20 logical processors, second run | 7.5% | 7.2% |
| Average Chrome GPU 3D engine use, second run | 15% | 20% |

Chrome's private working set ranged from 285 to 440 MiB. Dedicated video
memory was about 300–320 MiB, and the Vite process used 53–83 MiB of private
working set. This snapshot predates the final foley and rebound tuning and
covers a shorter window and lower resolution than the hardware gate below.

## What the number is

- **Budget**: 60 FPS at 1080p = 16.7 ms per frame. The gate reads **p95 frame
  time <= 16.7 ms** (p95 FPS >= 60), and the worst single frame should stay
  under about 33 ms so a hitch is visible as a hitch and not as the average.
- A 60 Hz panel caps the measurement at 60 FPS. On such a display 59-60 means
  "no dropped frames", not "no headroom"; say which panel you ran on.
- The frame measured is the shipped pipeline, ink composite pass included.

## Steps

1. In the repository, once: `cd threejs && npm install`. Then `npm run dev`,
   which prints `http://localhost:3100`.
2. Set Windows display scaling to 100% (Settings > Display > Scale). The gate
   is DPR 1; the probe forces pixel ratio 1, but a scaled window is still not
   a 1920x1080 window.
3. Open Chrome at `http://localhost:3100/?probe=1`. This is the full board:
   the room with all 530 tapes, the same scene the look is judged on.
4. Press F11 and size the window to 1920x1080. In the console, check
   `window.innerWidth` and `window.innerHeight` read 1920 and 1080, and
   `window.devicePixelRatio` reads 1.
5. Press F12, open the Console, paste the block below, press Enter. Leave the
   window focused and do not move the mouse. It runs about 65 s and then
   prints one line.
6. Run it a second time after typing `__probe.setCamera('05_macro')` and
   pressing Enter: the macro camera is the closest look at the tapes and the
   most expensive frame.
7. Send back the two printed lines, plus `chrome://version` (Chrome build),
   the GPU name from `chrome://gpu`, and the screen resolution and refresh
   rate.

```js
(async () => {
  const p = window.__probe;
  p.setCamera('01_room');
  const frames = [];
  let last = performance.now();
  const t0 = last;
  await new Promise((done) => {
    const tick = () => {
      const now = performance.now();
      frames.push(now - last);
      last = now;
      if (now - t0 < 63000) requestAnimationFrame(tick);
      else done();
    };
    requestAnimationFrame(tick);
  });
  const warm = frames.slice(180).sort((a, b) => a - b); // drop ~3 s of warm-up
  const pct = (q) => warm[Math.min(warm.length - 1, Math.floor(warm.length * q))];
  const mean = warm.reduce((sum, value) => sum + value, 0) / warm.length;
  console.log(JSON.stringify({
    frames: warm.length,
    meanFps: +(1000 / mean).toFixed(1),
    p50FrameMs: +pct(0.5).toFixed(2),
    p95FrameMs: +pct(0.95).toFixed(2),
    p95Fps: +(1000 / pct(0.95)).toFixed(1),
    worstFrameMs: +warm[warm.length - 1].toFixed(1),
  }));
})();
```

## Recording

Copy the block and fill it in. One block per run, one run per gate.

```
Gate:            G2 / G4
Date:
Hardware:        (laptop model, CPU, GPU)
Browser:         Chrome <version>, Windows <version>
Display:         <resolution> @ <Hz>, scaling 100%
Camera 01_room:  frames __, mean __ FPS, p50 __ ms, p95 __ ms (__ FPS), worst __ ms
Camera 05_macro: frames __, mean __ FPS, p50 __ ms, p95 __ ms (__ FPS), worst __ ms
Verdict:         pass if p95 <= 16.7 ms
Notes:           (anything that hitched: a window in front, a background update)
```

CI keeps its own software-renderer budgets in `T-PERF` (draw calls <= 400,
triangles <= 900k, instanced tape draw calls <= 5, boot < 5 s). Those gate
every commit; this file records the hardware number and never gates CI.
