// Minimaler MARC21-XML-Parser. Bewusst ohne npm-Abhaengigkeit, damit das
// Skript ohne Installation laeuft. MARC21-XML ist flach und sehr regelmaessig
// aufgebaut, deshalb reicht das hier aus.

function decodeEntities(s) {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&');
}

// Liefert ein Array von Records. Jeder Record:
// { datafields: [ { tag, ind1, ind2, subfields: [ {code, value} ] } ] }
function parseMarcXml(xml) {
  const records = [];
  const recRe = /<(?:[a-zA-Z0-9]+:)?record\b[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9]+:)?record>/g;
  let rm;
  while ((rm = recRe.exec(xml)) !== null) {
    const body = rm[1];
    const datafields = [];
    const dfRe = /<(?:[a-zA-Z0-9]+:)?datafield\b([^>]*)>([\s\S]*?)<\/(?:[a-zA-Z0-9]+:)?datafield>/g;
    let dm;
    while ((dm = dfRe.exec(body)) !== null) {
      const attrs = dm[1];
      const tag = (attrs.match(/\btag="([^"]*)"/) || [])[1] || '';
      const ind1 = (attrs.match(/\bind1="([^"]*)"/) || [])[1] || ' ';
      const ind2 = (attrs.match(/\bind2="([^"]*)"/) || [])[1] || ' ';
      const subfields = [];
      const sfRe = /<(?:[a-zA-Z0-9]+:)?subfield\b([^>]*)>([\s\S]*?)<\/(?:[a-zA-Z0-9]+:)?subfield>/g;
      let sm;
      while ((sm = sfRe.exec(dm[2])) !== null) {
        const code = (sm[1].match(/\bcode="([^"]*)"/) || [])[1] || '';
        subfields.push({ code, value: decodeEntities(sm[2]).trim() });
      }
      datafields.push({ tag, ind1, ind2, subfields });
    }
    records.push({ datafields });
  }
  return records;
}

// Hilfsfunktionen
function fields(rec, tag) {
  return rec.datafields.filter((f) => f.tag === tag);
}
function sub(field, code) {
  const s = field.subfields.find((x) => x.code === code);
  return s ? s.value : null;
}
function subAll(field, code) {
  return field.subfields.filter((x) => x.code === code).map((x) => x.value);
}

// Raeumt MARC-Interpunktion am Feldende weg (/ : , ; .)
function clean(s) {
  if (!s) return null;
  return s.replace(/\s*[\/:;,]\s*$/, '').replace(/\s+/g, ' ').trim() || null;
}

// Bringt "Nachname, Vorname" in eine stabile Form und entfernt Lebensdaten
function cleanName(s) {
  if (!s) return null;
  return s.replace(/\s*,\s*$/, '').replace(/\s*\d{4}-\d{0,4}\s*$/, '').trim() || null;
}

// Extrahiert einen normalisierten Datensatz aus einem MARC-Record
function extract(rec) {
  const out = {
    autoren: [],
    titel: null,
    untertitel: null,
    verlag: null,
    ort: null,
    jahr: null,
    auflage: null,
    umfang: null,
    sprache: null,
    reihe: null,
    isbns: [],
    sachgruppe_notation: null,
    schlagwoerter: [],
  };

  // 100 / 700: Personen
  for (const tag of ['100', '700']) {
    for (const f of fields(rec, tag)) {
      const n = cleanName(sub(f, 'a'));
      if (n && !out.autoren.includes(n)) out.autoren.push(n);
    }
  }
  // 110 / 710: Koerperschaften als Fallback-Urheber
  if (out.autoren.length === 0) {
    for (const tag of ['110', '710']) {
      for (const f of fields(rec, tag)) {
        const n = clean(sub(f, 'a'));
        if (n && !out.autoren.includes(n)) out.autoren.push(n);
      }
    }
  }

  // 245: Titel
  const f245 = fields(rec, '245')[0];
  if (f245) {
    out.titel = clean(sub(f245, 'a'));
    const b = clean(sub(f245, 'b'));
    if (b) out.untertitel = b;
    // 245 $c enthaelt die Verfasserangabe, als Fallback wenn 100 fehlt
    if (out.autoren.length === 0) {
      const c = clean(sub(f245, 'c'));
      if (c) out.autoren.push(c);
    }
  }

  // 250: Auflage
  const f250 = fields(rec, '250')[0];
  if (f250) out.auflage = clean(sub(f250, 'a'));

  // 264 (RDA) bzw. 260 (alt): Ort, Verlag, Jahr
  const pub = fields(rec, '264').find((f) => f.ind2 === '1') || fields(rec, '264')[0] || fields(rec, '260')[0];
  if (pub) {
    out.ort = clean(sub(pub, 'a'));
    out.verlag = clean(sub(pub, 'b'));
    const c = sub(pub, 'c');
    if (c) {
      const m = c.match(/(\d{4})/);
      if (m) out.jahr = m[1];
    }
  }

  // 300: Umfang
  const f300 = fields(rec, '300')[0];
  if (f300) out.umfang = clean(sub(f300, 'a'));

  // 041: Sprache
  const f041 = fields(rec, '041')[0];
  if (f041) out.sprache = sub(f041, 'a');

  // 490 / 830: Reihe
  const fSer = fields(rec, '490')[0] || fields(rec, '830')[0];
  if (fSer) {
    const a = clean(sub(fSer, 'a'));
    const v = clean(sub(fSer, 'v'));
    out.reihe = a ? (v ? `${a} ; ${v}` : a) : null;
  }

  // 020: ISBN
  for (const f of fields(rec, '020')) {
    const a = sub(f, 'a');
    if (a) {
      const digits = a.replace(/[^0-9Xx]/g, '');
      if (digits) out.isbns.push(digits);
    }
  }

  // 084 $2=sdnb: DNB-Sachgruppe. Nur diese Quelle zaehlt, andere
  // Klassifikationen im selben Feld werden ignoriert.
  for (const f of fields(rec, '084')) {
    if (sub(f, '2') === 'sdnb') {
      const a = sub(f, 'a');
      if (a && !out.sachgruppe_notation) out.sachgruppe_notation = a.trim();
    }
  }
  // Fallback: 082/083 mit 22sdnb/23sdnb
  if (!out.sachgruppe_notation) {
    for (const tag of ['082', '083']) {
      for (const f of fields(rec, tag)) {
        const q = sub(f, '2') || '';
        if (/sdnb/.test(q)) {
          const a = sub(f, 'a');
          if (a && !out.sachgruppe_notation) out.sachgruppe_notation = a.trim();
        }
      }
    }
  }

  // 650 / 689: Schlagwoerter (GND)
  for (const tag of ['650', '689', '653']) {
    for (const f of fields(rec, tag)) {
      const a = clean(sub(f, 'a'));
      if (a && !out.schlagwoerter.includes(a)) out.schlagwoerter.push(a);
    }
  }

  return out;
}

module.exports = { parseMarcXml, extract, fields, sub, subAll };
