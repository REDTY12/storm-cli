import test from 'node:test';
import assert from 'node:assert/strict';
import { Lightning } from './lightning.mjs';

test('channel grows progressively along the path and its branches', () => {
  const lightning = new Lightning(() => 0.5);
  lightning.strike(79, 24);
  const visible = () => lightning.points.filter(point => lightning.lightAt(point) > 0).length;
  const start = visible();
  lightning.advance(lightning.growthDuration * 0.4);
  const middle = visible();
  lightning.advance(lightning.growthDuration * 0.6);
  assert.equal(lightning.phase, 'fade');
  assert.ok(start < middle && middle < visible());
  assert.equal(visible(), lightning.points.length);
  assert.ok(lightning.points.some(point => point.depth > 0));
  const trunk = lightning.points.filter(point => point.depth === 0);
  assert.ok(trunk.at(-1).y > trunk[0].y);
  assert.ok(new Set(trunk.map(point => point.x)).size > 3);
});

test('fade, dark gap and restrike preserve the channel with weaker branches', () => {
  const lightning = new Lightning(() => 0.5);
  lightning.strike(79, 24);
  const channel = lightning.points;
  const trunk = channel.find(point => point.depth === 0 && point.distance > 0);
  const branch = channel.find(point => point.depth === 1);
  lightning.advance(lightning.growthDuration);
  const bright = lightning.lightAt(trunk);
  const branchRatio = lightning.lightAt(branch) / bright;
  lightning.advance(lightning.fadeDuration * 0.5);
  assert.ok(lightning.lightAt(trunk) < bright);
  lightning.advance(lightning.fadeDuration * 0.5);
  assert.equal(lightning.phase, 'gap');
  assert.ok(channel.every(point => lightning.lightAt(point) === 0));
  lightning.advance(lightning.gapDuration);
  assert.equal(lightning.phase, 'restrike');
  assert.equal(lightning.points, channel);
  assert.equal(lightning.lightAt(trunk), bright);
  assert.ok(lightning.lightAt(branch) / bright < branchRatio);
  lightning.advance(10);
  assert.equal(lightning.active, false);
  assert.deepEqual(lightning.points, []);
});

test('occasional strikes include several repeat pulses', () => {
  const lightning = new Lightning(() => 0.2);
  lightning.strike(79, 24);
  assert.ok(lightning.remainingPulses >= 2);
  const channel = lightning.points;
  lightning.advance(lightning.growthDuration + lightning.fadeDuration);
  lightning.advance(lightning.gapDuration);
  assert.equal(lightning.pulse, 1);
  lightning.advance(lightning.pulseDuration + lightning.gapDuration);
  assert.equal(lightning.phase, 'restrike');
  assert.equal(lightning.pulse, 2);
  assert.equal(lightning.points, channel);
});

test('all generated paths stay within small, wide and tall terminals', () => {
  let state = 1234567;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const lightning = new Lightning(random);
  for (const [width, height] of [[1, 1], [1, 20], [2, 2], [79, 24], [160, 50], [10, 100]]) {
    for (let strike = 0; strike < 20; strike++) {
      lightning.strike(width, height);
      assert.ok(lightning.points.length > 0);
      for (const point of lightning.points) {
        assert.ok(point.x >= 0 && point.x < width && point.y >= 0 && point.y < height);
        assert.ok(Number.isInteger(point.x) && Number.isInteger(point.y));
        assert.ok(point.distance >= 0 && Number.isFinite(point.distance));
        assert.ok(point.depth >= 0 && point.depth <= 4);
      }
    }
  }
  lightning.reset();
  assert.equal(lightning.active, false);
});
