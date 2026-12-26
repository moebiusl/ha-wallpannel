# HA Wallpanel

## Installation

1. Dieses GitHub-Repository in Home Assistant als Add-on-Repository hinzufuegen.
2. Add-on-Store neu laden.
3. "HA Wallpanel" installieren.
4. Add-on starten.
5. Die Oberflaeche ueber "Web UI" oder Ingress oeffnen.

## Geräte und Räume automatisch aus HA

Geräte, Räume, Namen und Sichtbarkeit werden zentral in Home Assistant gepflegt. Die Raumansichten nehmen neue unterstützte Geräte automatisch auf und laden Änderungen während des Betriebs nach. Lampen, Musik und Heizung werden anhand ihrer HA-Typen und Fähigkeiten dargestellt. Pro Tablet genügt normalerweise die Zuordnung zu einem HA-Raum.

Die Kameraauswahl und die Startseiten-Lichtdaten folgen ebenfalls HA. Die älteren `entity_light_*`-Werte und Kamera-Namens-/Eventbild-Zuordnungen sind Kompatibilitätsoptionen; die automatische Geräteauswahl benötigt sie nicht. go2rtc-Streamüberschreibungen bleiben optional. Die installationsbezogenen Sonderkarten für Tor, Energie, Müll und Wassertank enthalten noch feste Altzuordnungen und sind noch nicht vollständig auf das automatische Modell umgestellt.

## Konfiguration

Es ist keine manuelle Token-Konfiguration noetig. Das Add-on setzt:

- `HA_URL=http://supervisor/core`
- `HA_TOKEN=$SUPERVISOR_TOKEN`

Damit spricht die App intern mit Home Assistant.

Diese Werte kannst du im Add-on unter **Konfiguration** setzen:

- `ha_url` – normalerweise leer lassen. Optional eine eigene Home-Assistant-URL setzen.
- `ha_token` – normalerweise leer lassen. Nur als Fallback nutzen, falls dein HA-System dem Add-on keinen Supervisor-Token bereitstellt.
- `go2rtc_public_url` – go2rtc-Adresse, z.B. `http://192.168.178.10:1984`. Normalerweise leer lassen: Das Add-on nutzt dann automatisch die IP des HA-Hosts mit `go2rtc_port`.
- `go2rtc_port` – Port fuer automatische go2rtc-Ableitung, Standard `1984`
- `settings_pin` – PIN fuer die Optionen im Wallpanel. Standard `1111`; bitte eine eigene PIN setzen.
- `allowed_hosts` – Normalerweise leer lassen. IP-Adressen, `homeassistant.local`, andere `.local`-/Heimnetznamen und Ingress funktionieren immer. Nur wenn das Wallpanel ueber eine eigene Domain geoeffnet wird, diese hier kommagetrennt eintragen, z.B. `wallpanel.example.de`. Andere Domains werden zum Schutz vor DNS-Rebinding abgewiesen.
- `entity_light_main`, `entity_light_secondary`, `entity_light_third` – Licht-Entities fuer die Home-Kacheln. `entity_light_third` leer lassen, wenn es keine dritte Lampe gibt.
- `camera_*_name` – Anzeigename der Kamera
- `camera_*_event_image` – Event-Bild-Entity, z.B. `image.hof_event_image`
- `camera_*_live` – Home-Assistant-Kamera-Entity, z.B. `camera.hof`
- `camera_*_stream` – optionaler go2rtc-Streamname. Normalerweise leer lassen: Das Add-on erkennt den Stream automatisch (gleicher Name wie die Entity, Kurzname wie `hof` oder – bei Eufy – die Seriennummer des Geräts).

