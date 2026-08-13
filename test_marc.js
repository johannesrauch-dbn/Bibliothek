// Offline-Test: prueft den Parser gegen einen handgebauten MARC21-XML-Satz
// im Format, wie ihn die DNB-SRU-Schnittstelle liefert.
const { parseMarcXml, extract } = require('./marc');
const { mapSachgruppe } = require('./sachgruppen');

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<searchRetrieveResponse xmlns="http://www.loc.gov/zing/srw/">
 <numberOfRecords>1</numberOfRecords>
 <records><record><recordData>
  <record xmlns="http://www.loc.gov/MARC21/slim" type="Bibliographic">
   <leader>00000nam a2200000 c 4500</leader>
   <controlfield tag="001">1234567890</controlfield>
   <datafield tag="020" ind1=" " ind2=" ">
     <subfield code="a">978-3-406-82961-1</subfield>
     <subfield code="c">EUR 18.00</subfield>
   </datafield>
   <datafield tag="041" ind1=" " ind2=" "><subfield code="a">ger</subfield></datafield>
   <datafield tag="084" ind1=" " ind2=" ">
     <subfield code="a">943.6</subfield><subfield code="2">sdnb</subfield>
   </datafield>
   <datafield tag="100" ind1="1" ind2=" ">
     <subfield code="a">Musterfrau, Anna</subfield><subfield code="4">aut</subfield>
   </datafield>
   <datafield tag="245" ind1="1" ind2="0">
     <subfield code="a">Ein Beispieltitel &amp; mehr :</subfield>
     <subfield code="b">der Untertitel /</subfield>
     <subfield code="c">Anna Musterfrau</subfield>
   </datafield>
   <datafield tag="250" ind1=" " ind2=" "><subfield code="a">2. Auflage</subfield></datafield>
   <datafield tag="264" ind1=" " ind2="1">
     <subfield code="a">M&#252;nchen :</subfield>
     <subfield code="b">C.H. Beck,</subfield>
     <subfield code="c">2024</subfield>
   </datafield>
   <datafield tag="300" ind1=" " ind2=" "><subfield code="a">312 Seiten</subfield></datafield>
   <datafield tag="490" ind1="0" ind2=" ">
     <subfield code="a">Beck'sche Reihe</subfield><subfield code="v">2011</subfield>
   </datafield>
   <datafield tag="650" ind1=" " ind2="7">
     <subfield code="a">Zeitgeschichte</subfield><subfield code="2">gnd</subfield>
   </datafield>
   <datafield tag="700" ind1="1" ind2=" ">
     <subfield code="a">Beispiel, Bert</subfield>
   </datafield>
  </record>
 </recordData></record></records>
</searchRetrieveResponse>`;

const recs = parseMarcXml(xml);
console.log('Records gefunden:', recs.length);
const d = extract(recs[0]);
d.sachgruppe = mapSachgruppe(d.sachgruppe_notation);
console.log(JSON.stringify(d, null, 2));

const erwartet = {
  titel: 'Ein Beispieltitel & mehr',
  untertitel: 'der Untertitel',
  verlag: 'C.H. Beck',
  ort: 'München',
  jahr: '2024',
  auflage: '2. Auflage',
  sprache: 'ger',
  sachgruppe: 'Geschichte',
};
let fehler = 0;
for (const [k, v] of Object.entries(erwartet)) {
  if (d[k] !== v) { console.log(`FEHLER ${k}: erwartet "${v}", bekommen "${d[k]}"`); fehler++; }
}
if (d.autoren.join('|') !== 'Musterfrau, Anna|Beispiel, Bert') { console.log('FEHLER autoren:', d.autoren); fehler++; }
if (d.isbns[0] !== '9783406829611') { console.log('FEHLER isbn:', d.isbns); fehler++; }
console.log(fehler === 0 ? '\nAlle Pruefungen bestanden.' : `\n${fehler} Pruefung(en) fehlgeschlagen.`);
