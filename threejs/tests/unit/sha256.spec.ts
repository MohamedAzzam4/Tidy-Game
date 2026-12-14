import { describe, expect, it } from 'vitest';
import { canonicalJson, hashOfJson, sha256Hex } from '../../src/game/sha256';

/**
 * P03a — the hash the save record carries. The vectors are FIPS 180-4's own, so
 * a wrong round constant or a bad padding shows up immediately rather than as a
 * mystery "hash mismatch" during a save.
 */
describe('sha256 (P03a)', () => {
  it('matches the published vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });

  it('handles a message longer than one block', () => {
    const long = 'a'.repeat(1000);
    expect(sha256Hex(long)).toHaveLength(64);
    expect(sha256Hex(long)).not.toBe(sha256Hex(`${long}b`));
  });

  it('canonical JSON sorts keys at every level and drops undefined', () => {
    expect(canonicalJson({ b: 1, a: { d: [2, { f: 3, e: 4 }], c: null } })).toBe(
      '{"a":{"c":null,"d":[2,{"e":4,"f":3}]},"b":1}',
    );
    expect(canonicalJson({ a: 1, b: undefined })).toBe('{"a":1}');
    expect(hashOfJson({ a: 1, b: 2 })).toBe(hashOfJson({ b: 2, a: 1 }));
    expect(hashOfJson({ a: 1 })).not.toBe(hashOfJson({ a: 2 }));
  });
});
