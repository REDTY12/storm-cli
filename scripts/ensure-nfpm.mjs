import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const version = '2.49.2';
const platforms = {
  x64: ['x86_64', '494554fc9105c0bcea5c5e8e6cb9b4ac155ff5b22f27501c9e9e8d8803ca1c15'],
  arm64: ['arm64', 'c8fbda66464c76d0dff238ac6edbca5d818c14b333a10611f7dd9a492b7cefde'],
};

export async function ensureNfpm() {
  const platform = platforms[process.arch];
  if (process.platform !== 'linux' || !platform) throw new Error('Package builder requires Linux x86_64 or ARM64. The CLI itself is architecture-independent.');
  const directory = resolve('.release/tools', `nfpm-${version}-${platform[0]}`);
  const executable = resolve(directory, 'nfpm');
  if (existsSync(executable)) return executable;
  mkdirSync(directory, { recursive: true });
  const filename = `nfpm_${version}_Linux_${platform[0]}.tar.gz`;
  const response = await fetch(`https://github.com/goreleaser/nfpm/releases/download/v${version}/${filename}`, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`nFPM download failed: HTTP ${response.status}`);
  const archive = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(archive).digest('hex') !== platform[1]) throw new Error('nFPM checksum mismatch.');
  const archivePath = resolve(directory, filename);
  writeFileSync(archivePath, archive);
  execFileSync('tar', ['-xzf', archivePath, '-C', directory, 'nfpm'], { stdio: 'inherit' });
  chmodSync(executable, 0o755);
  return executable;
}
