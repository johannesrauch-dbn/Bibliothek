#!/usr/bin/env node
/**
 * Bibliotheks-Anreicherung
 *
 * Liest eine Datei mit ISBNs (eine pro Zeile), fragt jede ISBN gegen die
 * SRU-Schnittstelle der Deutschen Nationalbibliothek ab, faellt bei
 * Nichttreffern optional auf Google Books zurueck und schreibt
 *   - eine RIS-Datei fuer den Import in Zotero
 *   - eine CSV-Datei zur Sichtkontrolle
 *   - einen Bericht ueber Luecken, Dubletten und Konflikte
 *
 * Aufruf:
 *   node anreichern.js sachbuch.txt --bucket=Sachbuch
 *   node anreichern.js belletristik.txt --bucket=Belletristik
 *
 * Optionen:
 *   --bucket=NAME      Grober Stapel aus der Scan-Phase (Sachbuch|Belletristik)
 *   --out=PRAEFIX      Praefix der Ausgabedateien (Default: Name der Eingabe)
 *   --verlagstext      Verlagstext von Google Books ins Abstract uebernehmen,
 *                      gekennzeichnet als "[Verlagstext]". Default: aus.
 *   --kein-google      Google-Books-Fallback abschalten (rein DNB, rein EU)
 *   --tempo=MS         Wartezeit zwischen Abfragen in ms (Default 350)
 *
 * Datenquellen:
 *   DNB SRU  https://services.dnb.de/sru/dnb  (oeffentlich, ohne Schluessel)
 *            Primaerquelle, bibliothekarisch erschlossen.
 *   Google Books API (Fallback)  Metadaten teils aus Verlagsablieferung,
 *            also Marketingnaehe. Deshalb im Bericht getrennt ausgewiesen.
 *
 * Gesendet werden ausschliesslich ISBNs, also oeffentliche Identifikatoren.
 */

const fs = require('fs');
const path = require('path');
const { parseMarcXml, extract } = require('./marc');
const { mapSachgruppe, altBezeichnung } = require('./sachgruppen');

// ---------- Argumente ----------
const args = process.argv.slice(2);
const infile = args.find((a) => !a.startsWith('--'));
if (!infile) {
  console.error('Aufruf: node anreichern.js <isbn-datei.txt> [--bucket=Sachbuch] [--verlagstext] [--kein-google]');
  process.exit(1);
}
const opt = (name, def) => {
  const a = args.find((x) => x.startsWith(`--${name}=`));
  return a ? a.split('=').slice(1).join('=') : def;
};
const flag = (name) => args.includes(`--${name}`);

const BUCKET = opt('bucket', '');
const OUT = opt('out', path.basename(infile).replace(/\.[^.]+$/, ''));
const VERLAGSTEXT = flag('verlagstext');
const KEIN_GOOGLE = flag('kein-google');
const TEMPO = Number(opt('tempo', '350'));

