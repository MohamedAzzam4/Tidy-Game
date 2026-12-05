# Golden frames

The approved pre-T1.6 look, captured at commit `ca44a65`: the four presets the
probe measures (`01_room`, `02_pile`, `04_shelf`, `05_macro`) at both viewports.

This exists so "the look did not move" is one command and a number per frame,
instead of a claim someone has to rebuild by hand from an old commit.

## Regenerate

```
cd threejs
npx playwright test tests/visual/probe.spec.ts --project=1280x800 --project=1920x1080
python3 scripts/frame-diff.py tests/visual/shots/t1.2/1280x800 --write
python3 scripts/frame-diff.py tests/visual/shots/t1.2/1920x1080 --write
```

Only do this when the look has been approved to change. Regenerating the
baseline to make a diff go away destroys the only record of what was approved.

## Diff

```
cd threejs
python3 scripts/frame-diff.py tests/visual/shots/t1.2/1280x800
python3 scripts/frame-diff.py tests/visual/shots/t1.2/1920x1080
```

Each frame prints its differing pixel count and its maximum channel delta, and
the command exits non-zero if any frame differs. A zero is meaningful: point it
at a deliberately wrong baseline and the same command reports around half a
million differing pixels, so "identical" cannot come from a pipeline that
stopped rendering.

## Expected to change at T1.6

T1.6 replaces the room shell, walls, floor, desk and shelf carcasses. The frames
below that point are *expected* to differ, and a diff is a question ("what
changed, and is it only the room?") rather than a regression. The room is the
only thing that may change before the look verdict; a diff that moves tape
colours, ink or lighting is a real regression.
