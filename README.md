# HA Wallpanel

Touch-optimiertes Wallpanel fuer Home Assistant.

## Als Home-Assistant-Add-on installieren

1. Dieses Repository nach GitHub pushen.
2. In Home Assistant zu **Einstellungen > Add-ons > Add-on Store** gehen.
3. Oben rechts **Repositories** oeffnen.
4. Die Repository-URL hinzufuegen:

   `https://github.com/moebiusl/ha-wallpannel`

5. Store neu laden, **HA Wallpanel** installieren und starten.

Das Add-on nutzt automatisch die interne Home-Assistant-API ueber `SUPERVISOR_TOKEN`; du musst im Add-on keinen Long-Lived Access Token eintragen.

## Auf alten iPads

Am zuverlaessigsten ist der direkte Zugriff ueber den freigegebenen Port:

`http://homeassistant.local:3000`

Ingress ueber die Home-Assistant-Weboberflaeche ist ebenfalls aktiviert.

## Lokale Entwicklung

```bash
npm install
npm run dev
```

Lokal werden `HA_URL` und `HA_TOKEN` aus `.env` genutzt.

## Designs und Tabletverwaltung

Das Wallpanel hat nur noch ein Design, das neue Panel unter `/panel/`. Die früheren Designs Klassisch und Apple wurden entfernt; alte Adressen (`/`, `/start.html`, `/raum.html` …) leiten auf das Panel um. Über **Einstellungen → Alle Tablets** lassen sich Name, Räume, Bildschirmschoner und mehr pro Tablet aus der Ferne einstellen; weitere Reiter betreffen Klingel & Töne, Automationen, System und Add-ons. Die Verwaltung ist direkt über `/verwaltung` erreichbar. Alte gespeicherte Design-Einstellungen (Klassisch, Apple, Apartment) werden als Panel gelesen.

Lokale Änderungen, behobene Fehler, Prüfungen und weitere Verbesserungen: [LOCAL-REVIEW.md](LOCAL-REVIEW.md).

## Geräte automatisch aus Home Assistant

Geräte, Räume, Namen und Sichtbarkeit werden in Home Assistant gepflegt. Neue unterstützte Geräte erscheinen automatisch im zugewiesenen Raum; Änderungen werden während des Betriebs nachgeladen. Im Wallpanel genügt normalerweise die Zuordnung des Tablets zu einem HA-Raum.

Verhalten, Aktualisierungsintervalle und noch installationsbezogene Sonderkarten: [HA-AUTOMATIK.md](HA-AUTOMATIK.md).

## Neuer Entwurf für alte iPads

Der bedienbare Entwurf unter [`/mockup/`](http://localhost:3000/mockup/) behält die ursprüngliche Übersicht mit Kamera, Wetter und Schnellaktionen bei und übernimmt modernere Raumkarten aus dem Apartment-Wallpanel. Er verwendet ausschließlich Beispieldaten und ist auf iOS 9 als Ziel ausgerichtet. Die Tablet-Einstellungen sind direkt per Demo-PIN `1310` und ebenso zentral erreichbar. Konzept, Filterregeln, Testgrößen und offene Geräteprüfung: [MOCKUP.md](MOCKUP.md).

## Neue Live-Oberfläche lokal testen

Unter **[http://localhost:3000/panel/](http://localhost:3000/panel/)** läuft die neue Oberfläche mit echten HA-Daten. Auf dem iPad im selben WLAN: **http://192.168.178.150:3000/panel/** (Mac eingeschaltet lassen). Geräteaktionen werden wirklich ausgeführt.

Die Übersicht behält Kamera, Wetter, Energie, Tor, Abfall und Status. Raumkarten zeigen HomePod-Cover/Titel/Play/Lautstärke, weitere Musikoptionen per Halten oder Cover-Tipp, Halbkreis-Heizungsregler und Lichtkacheln mit senkrechtem Regler beziehungsweise Schalter beim langen Drücken. Einstellungen sind mit der bestehenden Verwaltungs-PIN geschützt; „Dieses Tablet“ und „Alle Tablets“ speichern dieselben zentralen Profile.

Optionale **Musikseite** (je iPad unter Startseite → „Musikseite“, Schlüssel `home.music` im Tablet-Profil): rechts neben Home, eine drehende Schallplatte mit dem Albumcover als Etikett, Titel, Interpret, Fortschrittsbalken, Zurück/Play/Weiter und Lautstärke; der Tonarm wandert mit der Titelposition von außen nach innen (Attribute `media_position`/`media_duration`). Der Tonarm ist ziehbar: abheben (nach außen) = Pause, auf die Platte setzen = weiterspielen bzw. spulen (`media_seek`, nur wenn das Gerät Spulen kann). Der Musik-Knopf steht links neben Wetter. Gezeigt wird der laufende Player (zuerst in den Räumen des iPads), bei mehreren erreichbaren Geräten per Auswahl wechselbar. Frontend: `public/panel/music-page.js`.

Abdunkeln: Die dunkle Nachtschicht fängt keinen Tipp mehr ab. Ein Tipp macht sofort hell und löst gleichzeitig den Knopf darunter aus; nur der Bildschirmschoner mit Uhr weckt weiterhin ohne Auslösen.

Die isolierte Beispieldaten-Vorschau bleibt unter `/mockup/`, die Verwaltung unter `/verwaltung`. Details und Testgrenzen: [PANEL-LOKAL.md](PANEL-LOKAL.md). Es wurde nichts committed, gepusht oder ausgerollt.
