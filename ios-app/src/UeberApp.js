import { Linking, ScrollView, StyleSheet, Text } from 'react-native';
import { Absatz, Aktion } from './Auswahl';
import { NAVY } from './farben';

const oeffne = url => () => Linking.openURL(url);
const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

export default function UeberApp({ einfuehrung }) {
  return (
    <ScrollView>
      <Absatz
        titel="Bus oder laufen?"
        text="Vergleicht Bus und Bahn mit dem Fußweg und auf Wunsch mit dem Fahrrad und sagt dir, womit du am schnellsten in der Schule oder zu Hause bist. Für Berlin, Frankfurt, Köln, München und Stuttgart, kostenlos und ohne Werbung."
      />
      <Aktion text="Einführung neu starten" tun={einfuehrung} />
      <Absatz
        titel="Widget"
        text="Zeigt deine letzte Empfehlung auf dem Home-Bildschirm, im Smart-Stapel oder auf dem Sperrbildschirm. Halte dort eine freie Stelle gedrückt, tippe auf „Bearbeiten“ oder „Anpassen“ und suche nach „Bus oder laufen?“. Neu gerechnet wird, wenn du die App öffnest. Das breite Widget startet mit „Nach Hause“ oder „Zur Schule“ sofort die passende Berechnung."
      />
      <Absatz
        titel="Nach Hause und zur Schule"
        text="Beim Öffnen schlägt die App das passende Ziel vor: Bist du an einem Schultag zu Hause, geht es zur Schule, sonst nach Hause. Trägst du den Schulbeginn ein, siehst du an Schultagen, ob du pünktlich bist. Jeder Weg, der zu spät ankommt, ist markiert. Die Ferien deines Bundeslands sind bis Sommer 2030 eingebaut. Bewegliche Ferientage deiner Schule kennt die App nicht."
      />
      <Absatz
        titel="Rechtzeitig losgehen"
        text="Mit eingetragenem Schulbeginn siehst du, wann du spätestens losmusst, abends zu Hause schon für den nächsten Morgen. Unter „Schulbeginn“ stellst du auch ein, ob dich die App an jedem Schultag erinnern soll. Diese Erinnerungen richten sich nach dem Fahrplan."
      />
      <Absatz
        titel="Erinnerung"
        text="„Ans Losgehen erinnern“ schickt dir eine Mitteilung und zeigt einen Countdown auf dem Sperrbildschirm, auch wenn die App geschlossen ist. Neue Verspätungen berücksichtigt beides nur, solange die App offen ist."
      />
      <Absatz
        titel="Mit dem Fahrrad"
        text="Hast du dein Fahrrad dabei, vergleicht die App auch damit. In Köln geht das auch mit dem nächsten freien KVB-Rad, samt Weg zum Rad, Ausleihen und Abgeben. Ausleihen kannst du es ab 16 Jahren bei nextbike."
      />
      <Absatz
        titel="Bescheid geben"
        text="Bei den Ankunftszeiten tippst du auf den Weg, den du nimmst, anfangs ist die Empfehlung gewählt. Der WhatsApp-Knopf in der Sprechblase öffnet WhatsApp mit einem fertigen Text für diesen Weg: womit du unterwegs bist und wann du etwa ankommst. Du wählst aus, wer ihn bekommt, und schickst ihn selbst ab. Deine Adresse steht nie darin. Verspätest du dich danach, schickt die App nichts nach."
      />
      <Absatz
        titel="Siri"
        text="Sag „Hey Siri, Bus oder laufen?“. Die App öffnet sich und rechnet sofort los."
      />
      <Text style={u.titel} accessibilityRole="header">Quellen</Text>
      <Absatz titel="Fahrplan, Echtzeit und Adresssuche" text="Transitous mit den Daten der dort genannten Verkehrsbetriebe" />
      <Aktion text="Quellen von Transitous" tun={oeffne('https://transitous.org/sources/')} />
      <Absatz titel="Karte und Wege" text="© OpenStreetMap-Mitwirkende, Lizenz ODbL" />
      <Aktion text="OpenStreetMap und Lizenz" tun={oeffne('https://www.openstreetmap.org/copyright')} />
      <Absatz titel="Wetter" text="Open-Meteo, Lizenz CC BY 4.0" />
      <Aktion text="Open-Meteo" tun={oeffne('https://open-meteo.com/')} />
      <Aktion text="Lizenz CC BY 4.0" tun={oeffne('https://creativecommons.org/licenses/by/4.0/deed.de')} />
      <Absatz titel="Leihräder in Köln" text="nextbike, Lizenz CC0" />
      <Aktion text="KVB-Rad" tun={oeffne('https://www.kvb-rad.de/')} />
      <Aktion text="Lizenz CC0" tun={oeffne('https://creativecommons.org/publicdomain/zero/1.0/deed.de')} />
      <Absatz
        titel="Schulen"
        text="Amtliche Schulverzeichnisse von Berlin, Baden-Württemberg, Bayern, Hessen und Nordrhein-Westfalen, zusammengeführt von JedeSchule, Auswahl und Schreibweise angepasst"
      />
      <Aktion text="JedeSchule" tun={oeffne('https://jedeschule.codefor.de/')} />
      <Absatz titel="Schulferien" text="Ferienordnungen von Berlin, Baden-Württemberg, Bayern, Hessen und Nordrhein-Westfalen, alle Länder im Überblick bei der Kultusministerkonferenz" />
      <Aktion text="Ferienkalender der Kultusministerkonferenz" tun={oeffne('https://www.kmk.org/service/ferienregelung/ferienkalender.html')} />
      <Text style={u.titel} accessibilityRole="header">Open-Source-Lizenz</Text>
      <Absatz
        titel="MIT-Lizenz, Copyright (c) 2026 Andreas Heyden"
        text="Der Programmcode ist quelloffen. Ausgenommen sind die Daten der genannten Quellen und die Logos des Apostel-Gymnasiums und der Erzbischöflichen Liebfrauenschule Köln. Die Logos gehören den Schulen, wir zeigen sie mit ihrer Erlaubnis."
      />
      <Aktion text="Quellcode ansehen" tun={oeffne('https://www.busoderlaufen.de/quellcode')} />
      <Absatz
        titel="Enthaltene Software, MIT-Lizenz"
        text={[
          'React, React Native: Copyright (c) Meta Platforms, Inc. and affiliates',
          'Expo: Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)',
          'react-native-safe-area-context: Copyright (c) 2019 Th3rd Wave',
        ].join('\n')}
      />
      <Absatz titel="Schrift Oswald" text="The Oswald Project Authors, SIL Open Font License 1.1" />
      <Aktion text="SIL Open Font License" tun={oeffne('https://openfontlicense.org/')} />
      <Absatz titel="Text der MIT-Lizenz" text={MIT} />
    </ScrollView>
  );
}

const u = StyleSheet.create({
  titel: { paddingHorizontal: 16, paddingTop: 22, paddingBottom: 6, fontFamily: 'Oswald_500Medium', fontSize: 21, lineHeight: 31, color: NAVY },
});