// ---------- ISBN-Werkzeug ----------
function normalize(line) {
  return line.replace(/[^0-9Xx]/g, '').toUpperCase();
}
function isbn13Valid(s) {
  if (!/^\d{13}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += Number(s[i]) * (i % 2 === 0 ? 1 : 3);
  return sum % 10 === 0;
}
function isbn10Valid(s) {
  if (!/^\d{9}[\dX]$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const c = s[i] === 'X' ? 10 : Number(s[i]);
    sum += c * (10 - i);
  }
  return sum % 11 === 0;
}
function isbn10to13(s) {
  const core = '978' + s.slice(0, 9);
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(core[i]) * (i % 2 === 0 ? 1 : 3);
  return core + String((10 - (sum % 10)) % 10);
}

// ---------- Einlesen und pruefen ----------
const rawLines = fs.readFileSync(infile, 'utf8').split(/\r?\n/);
const problems = [];
const seen = new Map(); // isbn13 -> [zeilennummern]
const order = [];

rawLines.forEach((line, idx) => {
  const nr = idx + 1;
  if (!line.trim()) return;
  let s = normalize(line);
  if (!s) { problems.push({ nr, roh: line, grund: 'keine Ziffern' }); return; }

  // Preis-Zusatzbarcode: 13 + 5 Stellen
  if (s.length === 18 && isbn13Valid(s.slice(0, 13))) s = s.slice(0, 13);

  let isbn13 = null;
  if (s.length === 13 && isbn13Valid(s)) isbn13 = s;
  else if (s.length === 10 && isbn10Valid(s)) isbn13 = isbn10to13(s);

  if (!isbn13) { problems.push({ nr, roh: line.trim(), grund: `ungueltig (Laenge ${s.length}, Pruefziffer fehlerhaft)` }); return; }
  if (!/^(978|979)/.test(isbn13)) { problems.push({ nr, roh: line.trim(), grund: 'kein Buch-Praefix 978/979' }); return; }

  if (seen.has(isbn13)) seen.get(isbn13).push(nr);
  else { seen.set(isbn13, [nr]); order.push(isbn13); }
});

const dubletten = [...seen.entries()].filter(([, z]) => z.length > 1);

console.log(`Eingelesen:        ${rawLines.filter((l) => l.trim()).length} nicht-leere Zeilen`);
console.log(`Gueltige ISBNs:    ${order.length} eindeutig`);
console.log(`Dubletten:         ${dubletten.length}`);
console.log(`Problemzeilen:     ${problems.length}`);
console.log('');

// ---------- Abfragen ----------
const SRU = 'https://services.dnb.de/sru/dnb';

async function fetchText(url, tries = 3, basis = 1200) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'privates-Bibliotheksinventar/1.0' } });
      // 429 = Rate Limit. Braucht deutlich laengere Pausen als ein Serverfehler.
      if (res.status === 429) throw new Error('HTTP 429');
      if (res.status >= 500) throw new Error('HTTP ' + res.status);
      if (res.status === 404) return null;
      if (!res.ok) return null;
      return await res.text();
    } catch (e) {
      if (i === tries - 1) throw e;
      const warte = /429/.test(e.message) ? basis * Math.pow(3, i + 1) : basis * (i + 1);
      await sleep(warte);
    }
  }
  return null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fromDNB(isbn) {
  const url = `${SRU}?version=1.1&operation=searchRetrieve&query=${encodeURIComponent('NUM=' + isbn)}&recordSchema=MARC21-xml&maximumRecords=1`;
  const xml = await fetchText(url);
  if (!xml) return null;
  const recs = parseMarcXml(xml);
  if (!recs.length) return null;
  const d = extract(recs[0]);
  if (!d.titel) return null;
  d.quelle = 'DNB';
  return d;
}

// OpenLibrary: offene Datenbank des Internet Archive, kein Schluessel, kein
// enges Rate Limit. Datenqualitaet gemischt, teils nutzergepflegt, deshalb
// im Bericht getrennt ausgewiesen. Gute Abdeckung englischsprachiger Titel.
async function fromOpenLibrary(isbn) {
  const url = `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`;
  const txt = await fetchText(url, 3, 2000);
  if (!txt) return null;
  let j;
  try { j = JSON.parse(txt); } catch { return null; }
  const v = j[`ISBN:${isbn}`];
  if (!v || !v.title) return null;
  return {
    autoren: (v.authors || []).map((a) => a.name).filter(Boolean),
    titel: v.title,
    untertitel: v.subtitle || null,
    verlag: (v.publishers || []).map((p) => p.name).join('; ') || null,
    ort: (v.publish_places || []).map((p) => p.name).join('; ') || null,
    jahr: (String(v.publish_date || '').match(/(\d{4})/) || [])[1] || null,
    auflage: null,
    umfang: v.number_of_pages ? `${v.number_of_pages} Seiten` : null,
    sprache: null,
    reihe: null,
    isbns: [isbn],
    sachgruppe_notation: null,
    schlagwoerter: (v.subjects || []).map((x) => x.name).filter(Boolean).slice(0, 8),
    quelle: 'OpenLibrary',
  };
}

