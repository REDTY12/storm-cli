import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { parseArgs, Weather } from './storm.mjs';

const cli = fileURLToPath(new URL('./storm.mjs', import.meta.url));
const expectedVersion = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

test('presets and explicit values work regardless of argument order', () => {
  assert.equal(parseArgs([]).mode, 'storm');
  assert.equal(parseArgs(['--mode', 'drizzle']).intensity, 2);
  const options = parseArgs(['--wind', '-2', '--intensity', '9', '--mode', 'rain', '--duration', '.2']);
  assert.equal(options.wind, -2);
  assert.equal(options.intensity, 9);
  assert.equal(options.duration, 0.2);
  assert.equal(parseArgs(['--no-flash']).lightning, false);
});

test('rejects unknown, missing, nonfinite and out-of-range arguments', () => {
  for (const args of [
    ['--oops'], ['toString', '1'], ['--mode'], ['--mode', 'toString'], ['--mode', 'snow'],
    ['--wind', '4'], ['--intensity', '0'], ['--intensity', '2.5'],
    ['--duration', 'NaN'], ['--duration', 'Infinity'], ['--duration', '-1'],
    ['--duration', ''], ['--intensity', '--no-color'],
  ]) assert.throws(() => parseArgs(args), Error, args.join(' '));
});

test('animation stays within the terminal after resizing and wind changes', () => {
  const weather = new Weather(parseArgs([]));
  for (const [columns, rows] of [[80, 24], [40, 12], [10, 4], [2, 2], [1, 1]]) {
    weather.resize(columns, rows);
    for (let frame = 0; frame < 180; frame++) {
      weather.options.wind = frame % 7 - 3;
      weather.options.intensity = frame % 10 + 1;
      weather.advance(1 / 24);
      const lines = weather.render().split('\n');
      assert.equal(lines.length, rows);
      assert.ok(lines.every(line => line.length <= Math.max(1, columns - 1)));
      assert.match(lines.join(''), /^[\x20-\x7e]*$/);
    }
  }
});

test('lightning appears in storms and --no-flash disables it', () => {
  for (const [args, expected] of [[[], true], [['--no-flash'], false], [['--mode', 'rain'], false]]) {
    const weather = new Weather(parseArgs(args), () => 0.5);
    weather.nextBolt = 0;
    weather.advance(0.1);
    assert.equal(weather.lightning.active, expected);
    if (expected) {
      assert.ok(weather.lightning.points.length > 0);
      assert.ok(weather.lightning.points.some(point => point.depth > 0));
      const colored = weather.render({ color: true });
      assert.equal(colored.replace(/\x1b\[[0-9;]*m/g, ''), weather.render());
      assert.ok(colored.includes('\x1b[1;38;2;235;240;255m'));
      weather.advance(3);
      assert.equal(weather.lightning.active, false);
    }
  }
});

test('lightning fades by changing both glyphs and color without adding labels', () => {
  const weather = new Weather(parseArgs([]), () => 0.5);
  weather.lightning.strike(weather.width, weather.height);
  weather.lightning.advance(weather.lightning.growthDuration);
  const bright = weather.render({ color: true });
  assert.ok(bright.includes('@'));
  weather.lightning.advance(weather.lightning.fadeDuration * 0.85);
  const dim = weather.render({ color: true });
  assert.notEqual(bright, dim);
  assert.ok(!dim.includes('@'));
  assert.doesNotMatch(weather.render(), /[A-Za-z0-9]/);
});

test('scene has no clouds and a channel point occupies one terminal cell', () => {
  const weather = new Weather(parseArgs(['--wind', '0']), () => 0.5);
  weather.drops = [];
  assert.match(weather.render(), /^[ \n]*$/);
  weather.lightning.strike(weather.width, weather.height);
  const rows = weather.render().split('\n');
  const root = weather.lightning.points[0];
  assert.equal(rows[root.y][root.x], '@');
  assert.equal(rows.join('').replaceAll(' ', ''), '@');
});

test('CLI pipes one plain frame, prints help and exits 1 on bad input', () => {
  const frame = spawnSync(process.execPath, [cli], { encoding: 'utf8' });
  assert.equal(frame.status, 0, frame.stderr);
  assert.doesNotMatch(frame.stdout, /[A-Za-z0-9]/);
  assert.ok(!frame.stdout.includes('\x1b'));
  assert.equal(frame.stdout.replace(/\n$/, '').split('\n').length, 24);
  const help = spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage:/);
  const version = spawnSync(process.execPath, [cli, '--version'], { encoding: 'utf8' });
  assert.equal(version.status, 0, version.stderr);
  assert.equal(version.stdout, expectedVersion + '\n');
  const invalid = spawnSync(process.execPath, [cli, '--wind', '99'], { encoding: 'utf8' });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Invalid value/);
  const imported = spawnSync(process.execPath, ['--input-type=module', '-'], {
    input: `await import(${JSON.stringify(new URL('./storm.mjs', import.meta.url).href)});`,
    encoding: 'utf8',
  });
  assert.equal(imported.status, 0, imported.stderr);
  assert.equal(imported.stdout, '');
});
