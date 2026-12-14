#!/usr/bin/env bash
# Canli sitede test hesabiyla giris. Sifreli hesap dosyasini kendi age anahtarinla acar, girisi yapar,
# oturum anahtarini ~/.cache/halka/canli-token dosyasina yazar. Sifre ve anahtar ekrana basilmaz.
# Anahtar yolu: HALKA_AGE_KEY (varsayilan ~/.config/age/halka.key). Site: HALKA_URL.
set -euo pipefail
cd "$(dirname "$0")/.."
key="${HALKA_AGE_KEY:-$HOME/.config/age/halka.key}"
[ -f "$key" ] || { echo "age anahtari yok: $key (README > Canlida test hesabi)" >&2; exit 1; }
age -d -i "$key" secrets/canli-test-hesabi.json.age | node scripts/canli-giris.mjs