Live-Ansicht: Das Add-on holt den Stream selbst von go2rtc und reicht ihn als MJPEG an das Tablet weiter – das funktioniert auch auf alten iPads (iOS 9), das Tablet muss go2rtc nicht direkt erreichen. Bei Eufy-Kameras (Integration `eufy_security`) startet das Add-on dafür automatisch den P2P-Livestream und stoppt ihn wieder, wenn niemand mehr zuschaut. Der Start kann einige Sekunden dauern; kommt nach 25 Sekunden kein Bild, wird das Event-Bild angezeigt.

## Tablets verwalten

Jedes iPad, das das Wallpanel öffnet, meldet sich mit einer eigenen Kennung an. Verwaltet wird unter `http://<HA-IP>:3000/verwaltung`, z. B. beim Rundgang mit dem eigenen iPad (über „Zum Home-Bildschirm“ gibt es ein eigenes Symbol). Das verwaltende Gerät zählt dort nicht als Wand-iPad und bleibt nach der PIN bis zu 8 Stunden entsperrt.

- Im Seitenmenü steht jedes iPad; ungespeicherte Änderungen bleiben beim Wechseln erhalten (bis zum Neuladen der Seite).
- Je iPad: Name & Räume, Startseite, Nacht & Schoner, Ton & Anzeige. Änderungen kommen innerhalb weniger Sekunden an.
- „Identifizieren“ zeigt den Namen groß auf dem iPad und pingt einmal (nur wenn dort der Ton einmal angetippt wurde).
- „Neu laden“ fragt vorher nach. Das iPad lädt neu, sobald dort kein Fenster offen ist.

Die Verwaltung funktioniert über die direkte Adresse im Heimnetz, derzeit nicht über die Seitenleiste von Home Assistant. Dieselben Einstellungen gibt es auch im Panel unter **Apps → Einstellungen**. Port `3000` nicht ins Internet freigeben.

## Hausübersicht, Meldungen und Klingel-Verlauf

- **Hausübersicht** (Apps oder Kachel): Zustand des Hauses, „Wir gehen“ schaltet Lampen aus, pausiert Musik und senkt die Heizung.
- **Meldungen** (Verwaltung): „Fertig“-Meldung für Hausgeräte und Wasser-Wächter, beide standardmäßig aus.
- **Energiepreise** (Verwaltung → Heizung & Energie): Ohne Preise werden keine Kosten angezeigt.
- **Klingel-Verlauf** (Sicherheit): Bilder bleiben 7 Tage im Add-on.

Nach einem Add-on-Update laden sich die Tablets automatisch neu, sobald sie kurz nicht bedient werden.

### Design

Das Wallpanel hat ein einziges Design, das neue Panel unter `/panel/`. Die früheren Designs „Klassisch“ und „Apple“ gibt es nicht mehr. Alte Adressen und Homescreen-Symbole (`/`, `start.html`, `raum.html` …) leiten automatisch auf das Panel um. Die Verwaltung (iPads, Klingel & Töne, Meldungen, Energiepreise, Automationen, System, Add-ons & Info) ist eine Ansicht im Panel und über `/verwaltung` erreichbar. Sie ist mit der PIN geschützt.

### Regenradar

Auf der Wetterseite lässt sich je iPad der Abschnitt „Elbe-Pegel Riesa“ einschalten (Wasserstand, Einstufung, Entwicklung, Durchfluss; Quelle PEGELONLINE, Messstelle Riesa als nächste bei Strehla). Die Wetterseite zeigt ein bewegtes Regenradar: die Radarbilder der letzten zwei Stunden (RainViewer) auf einer Karte von OpenStreetMap, mit Zeitleiste, Play/Pause und deinem Standort (aus der HA-Konfiguration). Darüber steht, wann der Regen bei dir anfängt oder aufhört; das kommt aus einer 15-Minuten-Modellprognose von Open-Meteo, dazu gibt es den Niederschlagsverlauf der nächsten Stunden. Es gibt keine Radar-Zukunftsbilder, die Prognose steht nur als Text und Verlauf da.

