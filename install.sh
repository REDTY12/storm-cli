#!/bin/sh
set -eu

prefix=${PREFIX:-"$HOME/.local"}
destdir=${DESTDIR:-}
while [ "$#" -gt 0 ]; do
  case "$1" in
    --prefix|--destdir)
      [ "$#" -ge 2 ] || { printf '%s\n' "Missing value for $1" >&2; exit 1; }
      case "$1" in --prefix) prefix=$2 ;; --destdir) destdir=$2 ;; esac
      shift 2 ;;
    -h|--help)
      printf '%s\n' 'Usage: sh install.sh [--prefix /absolute/path] [--destdir /staging/root]'
      exit 0 ;;
    *) printf '%s\n' "Unknown option: $1" >&2; exit 1 ;;
  esac
done
case "$prefix" in /*) ;; *) printf '%s\n' 'Prefix must be an absolute path.' >&2; exit 1 ;; esac
case "$destdir" in ''|/*) ;; *) printf '%s\n' 'DESTDIR must be an absolute path.' >&2; exit 1 ;; esac
if [ -z "$destdir" ]; then
  command -v node >/dev/null 2>&1 || { printf '%s\n' 'Node.js 22+ is required.' >&2; exit 1; }
  [ "$(node -p 'Number(process.versions.node.split(".")[0])')" -ge 22 ] || { printf '%s\n' 'Node.js 22+ is required.' >&2; exit 1; }
fi
source_dir=$(CDPATH= cd "$(dirname "$0")" && pwd)
install -d "$destdir$prefix/bin" "$destdir$prefix/share/storm-cli" "$destdir$prefix/share/licenses/storm-cli" "$destdir$prefix/share/doc/storm-cli/docs" "$destdir$prefix/share/man/man1"
install -m 755 "$source_dir/bin/storm" "$destdir$prefix/bin/storm"
for source_file in storm.mjs lightning.mjs package.json; do
  install -m 644 "$source_dir/$source_file" "$destdir$prefix/share/storm-cli/$source_file"
done
install -m 644 "$source_dir/LICENSE" "$source_dir/LICENSE.tempest" "$destdir$prefix/share/licenses/storm-cli/"
install -m 644 "$source_dir/README.md" "$destdir$prefix/share/doc/storm-cli/README.md"
install -m 644 "$source_dir/docs/preview.png" "$destdir$prefix/share/doc/storm-cli/docs/preview.png"
install -m 644 "$source_dir/man/storm.1" "$destdir$prefix/share/man/man1/storm.1"
printf '%s\n' "Installed storm in $destdir$prefix/bin/storm"
