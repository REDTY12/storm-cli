# Storm CLI

ASCII rain and branching lightning in your terminal. Quiet rain, a cold blue palette, gradual lightning growth, fading and repeat strikes. No sound, clouds or status overlay.

![Storm CLI preview](docs/preview.png)

Requires **Node.js 22+**. No npm dependencies. The same JavaScript runs on x86_64, ARM64 and other architectures supported by Node.js.

## Install

Download packages from [GitHub Releases](https://github.com/REDTY12/storm-cli/releases/latest).

### Debian, Ubuntu and Linux Mint

Download the [DEB package](https://github.com/REDTY12/storm-cli/releases/download/v1.0.2/storm-cli_1.0.2_all.deb) in your browser and open a terminal in the download folder:

```sh
sudo apt install ./storm-cli_1.0.2_all.deb
storm
```

### Fedora and other RPM distributions

Download the [RPM package](https://github.com/REDTY12/storm-cli/releases/download/v1.0.2/storm-cli-1.0.2.noarch.rpm) in your browser and open a terminal in the download folder:

```sh
sudo dnf install ./storm-cli-1.0.2.noarch.rpm
storm
```

Packages declare a dependency on Node.js 22+. If your distribution ships an older Node.js, install a supported version first and use the universal archive below.

### Arch Linux and derivatives

Download the [Arch package](https://github.com/REDTY12/storm-cli/releases/download/v1.0.2/storm-cli-1.0.2-1-any.pkg.tar.zst) in your browser and open a terminal in the download folder. Install with pacman; no AUR account, helper or curl is required:

```sh
sudo pacman -U ./storm-cli-1.0.2-1-any.pkg.tar.zst
storm
```

The PKGBUILD and `.SRCINFO` are also included for building locally:

```sh
git clone https://github.com/REDTY12/storm-cli.git
cd storm-cli/packaging/aur
makepkg -si
storm
```

### Universal Linux archive

Download the [universal archive](https://github.com/REDTY12/storm-cli/releases/download/v1.0.2/storm-cli-1.0.2.tar.gz) in your browser and open a terminal in the download folder. Works on other distributions with Node.js 22+, including installations using a user-managed Node.js version. No administrator access needed:

```sh
tar -xzf storm-cli-1.0.2.tar.gz
cd storm-cli-1.0.2
node storm.mjs
```

Run the program directly from the extracted directory. No installer or administrator access is needed. Native packages provide the `storm` command through your distribution's package manager.

Release files include `SHA256SUMS`. After downloading it alongside your package, verify with `sha256sum --ignore-missing --check SHA256SUMS`.

Packages installed through a package manager can be removed with `sudo pacman -R storm-cli`, `sudo apt remove storm-cli` or `sudo dnf remove storm-cli`, respectively.

## Use

```sh
storm
storm --mode drizzle
storm --mode rain --intensity 6 --wind -2
storm --duration 60
storm --no-color --no-flash
storm --help
storm --version
```

| Key | Action |
| --- | --- |
| `q` / `Ctrl+C` | Quit |
| Space | Pause / resume |
| `+` / `-` | Rain intensity |
| Left / right | Wind |

`--intensity` accepts integers 1–10; `--wind` accepts integers −3–3. Duration includes time spent paused. Lightning appears in storm mode; `--no-flash` disables it. `NO_COLOR` disables colors. Redirecting output or using `TERM=dumb` prints one plain still frame. The terminal screen and input mode are restored on exit.

## Development and packaging

```sh
node storm.mjs
npm test
npm run release:build
npm run release:check
```

The JavaScript tools in `scripts/` are for maintainers building and checking releases; users do not need to run them. Packaging requires Linux, GNU tar and libarchive's `bsdtar`. The builder downloads a pinned, SHA-256-verified nFPM binary for creating Arch/DEB/RPM packages. It creates release archives, packages, checksums and AUR metadata in `dist/` and `packaging/aur/`. Native packages use a direct link to the Node.js CLI, without a shell launcher or install hooks. Package checks extract all formats and exercise the installed command in a temporary prefix. Tags named `vX.Y.Z` trigger the GitHub release workflow.

## License and credits

MIT; see [LICENSE](LICENSE). Branch generation and brightness falloff are adapted from [Tempest](https://github.com/Feeeeddmmmeee/tempest) by Feeeeddmmmeee. Its copyright and MIT license are preserved in [LICENSE.tempest](LICENSE.tempest).
