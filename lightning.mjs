// Branch geometry adapted from Feeeeddmmmeee/tempest (MIT); see LICENSE.tempest.
const limit = (value, min, max) => Math.min(max, Math.max(min, value));

export class Lightning {
  constructor(random = Math.random) {
    this.random = random;
    this.reset();
  }

  reset() {
    this.points = [];
    this.phase = 'idle';
    this.age = 0;
    this.pulse = 0;
    this.remainingPulses = 0;
    this.distance = 0;
    this.bounds = null;
  }

  get active() { return this.phase !== 'idle'; }

  strike(width, height) {
    this.reset();
    const areaWidth = Math.max(1, Math.floor(width / 3));
    const areaHeight = Math.max(1, Math.floor(height * 0.85));
    const direction = this.random() < 0.5 ? -1 : 1;
    const normal = () => Math.sqrt(-2 * Math.log(Math.max(1e-12, this.random()))) * Math.cos(2 * Math.PI * this.random());
    const nodes = [{ x: 0, y: 0, parent: -1, depth: 0, distance: 0 }];
    const segmentScale = Math.max(0.35, areaHeight / 24);
    const grow = (parent, depth, slope, maxLength = Infinity) => {
      const startDistance = nodes[parent].distance;
      while (nodes.length < 512) {
        const from = nodes[parent];
        const remaining = maxLength - (from.distance - startDistance);
        if (from.y >= areaHeight - 1 || remaining <= 0.01) break;
        slope = 0.6 * slope + normal() * 0.5;
        const dy = Math.min((3 + this.random() * 5) * segmentScale, areaHeight - 1 - from.y, remaining / Math.hypot(slope, 1));
        const x = from.x + slope * dy;
        const y = from.y + dy;
        const next = nodes.length;
        nodes.push({ x, y, parent, depth, distance: from.distance + Math.hypot(x - from.x, dy) });
        const chance = Math.min(0.7, (4 - depth) * 0.1 * 5 / Math.log10(Math.max(10, areaHeight)) ** 3);
        if (depth < 4 && y < areaHeight * 0.85 && this.random() < chance) {
          const forkSlope = (slope > 0 ? -1 : 1) * (2.2 + this.random());
          grow(parent, depth + 1, forkSlope, (areaHeight - from.y) * (0.5 + this.random() * 0.3));
        }
        parent = next;
      }
    };
    if (areaHeight > 1) grow(0, 0, direction * (0.4 + this.random() * 0.4));

    // A small shear supplies an overall lean without straightening the channel.
    for (const node of nodes) node.x += direction * node.y * 0.45;
    const minX = Math.min(...nodes.map(node => node.x));
    const maxX = Math.max(...nodes.map(node => node.x));
    const scaleX = Math.min(1, (areaWidth - 1) / (maxX - minX || 1));
    const usedWidth = Math.min(areaWidth, Math.max(1, Math.ceil((maxX - minX) * scaleX) + 1));
    const offsetX = Math.floor(this.random() * (width - usedWidth + 1));
    const offsetY = Math.floor(this.random() * (height - areaHeight + 1));
    this.bounds = { x: offsetX, y: offsetY, width: usedWidth, height: areaHeight };
    for (const node of nodes) {
      node.x = offsetX + (node.x - minX) * scaleX;
      node.y += offsetY;
    }
    this.points.push({ x: Math.round(nodes[0].x), y: offsetY, depth: 0, distance: 0 });
    for (let i = 1; i < nodes.length; i++) {
      const node = nodes[i];
      const parent = nodes[node.parent];
      const dx = node.x - parent.x;
      const dy = node.y - parent.y;
      const length = Math.hypot(dx, dy);
      node.distance = parent.distance + length;
      this.distance = Math.max(this.distance, node.distance);
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
      for (let j = 0; j <= steps; j++) {
        const t = j / steps;
        this.points.push({
          x: limit(Math.round(parent.x + dx * t), 0, width - 1),
          y: limit(Math.round(parent.y + dy * t), 0, height - 1),
          depth: node.depth,
          distance: parent.distance + length * t,
        });
      }
    }

    this.growthDuration = 0.18 + this.random() * 0.12;
    this.fadeDuration = 0.24 + this.random() * 0.12;
    this.remainingPulses = this.random() < 0.3 ? 2 + Math.floor(this.random() * 2) : 1;
    this.phase = 'grow';
  }

  get phaseDuration() {
    if (this.phase === 'grow') return this.growthDuration;
    if (this.phase === 'fade') return this.fadeDuration;
    if (this.phase === 'gap') return this.gapDuration;
    return this.pulseDuration;
  }

  advance(dt) {
    while (this.active && dt > 0) {
      const step = Math.min(dt, this.phaseDuration - this.age);
      this.age += step;
      dt -= step;
      if (this.age < this.phaseDuration - 1e-9) break;
      this.age = 0;
      if (this.phase === 'grow') this.phase = 'fade';
      else if (this.phase === 'gap') {
        this.phase = 'restrike';
        this.pulse++;
        this.remainingPulses--;
        this.pulseDuration = 0.13 + this.random() * 0.09;
      } else if (this.remainingPulses > 0) {
        this.phase = 'gap';
        this.gapDuration = 0.055 + this.random() * 0.035;
      } else this.reset();
    }
  }

  get intensity() {
    if (!this.active || this.phase === 'gap') return 0;
    if (this.phase === 'grow') return 1;
    return limit(1 - this.age / this.phaseDuration, 0, 1);
  }

  lightAt(point) {
    if (this.phase === 'grow' && point.distance > this.distance * this.age / this.growthDuration) return 0;
    const attenuation = 1 - 0.4 * point.distance / (this.distance || 1);
    const branches = point.depth === 0 ? 1 : this.pulse ? 0.05 : ((5 - point.depth) / 5) ** 2;
    return this.intensity * attenuation * branches;
  }
}
