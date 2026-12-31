#!/usr/bin/env node
import { emitKeypressEvents } from 'node:readline';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { Lightning } from './lightning.mjs';

const presets = {
  drizzle: { intensity: 2, wind: 0 },
  rain: { intensity: 5, wind: 0 },
  storm: { intensity: 8, wind: 1 },
};

const help = `storm - bad weather, good terminal

Usage: node storm.mjs [options]

  --mode drizzle|rain|storm   Weather (default: storm)
  --intensity 1..10          Amount of rain
  --wind -3..3               Wind direction and strength
  --duration SECONDS         Stop automatically after this many seconds
  --no-color                Plain ASCII without colors
  --no-flash                Disable lightning
  -h, --help                Show this help
  -v, --version             Show version

Keys: q / Ctrl+C quit | space pause | +/- rain | arrows wind
When output is redirected, prints one still frame.
`;

export function parseArgs(args) {
  const options = { mode: 'storm', color: !('NO_COLOR' in process.env), lightning: true };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') return { help: true };
    if (arg === '--version' || arg === '-v') return { version: true };
    if (arg === '--no-color') { options.color = false; continue; }
    if (arg === '--no-flash') { options.lightning = false; continue; }
    const flags = { '--mode': 'mode', '--intensity': 'intensity', '--wind': 'wind', '--duration': 'duration' };
    if (!Object.hasOwn(flags, arg)) throw new Error(`Unknown option: ${arg}. See --help.`);
    const key = flags[arg];
    const value = args[++i];
    if (value === undefined) throw new Error(`Missing value for ${arg}.`);
    if (key === 'mode') {
      if (!Object.hasOwn(presets, value)) throw new Error('Mode must be drizzle, rain or storm.');
      options.mode = value;
    } else {
      const number = value.trim() === '' ? NaN : Number(value);
      const valid = Number.isFinite(number) && (key === 'duration'
        ? number > 0
        : Number.isInteger(number) && number >= (key === 'wind' ? -3 : 1) && number <= (key === 'wind' ? 3 : 10));
      if (!valid) throw new Error(`Invalid value for ${arg}: ${value}. See --help.`);
      options[key] = number;
    }
  }
  return { ...presets[options.mode], ...options };
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wrap = (value, size) => ((value % size) + size) % size;

export class Weather {
  constructor(options, random = Math.random) {
    this.options = { ...options };
    this.random = random;
    this.time = 0;
    this.drops = [];
    this.lightning = new Lightning(random);
    this.nextBolt = 0.6 + random() * 1.5;
    this.resize(80, 24);
  }

  resize(columns, rows) {
    this.width = Math.max(1, Math.floor(columns) - 1);
    this.height = Math.max(1, Math.floor(rows));
    this.drops = [];
    this.lightning.reset();
    this.populate();
  }

  populate() {
    const target = Math.round(this.width * this.height * this.options.intensity * 0.0025);
    while (this.drops.length < target) {
      this.drops.push({ x: this.random() * this.width, y: this.random() * this.height, speed: 9 + this.random() * 16 });
    }
    this.drops.length = target;
  }

  advance(dt) {
    this.time += dt;
    this.populate();
    this.gust = this.options.wind * (1.1 + Math.sin(this.time * 1.3) * 0.8);
    for (const drop of this.drops) {
      drop.x = wrap(drop.x + this.gust * dt * 12, this.width);
      drop.y += drop.speed * dt;
      if (drop.y >= this.height) {
        drop.y = 0;
        drop.x = this.random() * this.width;
      }
    }
    this.lightning.advance(dt);
    this.nextBolt -= dt;
    if (this.options.mode === 'storm' && this.options.lightning && !this.lightning.active && this.nextBolt <= 0) {
      this.lightning.strike(this.width, this.height);
      this.nextBolt = 2.5 + this.random() * 4.5;
    }
  }

