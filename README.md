# Bus oder laufen?

Die App vergleicht Bus und Bahn mit dem Fußweg und auf Wunsch mit dem Fahrrad und sagt, womit du am schnellsten ans Ziel kommst. Für Berlin, Frankfurt, Köln und Stuttgart, mit Echtzeitdaten. Kostenlos, ohne Werbung, nicht kommerziell.

Web-App: https://andreasheyden.github.io/bus-oder-laufen/

Der Quellcode der iOS-App (React Native mit Expo, samt Widget und Siri-Kurzbefehl) liegt in [`ios-app`](ios-app). Starten: `npm install`, dann `npx expo run:ios`.

## Lizenz

Der Programmcode steht unter der [MIT-Lizenz](LICENSE). Davon ausgenommen sind das Logo des Apostel-Gymnasiums (`apg.png`, auch in `ios-app/assets`), dessen Rechte bei der Schule liegen, und die Daten der folgenden Quellen.

## Quellen

- Fahrplan, Echtzeit und Adresssuche: [Transitous](https://transitous.org/sources/) mit den Daten der dort genannten Verkehrsbetriebe
- Karte und Wege: © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), ODbL
- Wetter: [Open-Meteo](https://open-meteo.com/), CC BY 4.0
- Schulen (`schulen.json`): amtliche Schulverzeichnisse von Berlin, Baden-Württemberg, Hessen und Nordrhein-Westfalen, zusammengeführt von [JedeSchule](https://jedeschule.codefor.de/), Auswahl und Schreibweise angepasst
- Schulferien: Ferienordnungen derselben vier Länder, im Überblick bei der [Kultusministerkonferenz](https://www.kmk.org/service/ferienregelung/ferienkalender.html)
