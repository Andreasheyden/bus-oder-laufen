# Bus oder laufen?

Womit bist du am schnellsten in der Schule? Die App vergleicht Bus und Bahn mit dem Fußweg und auf Wunsch mit dem Fahrrad. Für Berlin, Bonn, Frankfurt, Köln, München, Nürnberg und Stuttgart, mit Echtzeitdaten, im Browser auch für Bielefeld nach Fahrplan. Kostenlos, ohne Werbung, nicht kommerziell.

Web-App: https://www.busoderlaufen.de/ · [App für iPhone](https://apps.apple.com/de/app/bus-oder-laufen/id6849192961) · [Hilfe](https://www.busoderlaufen.de/hilfe.html) · [Wiki](https://github.com/andreasheyden/bus-oder-laufen/wiki)

Der Quellcode der iOS-App (React Native mit Expo, samt Widget und Siri-Kurzbefehl) liegt in [`ios-app`](ios-app). Starten: `npm install`, dann `npx expo run:ios`.

## Betrieb

- **Hochladen:** Jede Änderung der Website auf `main` geht über [`hochladen.yml`](.github/workflows/hochladen.yml) per SFTP zu STRATO. Vorher macht [`verkleinern.mjs`](.github/verkleinern/verkleinern.mjs) die Seiten kleiner und packt sie, im Repo bleiben sie lesbar. Startet ein Skript darin nicht, bricht der Ablauf hier ab, bevor etwas online geht. Erst wenn alle Dateien vollständig angekommen sind, ersetzen sie die bisherigen, danach werden sie online verglichen. Auch von Hand gestartet läuft das nur auf `main`. Nötig sind unter Settings › Secrets and variables › Actions drei Einträge: `STRATO_SERVER`, `STRATO_NUTZER` und `STRATO_PASSWORT`, dazu ein SFTP-Zugang mit dem Ordner der Website als Startverzeichnis.
- **Alarm:** Häufen sich bei Nutzern Ausfälle, schickt `zahlen.php` eine E-Mail an die Adresse im Impressum. Zusätzlich prüft [`pruefung.yml`](.github/workflows/pruefung.yml) tagsüber Website, Fahrplan, Nachsehen, Live-Daten, Wetter und Zähler. Geplant ist das alle 30 Minuten, GitHub lässt aber viele Läufe aus. Bei einer Störung schlägt der Lauf fehl, und GitHub schickt eine E-Mail.
- **Zähler:** `zahlen.php` zählt Aufrufe, Vergleiche, Abrufe bei fremden Diensten und Ausfälle je Tag, beim Verkehr auch je Stadt, anonym und ohne Cookies. Ansehen kann sie nur der Betreiber, [`tuer.php`](tuer.php) fragt dort nach dem Passwort.
- **Fahrplanabfragen:** Transitous ist ein Gemeinschaftsprojekt, und jede Suche macht dort viel Arbeit. Die Website sucht deshalb meist nur einmal, dafür gleich nach allem (`v6/plan` mit Fußweg und Rad). Danach sieht sie nur noch nach, ob die gezeigten Verbindungen stimmen (`v6/refresh-itinerary`). Neu sucht sie nach 15 Minuten, an einem anderen Ort oder wenn eine Verbindung ausfällt, ein Umstieg platzt oder sie deutlich später kommt, und auch dann, wenn das Nachsehen nicht klappt. Die iPhone-App fragt bis zu ihrer nächsten Version noch wie früher ab.
- Die frühere Adresse `andreasheyden.github.io/bus-oder-laufen` leitet weiter und muss bestehen bleiben, weil ältere Fassungen der App darauf verweisen.

## Lizenz

Der Programmcode steht unter der [MIT-Lizenz](LICENSE). Davon ausgenommen sind die Logos des Apostel-Gymnasiums (`apg.png`) und der Erzbischöflichen Liebfrauenschule Köln (`lfs.png`), beide auch in `ios-app/assets`. Die Rechte liegen bei den Schulen, die App zeigt sie mit deren Erlaubnis. Das Zeichen „Laden im App Store“ (`app-store.svg`) gehört Apple. Die Schrift Oswald (`oswald.woff2`, auf die nötigen Zeichen verkleinert) steht unter der [SIL Open Font License 1.1](oswald-lizenz.txt). Ausgenommen sind auch die Daten der folgenden Quellen.

## Quellen

- Fahrplan, Echtzeit und Adresssuche: [Transitous](https://transitous.org/sources/) mit den Daten der dort genannten Verkehrsbetriebe
- Karte und Wege: © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), ODbL
- Wetter: [Open-Meteo](https://open-meteo.com/), CC BY 4.0
- Leihräder in Berlin (nextbike), Bielefeld (meinSiggi-Rad), Bonn (Welo), Köln (KVB-Rad), München (MyRadl) und Nürnberg (VAG_Rad): [GBFS-Daten von nextbike](https://gbfs.nextbike.net/maps/gbfs/v2/nextbike_kg/gbfs.json), CC0 1.0
- Leihräder in Frankfurt (Call a Bike): [GBFS-Daten von MobiData BW](https://mobidata-bw.de/dataset/bikesh), [Datenlizenz Deutschland Namensnennung 2.0](https://www.govdata.de/dl-de/by-2-0)
- Schulen (`schulen.json`): amtliche Schulverzeichnisse von Berlin, Baden-Württemberg, Bayern, Hessen und Nordrhein-Westfalen, zusammengeführt von [JedeSchule](https://jedeschule.codefor.de/), Auswahl und Schreibweise angepasst
- Schulferien: Ferienordnungen derselben fünf Länder, im Überblick bei der [Kultusministerkonferenz](https://www.kmk.org/service/ferienregelung/ferienkalender.html), dazu die beweglichen Ferientage in Frankfurt vom Staatlichen Schulamt (bis Sommer 2028)
