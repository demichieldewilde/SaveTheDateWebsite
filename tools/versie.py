"""Zet achter elk eigen CSS- en JS-bestand in index.html een versienummer (?v=...) op basis van de inhoud.

GitHub Pages laat browsers bestanden 10 minuten bewaren. Zonder versienummer kan een gsm dan een nieuwe
index.html combineren met een oude teksten.js of style.css, en toont hij bijvoorbeeld "gegevensHieronder"
in plaats van de tekst. Met een versienummer dat verandert zodra het bestand verandert, laadt de browser
altijd de bijpassende versie.

Gebruik: python tools/versie.py  (voor elke commit)
"""
import hashlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
html = ROOT / "index.html"
tekst = html.read_text(encoding="utf-8")


def stempel(m):
    attr, pad = m.group(1), m.group(2)
    versie = hashlib.sha1((ROOT / pad).read_bytes()).hexdigest()[:8]
    return f'{attr}="{pad}?v={versie}"'


tekst, n = re.subn(r'(href|src)="((?:css|js)/[^"?]+)(?:\?v=[0-9a-f]+)?"', stempel, tekst)
html.write_bytes(tekst.encode("utf-8"))
print(n, "bestanden gestempeld")
