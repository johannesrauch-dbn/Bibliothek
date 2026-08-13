# Bibliothek – Anreicherung per ISBN

Dieses Repo enthält die Skripte zur Anreicherung gescannter ISBNs über die
SRU-Schnittstelle der Deutschen Nationalbibliothek (DNB) sowie die bisherigen
Ergebnisse für den Sachbuch-Stapel.

## Inhalt

### Pipeline (Node.js, keine Abhängigkeiten)

| Datei | Zweck |
|---|---|
| `anreichern.js` | Hauptskript: liest ISBNs, fragt DNB ab, schreibt RIS/CSV/Bericht |
| `marc.js` | Minimaler MARC21-XML-Parser ohne npm-Abhängigkeit |
| `sachgruppen.js` | Mapping der DNB-Sachgruppen (alt bis 2003 + DDC ab 2004) |
| `test_marc.js` | Offline-Selbsttest des Parsers |

### Ergebnisse: Sachbuch-Stapel

| Datei | Inhalt |
|---|---|
| `sachbuch.txt` | Gescannte ISBN-Liste (Eingabe, unverändert) |
| `sachbuch.ris` | 122 Datensätze für den Zotero-Import |
| `sachbuch.csv` | Semikolon-getrennt, UTF-8 mit BOM, für Numbers/LibreOffice |
| `sachbuch_bericht.md` | Lücken, Dubletten, Konflikte, Verteilung nach Sachgruppe |

## Ausführen der Pipeline

Voraussetzung: Node.js (getestet mit v22).

```bash
# Selbsttest (muss „Alle Pruefungen bestanden." melden)
node test_marc.js

# Sachbuch-Stapel anreichern
node anreichern.js sachbuch.txt --bucket=Sachbuch

# Später: Belletristik-Stapel
node anreichern.js belletristik.txt --bucket=Belletristik
```

### Optionen

| Option | Wirkung |
|---|---|
| `--bucket=NAME` | Grober Stapel aus der Scan-Phase, wird als Tag gesetzt und gegen die DNB-Sachgruppe auf Konflikte geprüft |
| `--out=PRAEFIX` | Präfix der Ausgabedateien (Default: Name der Eingabe) |
| `--verlagstext` | Verlagstext von Google Books ins Abstract, gekennzeichnet als `[Verlagstext]`. Default aus |
| `--kein-google` | Google-Books-Fallback abschalten, dann rein DNB |
| `--tempo=MS` | Wartezeit zwischen Abfragen, Default 350 ms |

## Datenquellen

- **DNB SRU** (`services.dnb.de/sru/dnb`), Primärquelle. Öffentlich, ohne
  Schlüssel. Bibliothekarisch erschlossen. Sachgruppe aus MARC21-Feld 084
  mit `$2=sdnb`.
- **OpenLibrary** (Internet Archive), Fallback für Titel, die nicht in der
  DNB sind (vor allem englischsprachige). Kein Schlüssel, teils
  nutzergepflegt, im Bericht getrennt ausgewiesen.
- **Google Books**, weiterer Fallback. Verlagsnah, im Bericht getrennt
  ausgewiesen. Mit `--kein-google` abschaltbar.

Gesendet werden ausschließlich ISBNs, also öffentliche Identifikatoren.
Keine personenbezogenen Daten, kein Konto, kein Schlüssel.

## Aktueller Stand

Sachbuch-Stapel: **122 ISBNs → 122 Datensätze gefunden, 0 nicht auflösbar.**
- 115 aus der DNB
- 7 aus OpenLibrary (englischsprachige Titel, keine DNB-Sachgruppe)
- 5 Dubletten (bitte am Regal prüfen)
- 8 Titel nach altem DNB-Schema (bis 2003) klassifiziert

Belletristik-Stapel: noch nicht gescannt.

## Nach dem Import in Zotero

1. `sachbuch.ris` importieren (Datei → Importieren), eigene Sammlung nutzen.
2. Nach dem Tag `Sachgruppe fehlt` filtern und diese Titel von Hand zuordnen.
3. Nach dem Tag `Quelle: OpenLibrary` bzw. `Quelle: GoogleBooks` filtern und
   diese Datensätze gegenprüfen.
4. Die nicht auflösbaren ISBNs aus dem Bericht manuell anlegen.
5. Standort ergänzen: das Feld `Extra` enthält eine vorbereitete Zeile
   `Standort:`, die beim Einräumen befüllt wird.
