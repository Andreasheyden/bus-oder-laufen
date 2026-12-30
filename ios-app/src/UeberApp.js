// Seite „Über die App“: was sie kann, woher die Daten kommen und unter welchen Lizenzen
import { View } from 'react-native';
import { Fliess, Kasten, Klein, Knopf, Ueberschrift, Zeile, webseite } from './Bausteine';

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;
const SOFTWARE = [
  'React, React Native: Copyright (c) Meta Platforms, Inc. and affiliates',
  'Expo: Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)',
  'react-native-safe-area-context: Copyright (c) 2019 Th3rd Wave',
  'react-native-svg: Copyright (c) 2015-2016 Horcrux',
  'react-native-reanimated: Copyright (c) 2016 Software Mansion',
  'react-native-worklets: Copyright (c) 2024 nobody',
];
const TEXTE = [
  ['Nach Hause und zur Schule', 'Beim Öffnen schlägt die App das passende Ziel vor: Bist du an einem Schultag zu Hause, geht es zur Schule, sonst nach Hause. Trägst du den Schulbeginn ein, siehst du an Schultagen, ob du pünktlich bist. Jeder Weg, der zu spät ankommt, ist markiert. Die Ferien deines Bundeslands sind bis Sommer 2030 eingebaut. Bewegliche Ferientage kennt die App nur für Frankfurt, bis Sommer 2028.'],
  ['Rechtzeitig losgehen', 'Ist die Fahrt am schnellsten, zählt ein Countdown herunter, bis du zur Haltestelle aufbrechen musst. Mit eingetragenem Schulbeginn siehst du auch, wann du spätestens losmusst, abends zu Hause schon für den nächsten Morgen.'],
  ['Erinnerungen', '„Ans Losgehen erinnern“ schickt dir eine Mitteilung und zeigt einen Countdown auf dem Sperrbildschirm, auch wenn die App geschlossen ist. Neue Verspätungen berücksichtigt beides nur, solange die App offen ist. In den Einstellungen unter „Schulbeginn“ kannst du dich auch an jedem Schultag erinnern lassen. Diese Erinnerungen richten sich nach dem Fahrplan.'],
  ['Mit dem Fahrrad', 'Hast du dein Fahrrad dabei, vergleicht die App auch damit. Außer in Stuttgart geht das auch mit dem nächsten freien Leihrad, samt Weg zum Rad, Ausleihen und Abgeben. Kann es unterwegs glatt sein, empfiehlt sie das Rad nur, wenn es keinen anderen Weg gibt.'],
  ['Bescheid geben', 'Bei den Ankunftszeiten tippst du auf den Weg, den du nimmst, anfangs ist die Empfehlung gewählt. Der WhatsApp-Knopf darunter öffnet WhatsApp mit einem fertigen Text für diesen Weg: womit du unterwegs bist und wann du etwa ankommst. Du wählst aus, wer ihn bekommt, und schickst ihn selbst ab. Deine Adresse steht nie darin. Verspätest du dich danach, schickt die App nichts nach.'],
  ['Widget', 'Zeigt deine letzte Empfehlung auf dem Home-Bildschirm, im Smart-Stapel oder auf dem Sperrbildschirm. Halte dort eine freie Stelle gedrückt, tippe auf „Bearbeiten“ oder „Anpassen“ und suche nach „Bus oder laufen?“. Neu gerechnet wird, wenn du die App öffnest. Das breite Widget startet mit „Nach Hause“ oder „Zur Schule“ sofort die passende Berechnung.'],
  ['Siri', 'Sag „Hey Siri, Bus oder laufen?“. Die App öffnet sich und rechnet sofort los.'],
];
const QUELLEN = [
  ['Transitous', 'Fahrplan, Echtzeit und Adresssuche, mit den Daten der dort genannten Verkehrsbetriebe', 'https://transitous.org/sources/'],
  ['OpenStreetMap', 'Karte und Wege, © OpenStreetMap-Mitwirkende, Lizenz ODbL', 'https://www.openstreetmap.org/copyright'],
  ['Open-Meteo', 'Wetter, Lizenz CC BY 4.0', 'https://open-meteo.com/'],
  ['nextbike', 'Leihräder in Berlin, Bonn, Köln, München und Nürnberg, Lizenz CC0', 'https://www.nextbike.de/'],
  ['MobiData BW', 'Leihräder von Call a Bike in Frankfurt, Datenlizenz Deutschland Namensnennung 2.0', 'https://mobidata-bw.de/dataset/bikesh'],
  ['JedeSchule', 'Amtliche Schulverzeichnisse von Berlin, Baden-Württemberg, Bayern, Hessen und Nordrhein-Westfalen, Auswahl und Schreibweise angepasst', 'https://jedeschule.codefor.de/'],
  ['Kultusministerkonferenz', 'Schulferien nach den Ferienordnungen derselben fünf Länder, bewegliche Ferientage in Frankfurt vom Staatlichen Schulamt', 'https://www.kmk.org/service/ferienregelung/ferienkalender.html'],
];
const LIZENZEN = [
  ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/deed.de'], ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/deed.de'],
  ['Datenlizenz Deutschland Namensnennung 2.0', 'https://www.govdata.de/dl-de/by-2-0'], ['SIL Open Font License 1.1', 'https://openfontlicense.org/'],
];
const Verweise = ({ liste }) => <Kasten>{liste.map(([titel, klein, url]) => <Zeile key={titel} titel={titel} klein={url && klein} role="link" tun={() => webseite(url ?? klein)} />)}</Kasten>;
const Absatz = ({ titel, text }) => <View><Ueberschrift>{titel}</Ueberschrift><Fliess>{text}</Fliess></View>;

export default function UeberApp({ einfuehrung }) {
  return (
    <>
      <Fliess>„Bus oder laufen?“ vergleicht Bus und Bahn mit dem Fußweg und auf Wunsch mit dem Fahrrad und sagt dir, womit du am schnellsten in der Schule oder zu Hause bist. Für Berlin, Bonn, Frankfurt, Köln, München, Nürnberg und Stuttgart, kostenlos und ohne Werbung.</Fliess>
      <Knopf art="neben" name="neu" text="Einführung neu starten" tun={einfuehrung} />
      {TEXTE.map(([titel, text]) => <Absatz key={titel} titel={titel} text={text} />)}
      <Ueberschrift style={{ marginTop: 8, marginBottom: -8 }}>Quellen</Ueberschrift>
      <Verweise liste={QUELLEN} />
      <Absatz titel="Open-Source-Lizenz" text="Der Programmcode ist quelloffen und steht unter der MIT-Lizenz, Copyright (c) 2026 Andreas Heyden. Ausgenommen sind die Daten der genannten Quellen und die Logos des Apostel-Gymnasiums und der Erzbischöflichen Liebfrauenschule Köln. Die Logos gehören den Schulen, wir zeigen sie mit ihrer Erlaubnis." />
      <Verweise liste={[['Quellcode ansehen', 'https://www.busoderlaufen.de/quellcode']]} />
      <View style={{ gap: 4 }}><Ueberschrift>Enthaltene Software und Schrift</Ueberschrift>{SOFTWARE.map(s => <Klein key={s}>{s}</Klein>)}<Klein>Alle unter der MIT-Lizenz. Schrift Oswald: The Oswald Project Authors, SIL Open Font License 1.1</Klein></View>
      <Verweise liste={LIZENZEN} />
      <View style={{ gap: 4 }}><Ueberschrift>Text der MIT-Lizenz</Ueberschrift><Klein>{MIT}</Klein></View>
    </>
  );
}