async function fromGoogle(isbn) {
  const url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`;
  const txt = await fetchText(url, 4, 3000);
  if (!txt) return null;
  let j;
  try { j = JSON.parse(txt); } catch { return null; }
  if (!j.items || !j.items.length) return null;
  const v = j.items[0].volumeInfo || {};
  if (!v.title) return null;
  return {
    autoren: v.authors || [],
    titel: v.title,
    untertitel: v.subtitle || null,
    verlag: v.publisher || null,
    ort: null,
    jahr: (String(v.publishedDate || '').match(/(\d{4})/) || [])[1] || null,
    auflage: null,
    umfang: v.pageCount ? `${v.pageCount} Seiten` : null,
    sprache: v.language || null,
    reihe: null,
    isbns: [isbn],
    sachgruppe_notation: null,
    schlagwoerter: v.categories || [],
    verlagstext: v.description || null,
    quelle: 'GoogleBooks',
  };
}

// ---------- RIS / CSV ----------
function risEscape(s) {
  return String(s).replace(/\r?\n/g, ' ').trim();
}
function toRIS(d) {
  const L = [];
  L.push('TY  - BOOK');
  for (const a of d.autoren) L.push(`AU  - ${risEscape(a)}`);
  L.push(`TI  - ${risEscape(d.titel)}`);
  if (d.untertitel) L.push(`T2  - ${risEscape(d.untertitel)}`);
  if (d.jahr) L.push(`PY  - ${d.jahr}`);
  if (d.verlag) L.push(`PB  - ${risEscape(d.verlag)}`);
  if (d.ort) L.push(`CY  - ${risEscape(d.ort)}`);
  if (d.auflage) L.push(`ET  - ${risEscape(d.auflage)}`);
  if (d.umfang) L.push(`SP  - ${risEscape(d.umfang)}`);
  if (d.sprache) L.push(`LA  - ${risEscape(d.sprache)}`);
  if (d.reihe) L.push(`T3  - ${risEscape(d.reihe)}`);
  L.push(`SN  - ${d.abfrage_isbn}`);

  // Tags: Sachgruppe, grober Stapel, Quellenkennzeichnung, GND-Schlagwoerter
  const tags = [];
  if (d.sachgruppe) tags.push(d.sachgruppe);
  else tags.push('Sachgruppe fehlt');
  if (BUCKET) tags.push(`Stapel: ${BUCKET}`);
  tags.push(`Quelle: ${d.quelle}`);
  for (const s of (d.schlagwoerter || []).slice(0, 8)) tags.push(s);
  for (const t of tags) L.push(`KW  - ${risEscape(t)}`);

  if (VERLAGSTEXT && d.verlagstext) {
    L.push(`AB  - [Verlagstext, Quelle Google Books, nicht neutral] ${risEscape(d.verlagstext)}`);
  }

  // Zoteros "Extra"-Feld. Dort landet der Standort, den du spaeter am Regal ergaenzt.
  const extra = [
    `Standort: `,
    d.sachgruppe_notation
      ? `DNB-Sachgruppe: ${d.sachgruppe_notation}${altBezeichnung(d.sachgruppe_notation) ? ' (altes Schema bis 2003: ' + altBezeichnung(d.sachgruppe_notation) + ')' : ''}`
      : `DNB-Sachgruppe: fehlt`,
    `Scanzeile: ${d.zeilen.join(', ')}`,
  ];
  if (d.exemplare > 1) extra.push(`Exemplare laut Scan: ${d.exemplare} (bitte am Regal pruefen)`);
  L.push(`N1  - ${extra.join(' | ')}`);
  L.push('ER  - ');
  L.push('');
  return L.join('\n');
}

function csvCell(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// ---------- Hauptlauf ----------
(async () => {
  const gefunden = [];
  const fehlend = [];
  let i = 0;

  for (const isbn of order) {
    i++;
    process.stdout.write(`\r[${i}/${order.length}] ${isbn}   `);
    let d = null;
    let fehler = null;
    try {
      d = await fromDNB(isbn);
    } catch (e) {
      fehler = e.message;
    }

    if (d) {
      d.abfrage_isbn = isbn;
      d.zeilen = seen.get(isbn);
      d.exemplare = seen.get(isbn).length;
      d.sachgruppe = mapSachgruppe(d.sachgruppe_notation);
      gefunden.push(d);
    } else {
      fehlend.push({ isbn, zeilen: seen.get(isbn), fehler });
    }
    await sleep(TEMPO);
  }
  process.stdout.write('\r' + ' '.repeat(60) + '\r');

  // Zweiter Durchgang: alles, was die DNB nicht kennt, ueber OpenLibrary und
  // Google Books nachfassen. Bewusst langsam, weil Google ohne Schluessel
  // schnell mit HTTP 429 abweist.
  if (fehlend.length && !KEIN_GOOGLE) {
    console.log(`Zweiter Durchgang fuer ${fehlend.length} Titel (OpenLibrary, dann Google Books)...`);
    const restlich = [];
    for (let k = 0; k < fehlend.length; k++) {
      const f = fehlend[k];
      process.stdout.write(`\r  [${k + 1}/${fehlend.length}] ${f.isbn}   `);
      let d = null;
      let fehler = null;
      try {
        d = await fromOpenLibrary(f.isbn);
      } catch (e) { fehler = 'OpenLibrary: ' + e.message; }
      if (!d) {
        await sleep(2500);
        try {
          d = await fromGoogle(f.isbn);
        } catch (e) { fehler = (fehler ? fehler + '; ' : '') + 'GoogleBooks: ' + e.message; }
      }
      if (d) {
        d.abfrage_isbn = f.isbn;
        d.zeilen = seen.get(f.isbn);
        d.exemplare = seen.get(f.isbn).length;
        d.sachgruppe = mapSachgruppe(d.sachgruppe_notation);
        gefunden.push(d);
      } else {
        restlich.push({ isbn: f.isbn, zeilen: f.zeilen, fehler: fehler || f.fehler });
      }
      await sleep(2500);
    }
    process.stdout.write('\r' + ' '.repeat(60) + '\r');
    fehlend.length = 0;
    fehlend.push(...restlich);
  }

  // RIS
  const ris = gefunden.map(toRIS).join('\n');
  fs.writeFileSync(`${OUT}.ris`, ris, 'utf8');

  // CSV
  const kopf = ['ISBN', 'Autoren', 'Titel', 'Untertitel', 'Verlag', 'Ort', 'Jahr', 'Auflage',
    'Sprache', 'Reihe', 'Sachgruppe', 'DNB-Notation', 'Quelle', 'Exemplare', 'Scanzeilen'];
  const zeilen = gefunden.map((d) => [
    d.abfrage_isbn, d.autoren.join('; '), d.titel, d.untertitel, d.verlag, d.ort, d.jahr,
    d.auflage, d.sprache, d.reihe, d.sachgruppe || 'FEHLT', d.sachgruppe_notation || 'FEHLT',
    d.quelle, d.exemplare, d.zeilen.join(' ')].map(csvCell).join(';'));
  fs.writeFileSync(`${OUT}.csv`, '\uFEFF' + [kopf.join(';'), ...zeilen].join('\n'), 'utf8');

  // Bericht
  const B = [];
  B.push(`# Bericht zur Anreicherung: ${path.basename(infile)}`);
  B.push('');
  B.push(`Stapel laut Scan: ${BUCKET || 'nicht angegeben'}`);
  B.push(`Verlagstext ins Abstract: ${VERLAGSTEXT ? 'ja' : 'nein'}`);
  B.push(`Google-Books-Fallback: ${KEIN_GOOGLE ? 'abgeschaltet' : 'aktiv'}`);
  B.push('');
  B.push('## Mengen');
  B.push(`- Eindeutige ISBNs abgefragt: ${order.length}`);
  B.push(`- Datensaetze gefunden: ${gefunden.length}`);
  B.push(`  - davon aus der DNB: ${gefunden.filter((d) => d.quelle === 'DNB').length}`);
  B.push(`  - davon aus OpenLibrary (offene Datenbank, teils nutzergepflegt, bitte pruefen): ${gefunden.filter((d) => d.quelle === 'OpenLibrary').length}`);
  B.push(`  - davon aus Google Books (Verlagsnaehe, bitte pruefen): ${gefunden.filter((d) => d.quelle === 'GoogleBooks').length}`);
  B.push(`- Nicht aufloesbar: ${fehlend.length}`);
  const ohneSG = gefunden.filter((d) => !d.sachgruppe);
  const altSchema = gefunden.filter((d) => altBezeichnung(d.sachgruppe_notation));
  B.push(`- Ohne Sachgruppe (Luecke, nicht geschaetzt): ${ohneSG.length}`);
  B.push(`- Klassifiziert nach dem alten DNB-Schema bis 2003: ${altSchema.length}`);
  B.push('');

  if (fehlend.length) {
    B.push('## Nicht aufloesbare ISBNs');
    B.push('Diese Titel in Zotero manuell anlegen, Vorlage ist das Titelblatt.');
    B.push('');
    for (const f of fehlend) B.push(`- ${f.isbn} (Scanzeile ${f.zeilen.join(', ')})${f.fehler ? ' — Netzfehler: ' + f.fehler : ''}`);
    B.push('');
  }

  if (ohneSG.length) {
    B.push('## Datensaetze ohne DNB-Sachgruppe');
    B.push('Getaggt als "Sachgruppe fehlt". In Zotero nach diesem Tag filtern und von Hand zuordnen.');
    B.push('');
    for (const d of ohneSG) B.push(`- ${d.abfrage_isbn} — ${d.autoren[0] || '?'}: ${d.titel}`);
    B.push('');
  }

  if (dubletten.length) {
    B.push('## Dubletten im Scan');
    B.push('Nicht automatisch entfernt, sondern zusammengefasst. Bitte am Regal pruefen,');
    B.push('ob tatsaechlich zwei Exemplare vorhanden sind oder doppelt gescannt wurde.');
    B.push('');
    for (const [isbn, z] of dubletten) {
      const d = gefunden.find((g) => g.abfrage_isbn === isbn);
      const abstand = Math.max(...z) - Math.min(...z);
      const deutung = abstand <= 2 ? 'nah beieinander, vermutlich Doppelscan' : 'weit auseinander, moeglicherweise Zweitexemplar';
      B.push(`- ${isbn} ${z.length}x in Zeile ${z.join(', ')} — ${deutung}${d ? ` — ${d.titel}` : ''}`);
    }
    B.push('');
  }

  // Konflikt Stapel gegen DNB-Sachgruppe B
  if (BUCKET) {
    const konflikt = gefunden.filter((d) => {
      const istB = d.sachgruppe === 'Belletristik';
      return (BUCKET.toLowerCase().startsWith('sach') && istB) ||
             (BUCKET.toLowerCase().startsWith('bell') && d.sachgruppe && !istB);
    });
    if (konflikt.length) {
      B.push('## Konflikt zwischen Scan-Stapel und DNB-Sachgruppe');
      B.push(`Du hast diese Titel im Stapel "${BUCKET}" erfasst, die DNB klassifiziert sie anders.`);
      B.push('Nicht automatisch aufgeloest, das ist deine Entscheidung.');
      B.push('');
      for (const d of konflikt) B.push(`- ${d.abfrage_isbn} — DNB: ${d.sachgruppe} — ${d.autoren[0] || '?'}: ${d.titel}`);
      B.push('');
    }
  }

  if (problems.length) {
    B.push('## Problemzeilen der Eingabedatei');
    for (const p of problems) B.push(`- Zeile ${p.nr}: "${p.roh}" — ${p.grund}`);
    B.push('');
  }

  // Verteilung
  const verteilung = {};
  for (const d of gefunden) {
    const k = d.sachgruppe || 'FEHLT';
    verteilung[k] = (verteilung[k] || 0) + 1;
  }
  B.push('## Verteilung nach Sachgruppe');
  B.push('');
  for (const [k, v] of Object.entries(verteilung).sort((a, b) => b[1] - a[1])) B.push(`- ${k}: ${v}`);
  B.push('');

  fs.writeFileSync(`${OUT}_bericht.md`, B.join('\n'), 'utf8');

  console.log(`Fertig.`);
  console.log(`  ${OUT}.ris          RIS-Datei fuer den Zotero-Import (${gefunden.length} Datensaetze)`);
  console.log(`  ${OUT}.csv          CSV zur Sichtkontrolle`);
  console.log(`  ${OUT}_bericht.md   Bericht: Luecken, Dubletten, Konflikte`);
  console.log('');
  console.log(`  gefunden ${gefunden.length} / ${order.length}, ohne Sachgruppe ${ohneSG.length}, nicht aufloesbar ${fehlend.length}`);
})();
