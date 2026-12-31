import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { ensureNfpm } from './ensure-nfpm.mjs';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Release version must be X.Y.Z.');
process.env.STORM_VERSION = version;
mkdirSync('dist', { recursive: true });
mkdirSync('packaging/aur', { recursive: true });
rmSync('.release/source', { recursive: true, force: true });
const name = `storm-cli-${version}`;
const source = resolve('.release/source', name);
const files = ['storm.mjs', 'lightning.mjs', 'package.json', 'README.md', 'LICENSE', 'LICENSE.tempest', 'man/storm.1', 'docs/preview.png'];
for (const file of files) {
  const destination = resolve(source, file);
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(file, destination);
  chmodSync(destination, file === 'storm.mjs' ? 0o755 : 0o644);
}
function archive(directory, entry, output) {
  const tar = execFileSync('tar', ['--sort=name', '--mtime=@0', '--owner=0', '--group=0', '--numeric-owner', '--format=ustar', '-cf', '-', '-C', directory, entry], { maxBuffer: 8 * 1024 * 1024 });
  writeFileSync(output, gzipSync(tar, { level: 9 }));
}
const sourceArchive = resolve('dist', `${name}.tar.gz`);
archive(resolve('.release/source'), name, sourceArchive);
const sha256 = createHash('sha256').update(readFileSync(sourceArchive)).digest('hex');
const url = `https://github.com/REDTY12/storm-cli/releases/download/v${version}/${name}.tar.gz`;
const pkgbuild = [
  '# Maintainer: REDTY12 <154967456+REDTY12@users.noreply.github.com>',
  'pkgname=storm-cli', `pkgver=${version}`, 'pkgrel=1',
  "pkgdesc='ASCII rain and branching lightning in your terminal'",
  "arch=('any')", "url='https://github.com/REDTY12/storm-cli'", "license=('MIT')",
  "depends=('nodejs>=22')", "options=('!debug' '!strip')",
  `source=("${url}")`, `sha256sums=('${sha256}')`, '',
  'check() {', '  cd "$srcdir/$pkgname-$pkgver"',
  '  node storm.mjs --version', '  node storm.mjs --help > /dev/null', '}', '',
  'package() {', '  cd "$srcdir/$pkgname-$pkgver"',
  '  install -Dm755 storm.mjs "$pkgdir/usr/share/storm-cli/storm.mjs"',
  '  install -Dm644 lightning.mjs "$pkgdir/usr/share/storm-cli/lightning.mjs"',
  '  install -Dm644 package.json "$pkgdir/usr/share/storm-cli/package.json"',
  '  install -Dm644 LICENSE "$pkgdir/usr/share/licenses/storm-cli/LICENSE"',
  '  install -Dm644 LICENSE.tempest "$pkgdir/usr/share/licenses/storm-cli/LICENSE.tempest"',
  '  install -Dm644 README.md "$pkgdir/usr/share/doc/storm-cli/README.md"',
  '  install -Dm644 docs/preview.png "$pkgdir/usr/share/doc/storm-cli/docs/preview.png"',
  '  install -Dm644 man/storm.1 "$pkgdir/usr/share/man/man1/storm.1"',
  '  install -dm755 "$pkgdir/usr/bin"',
  '  ln -s ../share/storm-cli/storm.mjs "$pkgdir/usr/bin/storm"', '}', '',
].join('\n');
writeFileSync('packaging/aur/PKGBUILD', pkgbuild);
writeFileSync('packaging/aur/.SRCINFO', [
  'pkgbase = storm-cli', '\tpkgdesc = ASCII rain and branching lightning in your terminal',
  `\tpkgver = ${version}`, '\tpkgrel = 1', '\turl = https://github.com/REDTY12/storm-cli',
  '\tarch = any', '\tlicense = MIT', '\tdepends = nodejs>=22',
  '\toptions = !debug', '\toptions = !strip', `\tsource = ${url}`, `\tsha256sums = ${sha256}`,
  '', 'pkgname = storm-cli', '',
].join('\n'));
archive(resolve('packaging'), 'aur', resolve('dist', `${name}-aur.tar.gz`));

const nfpm = await ensureNfpm();
for (const [packager, filename] of [['deb', `storm-cli_${version}_all.deb`], ['rpm', `${name}.noarch.rpm`], ['archlinux', `${name}-1-any.pkg.tar.zst`]]) {
  execFileSync(nfpm, ['package', '--config', 'packaging/nfpm.yaml', '--packager', packager, '--target', resolve('dist', filename)], { stdio: 'inherit' });
}
const artifacts = [`${name}.tar.gz`, `${name}-aur.tar.gz`, `storm-cli_${version}_all.deb`, `${name}.noarch.rpm`, `${name}-1-any.pkg.tar.zst`].sort();
writeFileSync('dist/SHA256SUMS', artifacts.map(file => `${createHash('sha256').update(readFileSync(resolve('dist', file))).digest('hex')}  ${file}\n`).join(''));
console.log(`Built ${artifacts.length} artifacts for storm-cli ${version}.`);
