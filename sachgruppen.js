// Mapping der DNB-Sachgruppen auf eine kurze, persoenliche Liste.
//
// Die DNB liefert im MARC21-Feld 084 ($2=sdnb) zwei verschiedene Systematiken,
// je nach Erscheinungsjahr des Titels:
//
//   A) Ab Bibliografiejahrgang 2004: DDC-Sachgruppen, DREISTELLIG
//      (rund 100 Klassen, DDC-basiert). Zusaetzlich B (Belletristik),
//      K (Kinder- und Jugendliteratur), S (Schulbuch).
//      Quelle: Deutsche Nationalbibliothek, DDC-Sachgruppen der Deutschen
//      Nationalbibliografie. Ident verwendet von der Oesterreichischen
//      Nationalbibliothek seit 2004.
//
//   B) Bis 2003: das alte Schema mit 65 Sachgruppen, ZWEISTELLIG (01 bis 65).
//      Aeltere Titel im Bestand tragen diese Codes.
//      Zuordnung nach der offiziellen Konkordanz der DNB:
//      "Konkordanz: Sachgruppen bis 2003 / DDC-Sachgruppen fuer den
//      Neuerscheinungsdienst und die Reihen A, B, G und H der Deutschen
//      Nationalbibliografie", Stand 1. Januar 2011.
//
// Unterschieden wird ueber die Stellenzahl: zwei Ziffern = altes Schema,
// drei Ziffern = DDC-Sachgruppe.
//
// Bewusste Entscheidung: grobe Buendelung fuer die Regalsortierung. Die DDC
// trennt z. B. Gesundheitspolitik nicht von Medizin. Feinschliff in Zotero.

// ---------- A) DDC-Sachgruppen ab 2004 ----------
const NEU = [
  [/^B$/,                       'Belletristik'],
  [/^K$/,                       'Kinder- und Jugendliteratur'],
  [/^S$/,                       'Schulbuch'],

  [/^00[0-9]/,                  'Technik und Informatik'],      // 004 Informatik
  [/^0[1-6][0-9]/,              'Allgemeines'],                 // 010-060
  [/^07[0-9]/,                  'Gesellschaft und Soziologie'], // 070 Medien
  [/^0[89][0-9]/,               'Allgemeines'],

  [/^13[0-9]/,                  'Psychologie'],
  [/^15[0-9]/,                  'Psychologie'],
  [/^1[0-9][0-9]/,              'Philosophie'],

  [/^2[0-9][0-9]/,              'Religion'],

  [/^30[0-9]/,                  'Gesellschaft und Soziologie'],
  [/^31[0-9]/,                  'Gesellschaft und Soziologie'],
  [/^32[0-9]/,                  'Politik'],
  [/^33[0-9]/,                  'Wirtschaft'],
  [/^34[0-9]/,                  'Recht'],
  [/^35[0-9]/,                  'Politik'],
  [/^36[0-9]/,                  'Gesellschaft und Soziologie'],
  [/^37[0-9]/,                  'Bildung'],
  [/^38[0-9]/,                  'Wirtschaft'],
  [/^39[0-9]/,                  'Gesellschaft und Soziologie'],

  [/^4[0-9][0-9]/,              'Sprache und Literaturwissenschaft'],
  [/^5[0-9][0-9]/,              'Naturwissenschaft'],
  [/^61[0-9]/,                  'Medizin und Gesundheit'],
  [/^6[0-9][0-9]/,              'Technik und Informatik'],
  [/^7[0-9][0-9]/,              'Kunst und Kultur'],
  [/^8[0-9][0-9]/,              'Sprache und Literaturwissenschaft'],
  [/^9[0-9][0-9]/,              'Geschichte'],
];

