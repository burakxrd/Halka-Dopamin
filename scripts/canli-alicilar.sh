#!/usr/bin/env bash
# secrets/alicilar.txt degisince sifreli hesap dosyasini yeni alici listesiyle yeniden sifreler.
# Dosyayi acabilen biri (Burak) calistirir; acik bilgi diske yazilmaz.
set -euo pipefail
cd "$(dirname "$0")/.."
key="${HALKA_AGE_KEY:-$HOME/.config/age/halka.key}"
f=secrets/canli-test-hesabi.json.age
age -d -i "$key" "$f" | age -a -R secrets/alicilar.txt -o "$f.yeni"
mv "$f.yeni" "$f"
echo "Yeniden sifrelendi: $(grep -c '^age1' secrets/alicilar.txt) alici."