  render({ color = false } = {}) {
    const { width, height, options } = this;
    const grid = Array.from({ length: height }, () => Array(width).fill(' '));
    const styles = Array.from({ length: height }, () => new Uint8Array(width));
    const put = (x, y, char, style) => { grid[y][x] = char; styles[y][x] = style; };
    const gust = this.gust ?? options.wind;
    for (const drop of this.drops) {
      const y = Math.floor(drop.y);
      const x = Math.floor(drop.x);
      if (y < height) {
        put(x, y, y === height - 1 ? '.' : drop.speed > 20 ? ',' : "'", 1);
      }
    }
    if (Math.abs(gust) > 0.3 && height > 1) {
      const count = Math.ceil(Math.abs(gust) * 1.5);
      const direction = Math.sign(gust);
      for (let i = 0; i < count; i++) {
        const x = Math.floor(wrap(i * 29 + this.time * (18 + Math.abs(gust) * 12) * direction, width));
        const y = Math.floor(wrap(i * 5 + Math.sin(this.time + i) * 1.5, height));
        for (let j = 0; j < 3; j++) put(wrap(x + j * direction, width), y, j === 1 ? '~' : '-', 2);
      }
    }
    if (this.lightning.active) {
      const light = Array.from({ length: height }, () => new Float32Array(width));
      const glyphs = '.:=+*%#@';
      for (const point of this.lightning.points) {
        const energy = this.lightning.lightAt(point);
        if (energy < 0.035) continue;
        const level = Math.min(11, Math.floor(energy * 12));
        const char = glyphs[Math.min(glyphs.length - 1, Math.floor(energy * glyphs.length))];
        if (energy <= light[point.y][point.x]) continue;
        light[point.y][point.x] = energy;
        put(point.x, point.y, char, 3 + level);
      }
    }
    if (!color) return grid.map(row => row.join('')).join('\n');

    const palette = [
      '\x1b[0m',
      '\x1b[0;38;2;43;57;72m',
      '\x1b[0;38;2;61;75;97m',
    ];
    for (let level = 0; level < 12; level++) {
      const energy = level / 11;
      const rgb = [90 + 145 * energy, 105 + 135 * energy, 145 + 110 * energy].map(Math.round);
      palette.push(`\x1b[${energy > 0.75 ? 1 : 0};38;2;${rgb.join(';')}m`);
    }
    return grid.map((row, y) => {
      let style = -1;
      let line = '';
      for (let x = 0; x < width; x++) {
        const next = styles[y][x];
        if (next !== style) { line += palette[next]; style = next; }
        line += row[x];
      }
      return line + '\x1b[0m';
    }).join('\n');
  }
}

export async function main(args = process.argv.slice(2)) {
  const options = parseArgs(args);
  if (options.help) { process.stdout.write(help); return; }
  if (options.version) {
    process.stdout.write(JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version + '\n');
    return;
  }
  const weather = new Weather(options);
  const output = process.stdout;
  if (!output.isTTY || process.env.TERM === 'dumb') {
    output.write(weather.render() + '\n');
    return;
  }

  const input = process.stdin;
  const interactive = Boolean(input.isTTY);
  const wasRaw = input.isRaw;
  let paused = false;
  let previous = performance.now();
  const started = previous;

  await new Promise((done, reject) => {
    let timer;
    let stopped = false;
    const restore = () => {
      output.write('\x1b[0m\x1b[?25h\x1b[?1049l');
      if (interactive) input.setRawMode(Boolean(wasRaw));
    };
    const stop = (error) => {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      output.off('resize', resize);
      output.off('error', fail);
      process.off('SIGINT', stop);
      process.off('SIGTERM', terminate);
      process.off('exit', restore);
      if (interactive) { input.off('keypress', keypress); input.pause(); }
      restore();
      if (error instanceof Error) reject(error); else done();
    };
    const fail = error => stop(error);
    const terminate = () => { process.exitCode = 143; stop(); };
    const paint = () => {
      output.write(`\x1b[H${weather.render({ color: options.color }).replaceAll('\n', '\r\n')}\x1b[0m`);
    };
    const resize = () => {
      weather.resize(output.columns || 80, output.rows || 24);
      output.write('\x1b[2J');
      paint();
    };
    const keypress = (text, key = {}) => {
      if (text === 'q' || text === 'Q' || (key.ctrl && ['c', 'd'].includes(key.name))) { stop(); return; }
      if (text === ' ') paused = !paused;
      if (text === '+' || text === '=') weather.options.intensity = clamp(weather.options.intensity + 1, 1, 10);
      if (text === '-') weather.options.intensity = clamp(weather.options.intensity - 1, 1, 10);
      if (key.name === 'left') weather.options.wind = clamp(weather.options.wind - 1, -3, 3);
      if (key.name === 'right') weather.options.wind = clamp(weather.options.wind + 1, -3, 3);
      paint();
    };

    process.once('exit', restore);
    process.once('SIGINT', stop);
    process.once('SIGTERM', terminate);
    output.on('error', fail);
    output.on('resize', resize);
    if (interactive) {
      emitKeypressEvents(input);
      input.setRawMode(true);
      input.on('keypress', keypress);
      input.resume();
    }
    output.write('\x1b[?1049h\x1b[?25l');
    resize();
    timer = setInterval(() => {
      const now = performance.now();
      const dt = Math.min((now - previous) / 1000, 0.1);
      previous = now;
      if (options.duration && (now - started) / 1000 >= options.duration) { stop(); return; }
      if (!paused) weather.advance(dt);
      paint();
    }, 1000 / 24);
  });
}

if (process.argv[1] && process.argv[1] !== '-' && realpathSync(resolve(process.argv[1])) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(`storm: ${error.message}`); process.exitCode = 1; });
}
