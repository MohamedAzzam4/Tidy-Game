import { describe, expect, it } from 'vitest';
import { disposableCount, disposeAll, registerDisposable } from '../../src/three/dispose';

describe('disposal registry', () => {
  it('registers, disposes once and empties', () => {
    let disposed = 0;
    registerDisposable({ dispose: () => { disposed += 1; } });
    expect(disposableCount()).toBe(1);
    disposeAll();
    expect(disposed).toBe(1);
    expect(disposableCount()).toBe(0);
  });
});
