#!/usr/bin/env python3
"""Copie l'application (source unique : index.html du prototype) vers public/ pour la prod Cloudflare.
- insère la couche de compatibilité /shim.js avant le script de l'application ;
- sert les fichiers sous /files/ au lieu de /_blob/ ;
- ajoute le manifeste PWA."""
import sys, re, pathlib
src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "app/index.html")
root = pathlib.Path(__file__).resolve().parent.parent
s = src.read_text(encoding="utf-8")
s = s.replace('<script>\n/* ====================== Constantes', '<script src="/shim.js"></script>\n<script>\n/* ====================== Constantes', 1)
assert '/shim.js' in s, "point d'insertion du shim introuvable"
assert s.count('"/_blob/"') == 1, "blobUrl introuvable"
s = s.replace('"/_blob/"', '"/files/"')
if 'rel="manifest"' not in s:
    s = s.replace('</title>', '</title>\n<link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials">\n<meta name="theme-color" content="#1e4a72">\n<link rel="icon" href="/icon.svg" type="image/svg+xml">\n<link rel="apple-touch-icon" href="/icon-192.png">', 1)
(root / "public" / "index.html").write_text(s, encoding="utf-8")
(root / "app").mkdir(exist_ok=True)
if src.resolve() != (root / "app" / "index.html").resolve():
    (root / "app" / "index.html").write_text(src.read_text(encoding="utf-8"), encoding="utf-8")
# Module Électricité : copie des scripts app/elec/*.js vers public/elec/
import shutil, hashlib
src_elec = root / "app" / "elec"; dst_elec = root / "public" / "elec"
if src_elec.exists():
    if dst_elec.exists(): shutil.rmtree(dst_elec)
    dst_elec.mkdir(parents=True)
    h = hashlib.sha1()
    for f in sorted(src_elec.glob("*.js")):
        shutil.copy(f, dst_elec / f.name); h.update(f.read_bytes())
    # numéro de version pour forcer le rechargement des scripts après une mise à jour
    idx = root / "public" / "index.html"; t = idx.read_text(encoding="utf-8")
    t = t.replace("<script>\n/* ====================== Constantes", f'<script>window.ELEC_V="{h.hexdigest()[:10]}";</script>\n<script>\n/* ====================== Constantes', 1)
    idx.write_text(t, encoding="utf-8")
print("public/index.html mis à jour")
