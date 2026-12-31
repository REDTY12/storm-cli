import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdtempSync, mkdirSync, readFileSync, readlinkSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const run = (file, args, options = {}) => execFileSync(file, args, { encoding: 'utf8', ...options });
const temporary = mkdtempSync(join(tmpdir(), 'storm-packages-'));
const extract = (file, destination) => {
  mkdirSync(destination, { recursive: true });
  run('bsdtar', ['-xf', file, '-C', destination]);
};
function checkCommand(command, format) {
  assert.ok(statSync(command).mode & 0o111, `${format}: command is not executable`);
  assert.equal(run(command, ['--version']).trim(), version);
  assert.match(run(command, ['--help']), /--mode/);
  const frame = run(command, [], { env: { ...process.env, TERM: 'dumb' } });
  assert.ok(!frame.includes('\x1b'));
  assert.doesNotMatch(frame, /[A-Za-z0-9]/);
  const invalid = spawnSync(command, ['--wind', '99'], { encoding: 'utf8' });
  assert.equal(invalid.status, 1, invalid.stderr);
}
function checkLicense(path) {
  const license = readFileSync(path, 'utf8');
  for (const notice of ['Copyright (c) 2026 REDTY12', 'Copyright (c) 2026 Feeeeddmmmeee', 'Permission is hereby granted', 'THE SOFTWARE IS PROVIDED "AS IS"']) {
    assert.ok(license.includes(notice), `Missing notice in ${path}: ${notice}`);
  }
}
function checkInstallation(prefix, format) {
  const command = join(prefix, 'bin/storm');
  assert.ok(lstatSync(command).isSymbolicLink(), `${format}: command must directly link to the CLI`);
  assert.equal(readlinkSync(command), '../share/storm-cli/storm.mjs');
  checkCommand(command, format);
  checkLicense(join(prefix, 'share/licenses/storm-cli/LICENSE'));
  assert.ok(!existsSync(join(prefix, 'share/licenses/storm-cli/LICENSE.tempest')));
  assert.ok(existsSync(join(prefix, 'share/man/man1/storm.1')));
  console.log(`PASS ${format}: version, help, plain frame, argument errors, permissions and licenses`);
}
try {
  for (const entry of readFileSync('dist/SHA256SUMS', 'utf8').trim().split('\n')) {
    const [expected, filename] = entry.split(/\s+/);
    assert.equal(createHash('sha256').update(readFileSync(join('dist', filename))).digest('hex'), expected, filename);
  }
  const source = join(temporary, 'source');
  extract(resolve('dist', `storm-cli-${version}.tar.gz`), source);
  const archiveRoot = join(source, `storm-cli-${version}`);
  const sourceFiles = run('bsdtar', ['-tf', resolve('dist', `storm-cli-${version}.tar.gz`)]).trim().split('\n');
  assert.ok(sourceFiles.every(file => !/\.(sh|py)$/.test(file)));
  assert.ok(!existsSync(join(archiveRoot, 'install.sh')));
  assert.ok(!existsSync(join(archiveRoot, 'bin/storm')));
  checkLicense(join(archiveRoot, 'LICENSE'));
  assert.ok(!existsSync(join(archiveRoot, 'LICENSE.tempest')));
  checkCommand(join(archiveRoot, 'storm.mjs'), 'universal archive');
  console.log('PASS universal archive: direct launch, no installer or shell/Python helpers');

  const debParts = join(temporary, 'deb-parts');
  extract(resolve('dist', `storm-cli_${version}_all.deb`), debParts);
  const debData = readdirSync(debParts).find(file => file.startsWith('data.tar'));
  const debControl = readdirSync(debParts).find(file => file.startsWith('control.tar'));
  assert.ok(debData && debControl);
  const debRoot = join(temporary, 'deb-root');
  extract(join(debParts, debData), debRoot);
  const controlRoot = join(temporary, 'deb-control');
  extract(join(debParts, debControl), controlRoot);
  const control = readFileSync(join(controlRoot, 'control'), 'utf8');
  for (const hook of ['preinst', 'postinst', 'prerm', 'postrm']) assert.ok(!existsSync(join(controlRoot, hook)));
  assert.match(control, /Architecture: all/);
  assert.match(control, /Depends: nodejs \(>=\s*22\)/);
  checkInstallation(join(debRoot, 'usr'), 'Debian/Ubuntu .deb');

  const rpmRoot = join(temporary, 'rpm-root');
  extract(resolve('dist', `storm-cli-${version}.noarch.rpm`), rpmRoot);
  checkInstallation(join(rpmRoot, 'usr'), 'RPM package');
  const archArchive = resolve('dist', `storm-cli-${version}-1-any.pkg.tar.zst`);
  const archRoot = join(temporary, 'arch-root');
  extract(archArchive, archRoot);
  const pkginfo = readFileSync(join(archRoot, '.PKGINFO'), 'utf8');
  assert.ok(!existsSync(join(archRoot, '.INSTALL')));
  assert.match(pkginfo, /^pkgname = storm-cli$/m);
  assert.ok(pkginfo.includes(`pkgver = ${version}-1`));
  assert.match(pkginfo, /^arch = any$/m);
  assert.match(pkginfo, /^depend = nodejs>=22$/m);
  checkInstallation(join(archRoot, 'usr'), 'Arch pacman package');
  console.log('PASS release checksums and Debian architecture/dependency metadata');
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
