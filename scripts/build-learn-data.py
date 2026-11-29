#!/usr/bin/env python3
"""Bouwt de lesdata voor de tab Leren: web/public/learn/verses.json en hadith.json.

Alle teksten komen ongewijzigd uit bestaande, herkenbare bronnen. Er wordt
niets zelf vertaald of samengevat:

  Koran (fawazahmed0/quran-api, oorspronkelijk van tanzil.net)
    Arabisch     ara-quransimple       (Tanzil "Simple", met tekens)
    Nederlands   nld-fredleemhuis      (Fred Leemhuis)
    Turks        tur-diyanetisleri     (Diyanet İşleri)

  Hadith (fawazahmed0/hadith-api)
    De 40 hadith van imam an-Nawawi (42 stuks), daarna Sahih al-Bukhari,
    boek 78 "Al-Adab" (goede omgangsvormen). Turks en Engels: een
    Nederlandse vertaling staat niet in deze bron.

De lijst met verzen hieronder is een keuze van verzen over het dagelijks
leven en karakter; de tekst zelf komt altijd uit de bron. Opnieuw draaien:
    python3 scripts/build-learn-data.py
"""

import json
import os
import urllib.request

R = "https://raw.githubusercontent.com/fawazahmed0"
OUT = os.path.join(os.path.dirname(__file__), "..", "web", "public", "learn")

# (soera, eerste vers, laatste vers)
VERSES = [
    (1, 1, 7), (2, 153, 153), (94, 1, 8), (13, 28, 28), (2, 286, 286),
    (49, 13, 13), (53, 39, 40), (3, 139, 139), (17, 23, 24), (39, 53, 53),
    (2, 186, 186), (41, 34, 34), (62, 10, 10), (103, 1, 3), (3, 134, 134),
    (65, 2, 3), (49, 12, 12), (14, 7, 7), (28, 77, 77), (31, 17, 19),
    (2, 152, 152), (16, 97, 97), (4, 29, 29), (12, 87, 87), (13, 11, 11),
    (112, 1, 4), (2, 263, 263), (3, 159, 159), (83, 1, 3), (25, 63, 63),
    (49, 6, 6), (20, 114, 114), (40, 60, 60), (5, 8, 8), (67, 2, 2),
    (17, 36, 37), (2, 45, 46), (29, 69, 69), (4, 36, 36), (61, 2, 3),
    (93, 1, 11), (16, 90, 90), (24, 22, 22), (2, 201, 201), (11, 115, 115),
    (49, 10, 11), (59, 18, 18), (7, 31, 31), (33, 21, 21), (42, 43, 43),
    (4, 86, 86), (17, 26, 27), (64, 16, 16), (29, 45, 45), (50, 16, 16),
    (3, 200, 200), (6, 162, 163), (7, 199, 199), (16, 125, 125), (4, 135, 135),
    (5, 32, 32), (33, 41, 42), (39, 10, 10), (2, 255, 255),
]

QURAN = {"ar": "ara-quransimple", "nl": "nld-fredleemhuis", "tr": "tur-diyanetisleri"}

# Te lange verhalen zijn geen "dagelijkse les"; die slaan we over.
MAX_HADITH_CHARS = 900


def get(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return json.load(r)


def chapter(edition, n, cache={}):
    key = (edition, n)
    if key not in cache:
        cache[key] = {v["verse"]: v["text"] for v in get(f"{R}/quran-api/1/editions/{edition}/{n}.json")["chapter"]}
    return cache[key]


def build_verses():
    info = get(f"{R}/quran-api/1/info.json")
    names = {c["chapter"]: c for c in info["chapters"]}
    out = []
    for s, a, b in VERSES:
        item = {"id": f"{s}:{a}" + (f"-{b}" if b != a else ""), "surah": s, "from": a, "to": b,
                "name": names[s]["name"], "arabicname": names[s]["arabicname"]}
        for lang, ed in QURAN.items():
            ch = chapter(ed, s)
            item[lang] = [ch[v] for v in range(a, b + 1)]
        out.append(item)
    return {"sources": {"ar": "Tanzil Simple (tanzil.net)", "nl": "Fred Leemhuis (via tanzil.net)",
                        "tr": "Diyanet İşleri (via tanzil.net)"}, "verses": out}


def build_hadith():
    out = []
    for book, label, only in (("nawawi", "40 hadith van an-Nawawi", None), ("bukhari", "Sahih al-Bukhari", 78)):
        tr = get(f"{R}/hadith-api/1/editions/tur-{book}.json")["hadiths"]
        en = get(f"{R}/hadith-api/1/editions/eng-{book}.json")["hadiths"]
        trm = {h["hadithnumber"]: h for h in tr}
        for h in en:
            if only is not None and h["reference"]["book"] != only:
                continue
            t = trm.get(h["hadithnumber"], {}).get("text", "").strip()
            e = h["text"].strip()
            if not t or not e or len(e) > MAX_HADITH_CHARS:
                continue
            num = h["hadithnumber"]
            num = int(num) if float(num).is_integer() else num
            out.append({"id": f"{book}:{num}", "book": label, "number": num, "tr": t, "en": e,
                        "grades": [g.get("grade") for g in h.get("grades", []) if g.get("grade")]})
    return {"sources": {"tr": "fawazahmed0/hadith-api (Turkse vertaling)", "en": "fawazahmed0/hadith-api (Engelse vertaling)"},
            "note": "Geen Nederlandse vertaling beschikbaar in deze bron.", "hadith": out}


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, data in (("verses.json", build_verses()), ("hadith.json", build_hadith())):
        with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        print(name, len(data.get("verses", data.get("hadith", []))))


if __name__ == "__main__":
    main()