Das Add-on holt nur kleine fertige Kartenkacheln und gibt sie weiter; Karten werden bis zu sieben Tage zwischengespeichert. Fällt eine der Quellen aus, zeigt es den letzten guten Stand bis zu drei Stunden weiter (als „veraltet“ gekennzeichnet). Das Radar braucht Internetzugang zu `api.rainviewer.com`, `tilecache.rainviewer.com`, `api.open-meteo.com` und `tile.openstreetmap.org`.

### Klingel

Klingelt es, zeigen die Tablets ein großes Popup mit dem Live-Bild der Klingelkamera und Buttons für „Hoftor auto öffnen“ und Licht. Klingel-Signal, Kamera und Licht-Buttons werden automatisch erkannt und lassen sich unter **Optionen → Tablets → Klingel** anpassen. Mit „Klingel testen“ lässt sich das Popup ausprobieren.

### Mitteilungen aus Home Assistant

In einer Automation ein Event auslösen – `tablet` ist der Tablet-Name oder `all`:

```yaml
action: event
event: wallpanel_notify
event_data:
  tablet: Flur
  title: Hoftor
  message: Das Tor ist seit 10 Minuten offen.
  duration: 60
```

Statt `message` geht auch `command: doorbell`, `command: reload` oder `command: identify`.

Mit `sound` spielt das Tablet einen Ton: `gong`, `glocke`, `ping`, `hinweis`, `alarm` oder `none`. Ohne `sound` gilt der Mitteilungston aus Optionen → Tablets → Töne. Nur `sound` ohne `message` spielt den Ton ohne Mitteilung.

Mit `speak: true` wird die Mitteilung nach dem Ton vorgelesen – mit der Stimme der bevorzugten Assist-Pipeline in HA.

### Hoftor automatisch länger offen halten

Ohne Bedienelement, im Hintergrund: Beginnt das Tor zu öffnen (Status `FAEHRT_AUF`, egal wie ausgelöst), drückt das Add-on „+60 s“ nach, sobald der Schließ-Countdown fast abgelaufen ist – solange eine der Hof-Kameras noch eine Person erkennt (`binary_sensor.hof_person_detected`, `einfahrt_`, `hof_von_garage_`, `werkstatt_richtung_garten_person_detected`), höchstens 5 Minuten ab dem Öffnen, bei jeder Temperatur. Eine Person gilt 60 Sekunden nach der letzten Meldung noch als auf dem Hof (auch direkt nach dem Öffnen). Löst die Lichtschranke aus oder schließt das Tor, endet es. Der Countdown `-1` bedeutet: läuft nicht, dann wird nichts gedrückt. Ist der Countdown nicht lesbar, drückt es alle 45 Sekunden. Im Dialog „Torsteuerung“ steht währenddessen ein Hinweis mit „Abbrechen“ (`POST /api/tor/hold/cancel`). Ein Neustart des Add-ons beendet es. Abschalten: Umgebungsvariable `GATE_HOLD=off`.

### Verbrauchs-Timer

Optionale App für ein grobes Abbild des Verbrauchs, zum Beispiel beim Duschen: Person antippen (der Timer startet sofort), duschen, **Stopp** drücken. Das Panel zeigt Dauer, Wasser (Liter), Strom (kWh) und Gas und legt den Eintrag in den Verlauf.

