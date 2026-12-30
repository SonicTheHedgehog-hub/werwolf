// Hintergründe. Eine Liste mit mehreren Bildern wechselt mit jedem Tag weiter, Bild 1 von tag gehört dabei zu Bild 1 von nacht.
// familie überschreibt einzelne Bilder für den Erzählstil „Familie“.
const b = n => `bilder/${n}.webp`;
// theater-quer: Mond hängt rechts oben. theater-ebene.webp: Huhn und Mond freigestellt, liegt im Abspann deckungsgleich davor
export const BILDER = {
  nacht: [b('dorf-nacht'), b('muehle-nacht'), b('dorftor-nacht')], tag: [b('dorf-tag'), b('muehle-tag'), b('dorftor-tag')],
  erzaehler: [b('erzaehler-2'), b('erzaehlerin'), b('erzaehler')], theater: [b('theater')], theaterQuer: b('theater-quer'),
  familie: { nacht: [b('dorf-nacht'), b('muehle-nacht')], tag: [b('dorf-tag-familie'), b('muehle-tag-familie')] },
};
// Gemalte Rollenbilder für den Abspann. Mehrere Bilder werden auf die Personen mit derselben Rolle verteilt.
export const ROLLEN = {
  wolf: [b('werwolf')], urwolf: [b('urwolf')], boese: [b('grosser-boeser-wolf')], dorf: [b('dorfbewohner-1'), b('dorfbewohner-2')], seher: [b('seherin')], hexe: [b('hexe')], nutte: [b('nutte')],
  nwacht: [b('nachtwaechter')], baer: [b('baerenfuehrer')], fuchs: [b('fuchs')], amor: [b('amor')], ritter: [b('ritter')], schwester: [b('schwester-1'), b('schwester-2')], alte: [b('alte')], jaeger: [b('jaeger')],
  heiler: [b('moench')], depp: [b('dorftrottel')], richter: [b('richter')], engel: [b('engel')], rabe: [b('rabe')],
};
// Eigene Bilder für die Familienversion. Eine leere Liste heißt: Dort erscheint die gezeichnete Karte.
export const ROLLEN_FAMILIE = { nutte: [b('uebernachtungsgast')], wolf: [], urwolf: [], boese: [], heiler: [] };