// ---------- B) Altes 65er-Schema bis 2003 ----------
// Die Klartextbezeichnung stammt aus der DNB-Konkordanz und wird mitgefuehrt,
// damit nachvollziehbar bleibt, worauf die Zuordnung beruht.
const ALT = {
  '01': ['Wissenschaft und Kultur allgemein',                'Allgemeines'],
  '02': ['Schrift, Buch, Bibliothek, Information',           'Allgemeines'],
  '03': ['Nachschlagewerke, Bibliographien',                 'Allgemeines'],
  '04': ['Adressbuecher, Telefonbuecher',                    'Allgemeines'],
  '05': ['Kalender',                                         'Allgemeines'],
  '06': ['Publizistik',                                      'Gesellschaft und Soziologie'],
  '07': ['Kinder- und Jugendliteratur',                      'Kinder- und Jugendliteratur'],
  '08': ['Comics, Cartoons, Karikaturen',                    'Kunst und Kultur'],
  '09': ['Grenzgebiete der Wissenschaft und Esoterik',       'Psychologie'],
  '10': ['Philosophie',                                      'Philosophie'],
  '11': ['Psychologie',                                      'Psychologie'],
  '12': ['Christliche Religion',                             'Religion'],
  '13': ['Religionswissenschaft, nichtchristliche Religionen','Religion'],
  '14': ['Soziologie, Gesellschaft',                         'Gesellschaft und Soziologie'],
  '15': ['Statistik',                                        'Gesellschaft und Soziologie'],
  '16': ['Politik',                                          'Politik'],
  '17': ['Wirtschaft',                                       'Wirtschaft'],
  '18': ['Arbeit',                                           'Wirtschaft'],
  '19': ['Recht',                                            'Recht'],
  '20': ['Oeffentliche Verwaltung',                          'Politik'],
  '21': ['Militaer',                                         'Politik'],
  '22': ['Erziehung, Bildung, Unterricht',                   'Bildung'],
  '23': ['Schulbuecher',                                     'Schulbuch'],
  '24': ['Berufsschulbuecher',                               'Schulbuch'],
  '25': ['Volkskunde, Voelkerkunde',                         'Gesellschaft und Soziologie'],
  '26': ['Natur, Naturwissenschaften allgemein',             'Naturwissenschaft'],
  '27': ['Mathematik',                                       'Naturwissenschaft'],
  '28': ['Informatik, Datenverarbeitung',                    'Technik und Informatik'],
  '29': ['Physik, Astronomie',                               'Naturwissenschaft'],
  '30': ['Chemie',                                           'Naturwissenschaft'],
  '31': ['Geowissenschaften',                                'Naturwissenschaft'],
  '32': ['Biologie',                                         'Naturwissenschaft'],
  '33': ['Medizin',                                          'Medizin und Gesundheit'],
  '34': ['Tiermedizin',                                      'Naturwissenschaft'],
  '35': ['Technik allgemein',                                'Technik und Informatik'],
  '36': ['Energie-, Maschinen-, Fertigungstechnik',          'Technik und Informatik'],
  '37': ['Elektrotechnik',                                   'Technik und Informatik'],
  '38': ['Bergbau, Bautechnik, Umwelttechnik',               'Technik und Informatik'],
  '39': ['Landwirtschaft, Garten',                           'Technik und Informatik'],
  '40': ['Hauswirtschaft, Kochen, Gastgewerbe',              'Technik und Informatik'],
  '41': ['Nachrichten- und Verkehrswesen',                   'Technik und Informatik'],
  '42': ['Technische Chemie, Lebensmitteltechnologie',       'Technik und Informatik'],
  '43': ['Basteln, Handarbeiten, Heimwerken',                'Technik und Informatik'],
  '44': ['Umweltschutz, Raumordnung, Landschaftsgestaltung', 'Gesellschaft und Soziologie'],
  '45': ['Architektur',                                      'Kunst und Kultur'],
  '46': ['Bildende Kunst',                                   'Kunst und Kultur'],
  '47': ['Photographie',                                     'Kunst und Kultur'],
  '48': ['Musik',                                            'Kunst und Kultur'],
  '49': ['Theater, Tanz, Film',                              'Kunst und Kultur'],
  '50': ['Sport, Spiele',                                    'Kunst und Kultur'],
  '51': ['Allgemeine und Vergleichende Sprach- und Literaturwissenschaft', 'Sprache und Literaturwissenschaft'],
  '52': ['Englische Sprach- und Literaturwissenschaft',      'Sprache und Literaturwissenschaft'],
  '53': ['Deutsche Sprach- und Literaturwissenschaft',       'Sprache und Literaturwissenschaft'],
  '54': ['Germanische Sprach- und Literaturwissenschaft',    'Sprache und Literaturwissenschaft'],
  '55': ['Romanische Sprach- und Literaturwissenschaft',     'Sprache und Literaturwissenschaft'],
  '56': ['Klassische Sprach- und Literaturwissenschaft',     'Sprache und Literaturwissenschaft'],
  '57': ['Slawische und baltische Sprach- und Literaturwissenschaft', 'Sprache und Literaturwissenschaft'],
  '58': ['Sprach- und Literaturwissenschaft sonstiger Sprachen', 'Sprache und Literaturwissenschaft'],
  '59': ['Belletristik',                                     'Belletristik'],
  '60': ['Archaeologie, Vor- und Fruehgeschichte',           'Geschichte'],
  '61': ['Geographie, Heimat- und Laenderkunde, Reisen',     'Geschichte'],
  '62': ['Atlanten',                                         'Geschichte'],
  '63': ['Geschichte und Historische Hilfswissenschaften',   'Geschichte'],
  '64': ['Sozialgeschichte',                                 'Geschichte'],
  '65': ['Wirtschaftsgeschichte',                            'Wirtschaft'],
};

function mapSachgruppe(notation) {
  if (!notation) return null;
  const n = String(notation).trim();

  // Altes Schema: genau zwei Ziffern
  if (/^\d{2}$/.test(n)) {
    const t = ALT[n];
    return t ? t[1] : null;
  }
  for (const [re, label] of NEU) {
    if (re.test(n)) return label;
  }
  return null;
}

// Liefert die Klartextbezeichnung der alten Sachgruppe, sonst null.
function altBezeichnung(notation) {
  const n = String(notation || '').trim();
  return /^\d{2}$/.test(n) && ALT[n] ? ALT[n][0] : null;
}

module.exports = { mapSachgruppe, altBezeichnung };