- **Einschalten** je Tablet unter *Einstellungen → Dieses Tablet → Ton & Anzeige → App „Verbrauchs-Timer“ anzeigen*. Danach erscheint die Kachel unter *Apps*.
- **Personen** werden in der Verwaltung unter *Verbrauchs-Timer* angelegt (bis zu 8 Namen, gelten für alle Tablets, PIN nötig). Jede Person bekommt eine große Start-Kachel. Ohne Person startet die Kachel „Timer N“; die Nummer zählt hoch. Ohne angelegte Personen gibt es nur diese eine Kachel.
- Es gibt **einen Timer für das ganze Haus**, denn die Zähler messen das ganze Haus. Er läuft auf dem Server weiter (Bildschirmschoner, Neuladen der Seite, Neustart) und alle Tablets zeigen denselben Stand. Eine PIN ist zum Starten und Stoppen nicht nötig.
- **Verlauf** (letzte 200 Messungen) liegt in `usage-timer.json` im Datenordner. Er lässt sich nach Person filtern und zeigt dann Anzahl sowie Durchschnitt von Dauer, Wasser und Strom. Je Eintrag kann die Person gewechselt oder der Eintrag gelöscht werden. Wird eine Person aus der Liste entfernt, behalten ihre alten Einträge den Namen.
- Gemessen werden die Zähler aus den Energie-Einstellungen von Home Assistant (Netzbezug, Gas, Wasser). Ein Zähler, der dort fehlt, wird ausgeblendet. Es ist das ganze Haus, andere Geräte laufen mit; die Werte sind ein grobes Abbild. Wie fein sie sind, hängt von der Auflösung der Zähler ab.
- Messungen unter 5 Sekunden gelten als Fehlbedienung und werden nicht gespeichert. Wurde ein Zähler zwischendurch zurückgesetzt, zeigt der Eintrag für diesen Wert „–“.

### Durchsagen

Über das Megafon oben rechts kann jedes Tablet eine Durchsage an alle oder an ein bestimmtes Tablet schicken, wahlweise vorgelesen. Die Schnell-Durchsagen (Buttons) legst du unter Optionen → Tablets → Schnell-Durchsagen fest.

### Töne zuverlässig abspielen

iOS spielt Töne erst ab, nachdem das Tablet seit dem Laden der Seite einmal berührt wurde, und jeder Seitenwechsel setzt das zurück. Damit z. B. die Klingel auch im Bildschirmschoner zu hören ist, das Wallpanel über `http://<HA-IP>:3000/start.html` zum Homescreen hinzufügen. Diese Rahmenseite bleibt dauerhaft geladen und muss nur einmal nach dem Start berührt werden.

## Direkter Zugriff

Neben Ingress wird Port `3000` nach aussen angeboten. Das ist praktisch fuer alte iPads, die du direkt aufrufen kannst:

`http://homeassistant.local:3000`

## Adventskalender

1. In den Add-on-Optionen `advent_key` (Schlüssel zur Kalenderdatei) und `advent_pin` (eigene PIN für die Verwaltung) setzen, dann das Add-on neu starten.
2. Ohne weitere Einstellung bekommt das Küchen-iPad den Kalender (Name oder Hauptraum „Küche“). Unter `/kalender` → „Wo ist der Kalender?“ lässt sich das ändern. Nur dort erscheinen Karte und Popup mit Ton. Am iPad geht es auch unter Einstellungen → Dieses Tablet → Startseite: bei einer der Kacheln oben „Adventskalender“ wählen.
   Beim selben iPad lässt sich „Zweiter Knopf“ wählen: Dort erscheint bei der Teamaufgabe der zweite Knopf mit Ton. Ohne Auswahl erscheint er still auf allen anderen iPads.
3. Stand, Verlauf und Auslösen: `http://<HA-IP>:3000/kalender`, der Eintrag „Wallpanel“ in der Seitenleiste von Home Assistant (auch von unterwegs) oder Verwaltung → Adventskalender.
4. Auf dem iPad das richtige Türchen suchen und den eigenen Namen antippen – ohne PIN. `advent_pin` schützt nur die Verwaltung.
5. Hörproben für Liederrätsel unter `/kalender` → Hörproben hochladen (`song1.mp3`, `song1_lang.mp3` …). Sie liegen nur beim Add-on, nicht im Repository.

Ohne Schlüssel bleibt der Kalender unsichtbar. Aufgaben entstehen aus `private/advent/` (nicht im Repository) mit `node -r ts-node/register/transpile-only scripts/advent-pack.cjs`.
Freigaben richten sich nach deutscher Winterzeit.
