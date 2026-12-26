## 1.33.0

- Wetterseite: Neuer Abschnitt „Elbe bei Riesa“ mit Wasserstand, Einstufung (niedrig/normal/hoch), Entwicklung der letzten drei Stunden, Durchfluss und Mittelwert. Riesa ist die nächste Messstelle bei Strehla (Pegel Strehla selbst gibt es in den öffentlichen Daten nicht). Quelle: PEGELONLINE der Wasserstraßenverwaltung, frei und ohne Konto; der Server merkt sich die Werte zehn Minuten.
- In der Verwaltung je iPad unter „Wetterseite“ als eigener Abschnitt „Elbe-Pegel Riesa“ an- und abwählbar (bei neu eingerichteten Wetterseiten vorausgewählt; bei bestehenden einmal anhaken)
- Fällt die Quelle aus, steht dort ein Hinweis; Wetter und Radar laufen unverändert weiter

## 1.32.1

- Spulen mit dem Tonarm: Lehnt ein Lautsprecher das Spulen ab, steht jetzt „Dieses Gerät kann gerade nicht spulen.“ statt „Anfrage fehlgeschlagen (500)“. Die Seite merkt sich das für dieses Gerät, versucht es nicht erneut, und der Tonarm springt zurück
- Nach dem Spulen startet bei pausierter Musik die Wiedergabe zuverlässig (vorher konnte der Abspielbefehl verschluckt werden)
- Im Add-on-Log steht bei einem abgelehnten Befehl jetzt der Grund von Home Assistant

## 1.32.0

- Musikseite: Der Tonarm lässt sich anfassen. Nach außen ziehen und loslassen = Pause, auf die Platte setzen = dort weiterspielen (vor- und zurückspulen, wenn der Lautsprecher Spulen kann; sonst startet nur die Wiedergabe). Beim Ziehen zeigt der Balken die Zielzeit
- Der Equalizer in der Raumauswahl steht jetzt mittig neben dem Namen
- Neu freigegeben: Spul-Befehl `media_seek` für Musikgeräte (Position 0 bis 24 Stunden)

## 1.31.3

- Musikseite: Die Schallplatte dreht sich ohne Ruckeln weiter. Vorher sprang sie bei jeder Aktualisierung (alle paar Sekunden) auf den Anfang der Drehung zurück

## 1.31.2

- Musikseite: Der ganze Seitenhintergrund ist jetzt das Cover des laufenden Titels, weich verschwommen (auch auf alten iPads)
- Raumauswahl: bis drei Geräte in einer Reihe, ab vier in zwei gleich langen Reihen; die Knöpfe füllen jeweils die ganze Breite

## 1.31.1

- Musikseite überarbeitet: größere Platte, die den Platz nutzt, weicher Cover-Hintergrund, Karte mit Titel, Fortschrittsbalken (Zeit und Restzeit), Tasten und Lautstärke
- Der Tonarm wandert mit dem Titel von außen nach innen und hebt bei Pause ab
- Raumauswahl als runde Auswahlknöpfe, laufende Geräte mit kleinem Equalizer
- Der Musik-Knopf steht jetzt links neben Wetter (auch beim Wischen)

## 1.31.0

- Neue Musikseite (je iPad unter „Startseite“ einschaltbar): rechts neben Home dreht sich eine Schallplatte mit dem Albumcover des laufenden Titels als Etikett. Dazu Titel, Interpret, Zurück/Play/Weiter und Lautstärke; der Tonarm legt sich beim Abspielen auf. Bei mehreren Lautsprechern lässt sich das Gerät wählen
- Abdunkeln ohne Uhr: Ein einziger Tipp macht jetzt hell und löst gleich den Knopf darunter aus (vorher musste man erst aufwecken und dann noch einmal tippen). Zeigt der Bildschirmschoner die Uhr, weckt der erste Tipp weiterhin nur

## 1.30.0

- Hoftor: Öffnet sich das Tor (Fernbedienung, Tablet oder HA), hält das Add-on es im Hintergrund länger offen, solange eine der Hof-Kameras (Hof, Einfahrt, Hof von Garage, Hof Richtung Garten) noch eine Person erkennt – mit „+60 s“, höchstens 5 Minuten ab dem Öffnen, bei jeder Temperatur. Es gibt dafür keinen Knopf. Praktisch beim Eiskratzen oder wenn man etwas aus dem Schuppen holt
- Eine Person gilt 60 Sekunden nach der letzten Meldung noch als auf dem Hof, auch kurz nach dem Öffnen. Löst die Lichtschranke aus oder schließt das Tor, endet es sofort. Ohne Person gilt die normale Schließzeit des Tors
- Im Dialog „Torsteuerung“ steht während der Verlängerung ein Hinweis mit „Abbrechen“. Abschalten mit der Umgebungsvariable `GATE_HOLD=off`. Alle Schritte stehen in der Aktivitäts-Liste

## 1.29.0

- Adventskalender, Türchen 24 komplett neu: fünf Fingerabdruck-Felder halten, alle Hinweise setzen sich zu den Koordinaten zusammen, Zoom von der Erde bis FUNDORA mit rollenden Ziffern, Schlüssel und Tür, Film
- Danach die Attraktionen als Liste, der Gutschein mit Countdown und Konfetti, eine Statistik und der Abschied
- Töne und Musik zum Beat, Lautstärkeregler oben links (Film jetzt auch für alte iPads abspielbar)
- Die Karte im Panel zeigt „Eure Reise geht weiter“ nicht mehr; nach dem Finale steht dort „Frohe Weihnachten“
- Das Kalender-Paket ist größer (Karten, Film, Musik)

## 1.28.4

- Unterseiten der Apps (z. B. Licht-Zeiten) starten immer oben und bleiben nicht mehr unter der Kopfzeile hängen
- Schlittenrennen wird mit jeder Stufe schneller und dichter, ab Stufe 3 sperren manchmal zwei Spuren

## 1.28.3

- Die App „3D-Drucker“ zeigt das Kamerabild direkt auf der Seite; Antippen vergrößert es

## 1.28.2

- Druckerkamera zeigt Einzelbilder, die sich alle paar Sekunden erneuern (ein Livestream lief auf alten iPads nicht)
- Die Seiten „Škoda“ und „3D-Drucker“ bleiben auf alten iPads nicht mehr leer

## 1.28.1

- Die Druckerkamera bleibt in der Kameraleiste, springt bei Bewegung aber nicht mehr ins große Bild auf der Startseite

## 1.28.0

### 3D-Drucker (Bambu Lab)
- Während eines Drucks: Restzeit oben in der Kopfleiste und eine Karte unter „Status & Hinweise“; Antippen zeigt das Livebild
- Neue App „3D-Drucker“ mit Fortschritt, Schicht, Temperaturen, Kamera und den vier AMS-Fächern
- Die Druckerkamera steht nicht mehr bei den Kameras ums Haus

### Škoda
- Neue App „Škoda“ mit Verriegelung, Reichweite, Tank, Kilometerstand, Türen, Fenstern und Standort (zu Hause/unterwegs)
- Nur Anzeige, es wird nichts geschaltet

## 1.27.0

### Adventskalender
- Neue Aufgaben für mehrere Türchen (15 bis 21), darunter Wichtel-Labyrinth, Jingle Bells und Weihnachts-Ninja
- Weitere Spiele in Games: Wichtel-Weg, Geschenkeschieber und ein Rhythmus-Spiel mit Liedauswahl
- Kalender-Verwaltung unter /kalender erweitert

### Games
- Rhythmus: ein Spiel mit mehreren Liedern zur Auswahl, Bestenliste je Lied
- Die Seite bleibt nach Tastatur und Drehen des iPads in voller Höhe

## 1.26.0

### Neue App „Licht-Zeiten“
- Unter Apps: wie lange das Hof- und Kellerlicht nach Tor/Tür zu noch an bleibt, mit + und −
- Hof: Das Licht bleibt an, solange Tor oder Tür offen sind
- „Dauer“-Schalter für Hof und Keller: das Licht bleibt an, bis du ihn wieder ausschaltest
- Die Werte liegen in Home Assistant; die Automationen dort lesen sie

### Startseite
- Laufende Timer (Hoflicht, Boiler, Hoftor) und eingeschaltete Dauer-Schalter erscheinen unter „Status & Hinweise“

## 1.25.0

### Adventskalender
- Neue Türchen und viele neue Arten von Rätseln und Spielen
- „Eure Weihnachtsreise“ mit Kapiteln, Fundstücken und kleinen Überraschungen
- Während Animationen laufen, sind die Knöpfe kurz gesperrt; „Zurück“ steht oben links
- Webportal erweitert

### Neue App „Games“
- Spiele erscheinen unter Apps → Games, sobald sie im Adventskalender geschafft wurden
- Bestenliste mit Siegertreppchen; vor dem Spiel den Namen wählen oder als Gast mitspielen
- Brettspiele zu zweit an einem iPad oder an zwei iPads

### iPads
- „Alle iPads neu laden“ wirkt schneller: auch am Fenster „Neue Version“ und auf unbenutzten iPads
- Die rote 1 erscheint nur noch, wenn das iPad eine neue Oberfläche laden kann

## 1.24.0

### Adventskalender: Teamknopf
- Deutlicher Hinweis, dass jemand gleichzeitig auf einem anderen iPad mitdrücken muss
- Beim Halten sieht man, ob der zweite Knopf noch fehlt oder schon beide drücken

## 1.23.0

### Regenradar mit Verlauf
- Die Wetterseite zeigt immer eine Regenkarte, auf der man sieht, wie der Regen in den letzten rund zwei Stunden gezogen ist; mit ❚❚/▶ und Uhrzeit
- Die Wochentage der Vorhersage sind deutsch
- Das Wolken-Symbol sitzt auch auf alten iPads mittig im Knopf

## 1.22.0

### Wetterseite
- Freiwillige Seite links neben Home (Wolken-Symbol oder nach rechts wischen): Außentemperatur, Vorhersage, Wetterstation, wahlweise Regenradar
- Je iPad unter Dieses Tablet → Startseite → Wetterseite einschalten

### Räume ordnen
- Unter „Name & Räume“ lassen sich die Räume mit ↑ und ↓ ordnen; die Reihenfolge gilt für die Kopfleiste und das Wischen
- Beim Wischen wird die Seite nur noch verschoben, nicht mehr ausgeblendet

## 1.21.0

### Wischen zwischen den Seiten
- Home, die zugeordneten Räume und Apps lassen sich durchwischen: Die Seite folgt dem Finger, ein Schild zeigt das Ziel
- Regler, Schieber und die Regenkarte behalten ihre eigene Geste; bei offenen Fenstern, in den Einstellungen und im Adventskalender wird nicht gewischt

## 1.20.0

### Einstellungen aufgeräumt
- Heizung, Energiepreise und Verbrauchs-Timer auf einer Seite „Heizung & Energie“
- „Add-ons & Info“ und „Automationen“ entfallen; Version und Update-Knopf stehen oben unter „System“

### Familien-Adventskalender
- Kalenderseite bildschirmfüllend mit 24 durcheinander hängenden Türchen: erst suchen, dann öffnet es sich mit Ton
- Der Seitenleisten-Eintrag in Home Assistant öffnet jetzt das Kalender-Webportal
- „Adventskalender“ ist je iPad als Kachel oben wählbar (Einstellungen → Dieses Tablet → Startseite)
- Weihnachtskarte auf der Startseite ersetzt eine der oberen Kacheln (je iPad wählbar), mit Countdown
- Kalenderseite: Namen antippen (ohne PIN), Eingabe klappt auf Wunsch von unten auf; Bilder, große Emojis und Teamknopf über zwei iPads
- Wörter legt man aus Buchstaben, ohne Tastatur; die langen Hörproben erscheinen, wenn alle kurzen angespielt sind
- Haben alle vier gelöst, erscheint „Jetzt lösen“; der Tageshinweis kommt groß ins Bild und wird auf der Hinweisseite hervorgehoben
- Vor dem ersten Türchen zeigt die Karte nur den Countdown und ist gesperrt
- Sterne-Regen, wenn etwas gelöst ist; die App-Kachel trägt das Kalenderbild
- Liederrätsel: erst 3 Sekunden anspielen, auf Wunsch 8; die Hörproben lädt man im Webportal hoch
- Der Kalender erscheint ohne Einstellung auf dem Küchen-iPad, weitere wählt man in der Verwaltung; nur dort klingelt das Popup
- Teamaufgabe: In der Verwaltung wählbar, welches iPad den zweiten Knopf mit Ton zeigt
- Von selbst klingelt nur das erste Türchen einmal um 18:30; wer das Popup schließt, schließt es überall
- Popup mit Bild und Ton beim ersten Türchen; Ton beim Start und beim Lösen eines Rätsels
- Gemeinsames Tagesergebnis erst, wenn alle vier gelöst haben; Seite „Alle Hinweise“
- Webportal unter `/kalender` und Verwaltung → Adventskalender: Stand, Verlauf, gezielt öffnen, Popup senden, Uhrzeit ändern, zurücksetzen
- Aufgaben, Lösungen, Bild und Töne liegen verschlüsselt im Add-on; neue Optionen `advent_key` und `advent_pin`

## 1.19.1

### Abfall
- Steht die Leerung heute oder morgen an, zeigt die Karte „Heute“ bzw. „Morgen“ statt „in 1 Tagen“

## 1.19.0

### Verbrauchs-Timer (neue App)
- Optionale App unter Apps: Person antippen, duschen, Stopp – Dauer, Wasser, Strom und Gas der Messung stehen im Verlauf
- Einschalten je Tablet unter Einstellungen → Dieses Tablet → Ton & Anzeige
- Personen legt man in der Verwaltung an (Reiter „Verbrauchs-Timer“, bis zu 8); jede Person bekommt eine große Start-Kachel, ohne Person heißt der Timer „Timer 1“, „Timer 2“ …
- Ein Timer für das ganze Haus, läuft auf dem Server weiter (Bildschirmschoner, Neuladen, Neustart); alle Tablets zeigen denselben Stand
- Die Seite nutzt die ganze Fläche: links Uhr, Verbrauch und Start-Kacheln, rechts der Verlauf
- Verlauf der letzten 200 Messungen bleibt erhalten, mit Filter je Person, Durchschnittswerten, Person ändern und Löschen
- Grobes Abbild des ganzen Hauses: fehlende Zähler werden ausgeblendet, zu kurze Messungen (unter 5 Sekunden) nicht gespeichert

## 1.18.0

### Durchsagen mit Antwort
- Nach dem Senden schließt sich das Durchsage-Fenster auf dem sendenden iPad
- Durchsagen von einem iPad zeigen beim Empfänger Antwort-Knöpfe: „Ja, ich komme“, „Okay“, „Gleich“, „Nein, gerade nicht“
- Die Antwort kommt beim Absender als Mitteilung „Antwort“ an („Küche: Ja, ich komme“) und wird vorgelesen, wenn die Durchsage vorgelesen wurde
- Die Schnell-Durchsagen sind so breit wie ihr Text, stehen in mehreren Zeilen und brechen lange Texte im Knopf um, statt seitlich zu scrollen
- Pro iPad ist eine Antwort je Durchsage möglich; Antworten gelten 30 Minuten

## 1.17.0

### Add-on-Update im Panel
- Ist eine neue Version des Add-ons verfügbar, zeigt das Panel die rote 1 an Einstellungen und Apps
- Verwaltung → Add-ons & Info: neue Karte „Update“ mit Knopf „Jetzt installieren“, Fortschritt in drei Schritten
- Während der Installation zeigen alle iPads eine schmale Meldung („Update wird installiert …“, „Wallpanel startet neu …“)
- Danach erscheint ein Fenster „Alle iPads neu laden“; der Stand übersteht den Neustart des Add-ons

## 1.16.0

### Heizung
- Neu in Verwaltung → Heizung: Regler als Halbkreis oder Schieberegler wählen (gilt für die Raumseiten)
- Einstellbare Rastpunkte (z. B. 18, 20, 22 °C): der Regler rastet in der Nähe ein, bei Halbkreis und Schieberegler; sichtbar als kleine Striche
- Aus/Heizen stehen schmal untereinander neben dem Regler statt breit
- Fehler behoben: Eine Heizung konnte bis 300 ° gestellt werden. Der Regler ist jetzt auf 5 bis 30 ° begrenzt, der Server lehnt Werte außerhalb von 4 bis 35 ° ab

## 1.15.4

- Der erste Tipp auf den Bildschirmschoner weckt nur und schaltet nichts darunter
- Auch beim Abdunkeln macht der erste Tipp nur hell

## 1.15.3

- Zufall und Wiederholen sitzen auch auf alten iPads mittig im Knopf

## 1.15.2

### Musik
- Zufall und Wiederholen (alle, ein Titel, aus) auf der Musik-Kachel, der Raumkarte und im Musik-Fenster
- Die Knöpfe erscheinen nur bei Geräten, die das können

## 1.15.1

### Meine Räume
- Vier Räume nebeneinander; je Lampe eine Kachel wie auf der Raumseite (Tippen schaltet, langer Druck öffnet den Regler)
- Heizung als Halbkreis nur zur Anzeige; verstellt wird erst nach langem Druck
- Räume ohne Geräte werden schmal
- Ab vier Räumen keine doppelten Raumknöpfe; rechte Spalte je iPad ausblendbar

### Startseite
- Neue Kachel „Hinweise“ mit der neuesten Meldung
- Kopfleiste: „Räume“ und „Apps“ bleiben bei vielen Räumen sichtbar

## 1.15.0

### Verwaltung
- Eigene Ansicht unter `/verwaltung`: Seitenmenü, jedes iPad als eigener Eintrag zum schnellen Wechseln; ungespeicherte Änderungen bleiben je iPad erhalten
- Das Gerät, mit dem verwaltet wird, zählt nicht als Wand-iPad und bekommt keine Klingel
- Einstellungen je iPad in Untermenüs: Name & Räume, Startseite, Nacht & Schoner, Ton & Anzeige
- „Identifizieren“: Das iPad zeigt groß seinen Namen und pingt einmal
- „Neu laden“ je iPad oder für alle, mit Bestätigung
- Alte, nicht mehr genutzte iPads einzeln oder gesammelt entfernen

### Startseite je iPad
- Große Fläche wählbar: Kamera, „Meine Räume“ oder Wetter; drei Kacheln oben wählbar
- Hauptraum nur noch aus den zugeordneten Räumen; bei drei Räumen steht er in doppelter Breite vorn
- Nachtmodus mit Zeiten, Helligkeit, Abendstufe und „Testen“; Klingel und dringende Durchsagen bleiben hell
- Abfallkarte zeigt alle Tonnen, neues Abfall-Fenster

### Hausübersicht
- Lampen, Heizung, Musik, offene Fenster und laufende Geräte auf einen Blick
- „Wir gehen“: Lampen aus, Musik pausieren, Heizung absenken (nie höher)

### Meldungen und Verlauf
- Optional: „Fertig“-Meldung für Hausgeräte und Wasser-Wächter, je iPad, mit Ruhezeit (standardmäßig aus)
- Klingel-Verlauf unter „Sicherheit“ mit Bild, 7 Tage; Löschen nur mit PIN

### Energie
- Verläufe für heute und gestern stundenweise, 7 Tage und Monat; Messfehler ausgegraut
- Wochenvergleich und Kosten, wenn Preise eingetragen sind

## 1.14.1

- Zählerstände in m³ (Gas, Wasser) immer mit drei Nachkommastellen

## 1.14.0

### Sicherheit
- PIN-Sperre ließ sich über abweichende Schreibweisen der Adresse (Großbuchstaben, Schrägstrich am Ende) umgehen; behoben

### Klingel und Tor
- „Hoftor öffnen“ und „Erledigt“ per Schieberegler, ebenso „AutoÖffnen“ und „Impuls“ in der Torsteuerung
- Statt einzelner Lampen: Szene „Hof Kompl.“ ein- und ausschalten
- Livestreams werden bei Abbruch neu aufgebaut, statt auf das Ereignisbild zurückzuspringen

### Szenen
- „X“ und „X ENDE“ sind ein Schalter; „Aktiv“ richtet sich nach den echten Zuständen
- Etwas höhere Szenen-Knöpfe

### Hausgeräte und Boiler
- Timer in der Kopfleiste auch ohne Restzeit („seit …“), Restzeit auch als Dauer; Logzeilen zur Fehlersuche
- Boiler „zuletzt an“: Verlauf wird vollständig gelesen, der 10-Minuten-Timer zählt mit

### Energie
- Wasserzähler (auch ohne Eintrag im Energie-Dashboard) und Durchfluss für Gas und Wasser
- Zählerstand für Gas und Wasser setzen (mit PIN, eigenes Zahlenfeld, Schieberegler)

### Durchsagen
- Ton und Sprache kommen direkt nacheinander, vorgelesen wird nur die Nachricht
- Sprachausgabe und Stimme wählbar (z. B. Google AI TTS), Hörprobe in der Verwaltung
- Vorlagen öffnen die Tastatur nicht mehr

## 1.13.3

### Klingel
- Klingel und Einfahrt stehen im Popup nebeneinander, die Buttons darunter
- Einfahrt-Kachel zeigt sofort eine Ladeanimation und wird ohne Verschieben durch das Bild ersetzt
- Die Einfahrt startet erst, wenn die Klingel ein Bild liefert (oder aufgegeben hat), da Eufy oft nur einen Stream gleichzeitig schafft

## 1.13.2

### Musik
- HomePod-Button zeigt auch Musik, die direkt über AirPlay läuft (vom iPhone oder Siri), nicht nur über Music Assistant; Pause, Weiter und Lautstärke wirken dann auf diese Wiedergabe
- „Buffering“ gilt als spielend

## 1.13.1

### Durchsagen
- Sprache wird jetzt vom Tablet abgeholt: Die Adresse der Sprachdatei war relativ und lief auf /panel/ ins Leere (nur der Gong kam an)

### Klingel
- Einfahrt erscheint klein unter dem Klingelbild im Popup
- Kommt der MJPEG-Strom nicht innerhalb von 6 s, werden Einzelbilder genutzt (vorher 15 s); neue Logzeile „Live angefragt“

## 1.13.0

### Hausgeräte steuern
- Backofen und Geschirrspüler: lang auf die Karte drücken öffnet die Steuerung – Programm stoppen (mit Rückfrage), pausieren/fortsetzen, ein- und ausschalten. Programme werden bewusst nie ferngestartet; der Server prüft jede Aktion gegen den aktuellen Zustand
- Laufende Geräte erscheinen als Timer in der Kopfleiste (wie beim Boiler), Tipp führt zur Küche

### Schneller
- Tablets bekommen Klingel und Durchsagen sofort statt erst bei der nächsten Abfrage (Long-Poll)
- Durchsagen: Die Nachricht geht sofort raus, die Sprache folgt, sobald Home Assistant sie erzeugt hat

### Durchsagen
- Schnellauswahl fügt den Text nur ins Feld ein; gesendet wird erst mit „Senden“
- Im Durchsage-Fenster führt „Vorlagen bearbeiten“ direkt zu den Einstellungen

## 1.12.5

### Kameras
- Kameras ohne Ereignisbild (noch keine Bewegung seit dem Start) bleiben sichtbar; die Vorschau kommt dann von der Kamera selbst
- Liefert go2rtc den MJPEG-Strom nicht rechtzeitig (z. B. Klingel), ruft das Wallpanel Einzelbilder ab und reicht sie selbst weiter

### Durchsagen
- Das Log zeigt jetzt, ob das Tablet die Sprachdatei abgeholt hat („Assist-Audio ausgeliefert“) oder ein Pfad abgelehnt wurde

## 1.12.4

### Livebild der Kameras
- Mit eingeschaltetem RTSP legt Home Assistant in go2rtc zusätzlich einen Stream „camera.…“ an, dessen Quelle kein Bild liefert, während der P2P-Start in den Stream mit der Seriennummer schreibt. Das Wallpanel prüft jetzt beide Streams einer Kamera und nimmt den, der ein Bild liefert
- Bei „Kein Livebild“ stehen die Diagnosezeilen für beide Streams im Log

## 1.12.3

### Neu: Backofen und Geschirrspüler
- Home-Connect-Geräte erscheinen als Karte „Geräte“ in der Raumansicht (Küche): Zustand (Aus, Bereit, Läuft, Fertig, Pausiert, Störung), laufendes Programm, Fortschrittsbalken, Restzeit mit Endzeit, Garraumtemperatur beim Backofen, Tür offen/zu und Kindersicherung
- Nur Anzeige – es wird nichts geschaltet. Die vielen Einzelschalter der Geräte (Intensivzone, Vario-Speed, Extra trocken …) stehen nicht mehr unter „Weitere Geräte“
- Hat ein Gerät in Home Assistant keinen Raum, erscheint es in der Küche

### Livebild der Kameras
- Hat go2rtc für eine Kamera schon eine echte Quelle (z. B. dauerhaftes RTSP), startet und stoppt das Wallpanel keinen Eufy-Livestream mehr. Nur selbst gestartete Streams werden auch wieder beendet; kommt trotz „echter Quelle“ kein Bild, wird einmal ein P2P-Start nachgeholt
- Bei „Kein Livebild“ steht im Log jetzt dabei, was go2rtc zum Stream weiß (unbekannt, ohne Quelle, Quelle ohne Bild)

## 1.12.2

### Durchsagen sprechen wieder
- Kann der Standard-Assistent nicht sprechen (z. B. weil seine Sprachausgabe in Home Assistant entfernt wurde), probiert das Wallpanel die übrigen Sprachausgaben in Home Assistant der Reihe nach durch. Gibt es gar keine, steht das jetzt klar im Log („keine funktionierende Sprachausgabe“) statt einer stillen Durchsage
- Voraussetzung bleibt eine vorhandene Sprachausgabe in Home Assistant (z. B. Home Assistant Cloud oder Piper)

### Livebild der Eufy-Kameras
- Liefert ein gestarteter Eufy-Livestream nach etwa 9 Sekunden nichts, wird er einmal gestoppt und neu gestartet. Das löst den Zustand „Livestream läuft schon“, bei dem Eufy sonst nie ein Bild liefert

### Räume in zwei Reihen
- Sind einem Tablet mehr als zwei Räume zugewiesen, stehen die Raum-Kacheln auf der Übersicht in zwei Reihen untereinander. Die Namen brechen nicht mehr um, und seitliches Scrollen entfällt

## 1.12.1

### Regenradar lädt wieder zuverlässig
- Das Radar nutzt jetzt wie das Apartment-Wallpanel RainViewer-Kacheln auf einer OpenStreetMap-Karte, statt Bilder vom DWD-Kartendienst zu rendern. Der DWD-Dienst lieferte bei jedem Aufruf eine fast 1 MB große Liste und lief auf dem Anschluss oft in die Zeitüberschreitung („Regenradar nicht verfügbar“)
- Das Radar antwortet jetzt in Sekundenbruchteilen; die Bilder der letzten zwei Stunden laufen mit Zeitleiste und Play/Pause. Der Standort liegt in der Mitte
- Regenbeginn und -ende (auch auf der Wetterkachel der Übersicht) und der Niederschlagsverlauf der nächsten Stunden kommen aus einer 15-Minuten-Prognose von Open-Meteo
- Fällt eine Quelle aus, bleibt der letzte gute Stand bis zu drei Stunden sichtbar; ein einzelner Ausfall lässt die Karte nicht mehr leer
- Neu: Es gibt keine Radar-Zukunftsbilder mehr (der DWD zeigte etwa 2 Stunden voraus). Die Prognose steht stattdessen als Text und Verlauf da
- Die Quellenangaben „© OpenStreetMap“ und „Radar: RainViewer“ stehen unter der Karte

## 1.12.0

### Nur noch ein Design
- Die Designs „Klassisch“ und „Apple“ sind entfernt, es gibt nur noch das neue Panel. Damit entfallen 16 Dateien mit rund 200 KB alter Oberflächen-Code (klassische Seiten für Home, Raum, Energie, Klima, Sicherheit und Wetter samt Apple-Stil)
- Alte Adressen, Lesezeichen und Homescreen-Symbole (`/`, `start.html`, `raum.html` …) leiten automatisch auf das Panel um. Die Web-App startet jetzt direkt im Panel
- Gespeicherte Tablet-Profile mit „Klassisch“ oder „Apple“ werden als Panel gelesen, auch auf Tablets, die noch die alte Oberfläche zeigen. Die Design-Auswahl in den Tablet-Einstellungen und in der Verwaltung entfällt
- Unbekannte Adressen unter `/api/` melden jetzt „404“ statt einer Webseite
- Die „Schnelllichter“ sind entfernt. Die Einstellung wurde zwar gespeichert, aber nirgends angezeigt

### Neue Verwaltung im Panel
- Die Verwaltung ist jetzt Teil des neuen Panels: unter **Einstellungen** gibt es neben „Dieses Tablet“ und „Alle Tablets“ die Reiter **Klingel & Töne**, **Automationen**, **System** und **Add-ons & Info**. Erreichbar auch über `/verwaltung`, geschützt mit der PIN
- Klingel & Töne: Klingel-Sensor, Kamera und Lichter beim Klingeln, Boiler-Schalter, Klingel- und Mitteilungston (zum Anhören), Schnell-Durchsagen, Test-Klingel sowie die Anleitung für Mitteilungen aus Home Assistant
- Automationen: alle Home-Assistant-Automationen mit letzter Ausführung, zum Ein- und Ausschalten
- System: die wichtigsten Server-Werte auf einen Blick (alle Messwerte aufklappbar), Aktivitätsprotokoll (Tor, Automationen, Alle) und die Kalibrierung des Wassertanks
- Add-ons & Info: Version mit Änderungsliste und alle installierten Add-ons mit Update-Knopf
- In den Auswahllisten (Klingel-Sensor, Kamera, Lichter) erscheinen Geräte mit „#“ am Namenanfang nicht mehr
- Die alte klassische Verwaltungsseite ist entfernt. Entfallen sind dabei die Einstellungen für die klassischen Seiten („Inhalte“) und die Benachrichtigungs-Schwellwerte, die das Panel nie ausgewertet hat

### Eine Energie-Seite mit Verläufen
- Die Kachel „Energie“ auf der Übersicht und die App „Energie“ zeigten zwei verschieden gebaute Seiten. Jetzt gibt es nur noch eine: Die Kachel öffnet die Energie-Seite
- Neu auf der Seite: Strom (Netzbezug), Solar, Akku (geladen und entladen), Gas und Wasser mit Heute, Gestern, 7 Tagen, Monat und einem Balkendiagramm der letzten 14 Tage. Die Werte kommen aus den Langzeitstatistiken von Home Assistant; Wh werden als kWh angezeigt
- Die Einspeisung ins Netz wird nicht mehr angezeigt (es wird nichts eingespeist); an ihrer Stelle zeigt die oberste Kachel den Akkustand
- Offensichtliche Messfehler (ein Tageswert über dem Vierfachen des üblichen Tageswerts, z. B. ein Zählersprung) zählen in den Summen nicht mit, bleiben im Diagramm hell markiert und werden unter den Summen mit Datum genannt
- Eingefrorene „heute“-Werte der EcoFlow-Geräte (Solar, Akku) werden als „–“ angezeigt statt als alte Zahl, die gar nicht von heute ist

### Status & Hinweise nur für Wichtiges
- Keine „nicht erreichbar“-Hinweise mehr
- Keine Akku-Hinweise von iPhone, iPad, Mac, Uhr, AirPods und Handy-App-Geräten. Akku-Hinweise für Haus-Geräte (z. B. Fenstersensoren) und Meldungen zu offenen Türen, Fenstern und Alarmen bleiben
- Alte Hinweise dieser Art verschwinden beim nächsten Durchlauf auch aus dem Posteingang

### Schneller auf den iPads
- Start: Die zwölf Skripte des Panels werden jetzt gleichzeitig geladen (vorher eines nach dem anderen) und laufen weiterhin in der richtigen Reihenfolge
- Neuladen: Dateien mit Versionskennung bleiben dauerhaft im Browser. Vorher hat jedes Tablet bei jedem Neuladen für jede Datei erneut beim Server nachgefragt. Nach einem Update kommen die neuen Dateien sofort, weil sich ihre Adresse ändert
- Dauerbetrieb: Die Geräteliste (rund 62 KB) wird nur noch übertragen und ausgewertet, wenn sie sich geändert hat; sonst antwortet der Server mit einer Zeile (18 Byte). Das spart Datenverkehr und Rechenzeit auf den alten iPads, bei jeder Abfrage alle 5 Sekunden

## 1.11.7

### Gas und Wasser auf der Energieseite
- Gas- und Wasserzähler erscheinen als eigene Abschnitte unter der Strom-Übersicht, im neuen Panel und auf der klassischen Energieseite: Heute, Gestern, Letzte 7 Tage, Dieser Monat und Zählerstand
- Unter jedem Abschnitt zeigt ein Balkendiagramm den Verbrauch pro Tag der letzten 14 Tage; der heutige Tag ist hervorgehoben (Gas orange, Wasser blau). Die Balken sind ohne Bibliothek gezeichnet und laufen auch auf alten iPads. Ein extremer Ausreißer (z. B. ein Zählersprung) wird gekappt und hell markiert, damit er die übrigen Tage nicht unleserlich macht; sein echter Wert steht über dem Balken
- Die Zähler kommen aus den Energie-Einstellungen von Home Assistant (Einstellungen → Dashboards → Energie). Dort einmal eintragen, mehr ist nicht nötig. Der Wasserzähler erscheint automatisch, sobald er dort steht
- Sind dort noch keine Gas- oder Wasserzähler eingetragen oder ist Home Assistant nicht erreichbar, bleibt der Bereich einfach weg

## 1.11.6

### Klingel und Durchsagen kommen wieder an
- Nach einem Neuladen oder Update zeigt jedes iPad „Neue Version – Bestätigen & Ton aktivieren“. Bisher warteten Klingel-Popup und Durchsagen hinter diesem Dialog, bis jemand darauf tippte – auf Wand-iPads kam so nichts an
- Klingel, Durchsage und Ton gehen jetzt sofort durch und übergehen den Dialog. Der Ton bleibt gesperrt, bis einmal auf das Lautsprecher-Symbol getippt wird; das Popup erscheint aber immer

### Live-Bild
- Liefert eine Eufy-Kamera nach dem Start kein Bild, erscheint der Hinweis „Die Kamera liefert kein Bild“ nach etwa 25 statt nach etwa 55 Sekunden, mit „Erneut versuchen“

## 1.11.5

### Lampen zusammenfassen, umbenennen, verschieben
- Durchnummerierte Lampen im selben Raum („Esstisch 4“, „Esstisch 5“) erscheinen im Panel automatisch als eine Lampe „Esstisch“. Schalten, Dimmen und Farbe wirken auf alle; Farbe nur bei den Lampen, die sie können
- Im Lampen-Dialog (lange drücken) gibt es unten rechts ein Zahnrad. Dahinter, nach PIN-Freigabe:
  - Lampe umbenennen und in einen anderen Raum verschieben – direkt in Home Assistant, gilt also auch in der HA-App
  - Lampen gruppieren, Gruppen ändern oder auflösen – nur im Wallpanel, Home Assistant bleibt unverändert
- Lampen ohne eindeutige ID in Home Assistant lassen sich nur dort umbenennen; das Panel weist darauf hin
- Gruppen gelten im neuen Panel; die klassische Ansicht zeigt weiterhin die einzelnen Lampen
- Ein „#“ vor dem Namen einer Lampe oder eines Geräts in Home Assistant blendet es im Wallpanel aus – wie bisher schon bei Räumen

## 1.11.4

### Boiler einschalten wie eine Szene
- Der Knopf in der Küche schaltet jetzt den Boiler selbst ein und startet dann den 10-Minuten-Timer. Vorher wurde nur der Timer gestartet
- Die Boiler-Entität wird automatisch erkannt (Szene/Skript bevorzugt, sonst Schalter oder Helfer mit „Boiler“/„Warmwasser“ im Namen) und lässt sich in den Optionen unter Tablets → Boiler festlegen
- Die Boiler-Karte in der Küche ist immer sichtbar und zeigt „Aus · zuletzt an: heute 06:40 Uhr“ bzw. den Countdown. Die Pille oben in der Leiste erscheint weiterhin nur, solange der Timer läuft
- Beim Ablauf des Timers klingelt nichts

### Heizung
- Die +/−-Knöpfe am Thermostat sind entfallen; die Solltemperatur wird über den Halbkreis eingestellt
- „Aus“ und „Heizen“ stehen untereinander

### Update-Hinweis in Apps
- Die rote „1“ an Apps bedeutet: Es gibt eine neue Version des Wallpanels. In Apps steht jetzt oben „Neue Version verfügbar“ mit einem Knopf „Jetzt neu laden“, ohne PIN

## 1.11.3

### Boiler-Timer in der Kopfleiste
- Solange der Timer der Boiler-Automation zählt, steht oben in der Leiste eine Pille „Boiler · m:ss“ – auf jeder Seite, in der klassischen Oberfläche und im neuen Panel (wie der Lüften-Timer im Apartment-Wallpanel)
- Antippen öffnet die Küche mit „Neu starten (10 Min.)“; läuft der Timer ab, verschwindet die Pille von selbst
- Der Countdown gleicht eine falsch gehende iPad-Uhr über die Serverzeit aus

### Fix: Abfall zeigte immer die Papiertonne
- Die große Abfall-Ansicht zeigt jetzt die Tonne, die als nächste geleert wird. Vorher wurde bei Angaben wie „in 2 Tagen“ nicht richtig sortiert und im neuen Panel immer die Papiertonne gezeigt
- Der Server berechnet die Tage bis zur Leerung aus „heute“, „morgen“, „in N Tagen“, „N Wochen“, Datumsangaben oder Sensor-Attributen

## 1.11.2

### Boiler-Timer in der Küche
- Die Boiler-Karte erscheint nur noch, solange der Timer der Boiler-Automation zählt, und verschwindet von selbst, wenn er abgelaufen ist
- Beim Ablaufen spielt das Wallpanel keinen Ton ab

## 1.11.1

### Boiler-Timer in der Küche
- Der Boiler-Timer erscheint jetzt auch in der Küche – auf der klassischen Raumseite und im neuen Panel: Zustand („Läuft · noch mm:ss“ bzw. „Aus“) und Button „10 Minuten starten“ bzw. „Neu starten (10 Min.)“
- Die Küche wird automatisch erkannt: über den Raum, dem der Timer in Home Assistant zugeordnet ist, sonst über den Raum „Küche“

### Wandtablets entfernen
- Im neuen Panel lassen sich alte Tablets jetzt unter Einstellungen → Tablet bearbeiten → „Tablet entfernen“ löschen (vorher nur in den klassischen Optionen möglich)
- Ist das Tablet noch eingeschaltet, meldet es sich gleich wieder an – darauf wird nach dem Entfernen hingewiesen

### Klingel
- Das Klingel-Popup zeigt sofort das letzte Klingel-Bild; der Livestream legt sich darüber, sobald er läuft (vorher blieb es bis dahin leer bzw. ganz ohne Bild, wenn Live nicht kam)
- Der Livestream der Klingelkamera wird beim Klingeln sofort auf dem Server angestoßen, statt erst beim Öffnen des Popups – wichtig für Akku-Klingeln, die einige Sekunden zum Start brauchen
- Ist Home Assistant kurz nicht erreichbar, liefert die Klingel-Abfrage eine saubere Fehlermeldung statt einer Fehlerseite

## 1.11.0

### Neue Wallpanel-Oberfläche
- Drei Hauptdesigns pro Tablet auswählbar: Klassisch, Apple (bisher „Home“) und Neues Wallpanel. Apartment wird nicht mehr angeboten; frühere Apartment-Auswahlen werden als Apple gelesen.
- Kompakte Raumansicht mit Szenen, HomePod-/Music-Assistant-Steuerung, Lampendimmern und Farbwahl sowie Heizungs-Halbkreis und einmaliger Raumsynchronisierung.
- Apps für Sicherheit und Energie; gemeinsamer Posteingang, Raumklimawerte und gebündelte Gerätehinweise.
- Zentrale Tablet-Einstellungen und Wartung mit Update-/Tonstatus sowie dauerhaft vorgemerktem Einzel- und Sammel-Reload.
- Klingel- und Durchsage-Popups an die bisherigen Funktionen angeglichen, inklusive Lichtsteuerung, Auto-Toröffnung, Ablauf und Tonfolge.

### Sicherheit
- Kamera-, Bild- und Schaltrouten akzeptieren nur noch gültige Entitätskennungen. Zuvor ließ sich über manipulierte Kennungen (`..%2F`) jede lesende HA-Schnittstelle mit dem Add-on-Token abfragen.
- Schutz vor DNS-Rebinding: Anfragen unter fremden Domains werden abgewiesen. IP-Adressen, `.local`-/Heimnetznamen und Ingress bleiben erreichbar; eigene Domains über die neue Option `allowed_hosts`.

### Bedienung und Korrekturen
- Tasten reagieren auf alten iPads sofort beim Loslassen statt auf den verzögerten Safari-Klick; besonders spürbar bei der PIN-Eingabe.
- Sparsame Darstellung ohne Unschärfeeffekte jetzt auch für iPads mit iOS 11 und 12.
- Kein automatischer Rücksprung zur Startseite nach einer Minute mehr.
- Neuladen behält Seite und ausgewählten Raum bei; das PIN-Fenster wird nicht automatisch wieder geöffnet. Eine gültige Verwaltungssitzung öffnet Einstellungen ohne erneute PIN-Eingabe.
- Größere runde PIN-Tasten; direkt unter dem Zahlenfeld stehen eigener Cache-Reload und PIN-geschützter Sammel-Reload bereit.
- Hintergrundscrollen bei Popups, Raumzuordnung, Iconausrichtung und enge Tablet-Layouts überarbeitet.
- Nur ausdrückliches Schließen eines Klingel-Popups meldet die Erledigung an die anderen Tablets.

### Leistung
- Weniger DOM-Neuaufbau und HA-Registry-Abfragen; Hintergrundpausen und begrenzte Kamerastreams.
- Titelbildcache auf 32 MiB begrenzt; Farbkreis-Pixeldaten werden wiederverwendet.

## 1.10.2

### Fix
- Regenradar: Uhrzeiten erschienen im Add-on als „9:50 AM“ – jetzt immer im 24-Stunden-Format („09:50“), mit korrekter deutscher Sommer-/Winterzeit

## 1.10.1

### Wetterkachel auf der Startseite
- Zeigt jetzt den minutengenauen Satz aus dem Regenradar: „Regen hört gegen 09:50 auf“, „Regen ab etwa 14:20“, „Regen hält noch an“ oder „Kein Regen in Sicht“
- Die Startseite wartet dafür nie auf den DWD (zwischengespeicherte Werte); ohne Radardaten bleibt die bisherige Angabe aus der Tagesvorhersage

## 1.10.0

### Neu: Bewegtes Regenradar mit Zeitleiste
- Regenradar des Deutschen Wetterdienstes auf der Wetterseite: letzte Stunde und Vorhersage für knapp 2 Stunden in 10-Minuten-Schritten
- Play/Pause und Zeitregler, Uhrzeit mit „vor/in … Min.“ und Kennzeichnung der Vorhersage; Standort als Punkt (aus der HA-Konfiguration)
- Aussage am Standort, z. B. „Aktuell leichter Regen – hört gegen 09:50 auf“ oder „Leichter Regen ab etwa 14:20“
- Ruhige Farbskala (hellblau → blau → gelb → orange → rot), schwache Echos ausgeblendet, damit Orte und Flüsse sichtbar bleiben
- Effizient: Das Add-on holt und färbt die Bilder einmal, speichert sie zwischen und lädt sie vor; Tablets laden nacheinander und pausieren die Animation im Hintergrund und im Bildschirmschoner
- Fällt der DWD aus, bleibt das bisherige Radarbild aus Home Assistant

### Fix
- Design „Home“: Event/Live-Umschalter der Kamera war noch blau hinterlegt

## 1.9.2

### Fix
- PIN-Zahlenfeld zeigte auf alten iPads (iOS 9) nur zwei Tasten pro Reihe – die Tasten stehen jetzt in festen Dreierreihen, unabhängig davon, wie breit iOS die Tasten berechnet

## 1.9.1

### Design „Home“: Optionen und PIN-Seite
- PIN-Seite im Stil des iPhone-Sperrbildschirms: runde Zifferntasten, weiße Punkte
- Optionen im Stil der iOS-Einstellungen: gruppierte graue Karten, Tabs als Segment-Schalter, höhere Auswahlfelder
- Tablets-Verwaltung, Häkchen-Zeilen, Listen (Automationen, Log, Add-ons) und Server-Werte angepasst
- Zahnrad-Symbol in der Kopfleiste ohne türkisen Kasten

## 1.9.0

### Neu: Test-Design „Home“ (Apple-Home-Stil)
- Ruhige graue Flächen, große Kacheln, Systemschrift (San Francisco)
- Eingeschaltete Lichter, Geräte und aktive Heizungen werden hell mit gelbem Symbol – wie in Apple Home
- Navigation als Segment-Schalter, Orange als Akzentfarbe, Zustände in Grün/Orange/Rot
- Pro Tablet umschaltbar (Optionen → Dieses Tablet → Design) oder aus der Ferne (Optionen → Tablets); das klassische Design bleibt unverändert
- Sparsam für alte iPads: eine kleine, zwischengespeicherte CSS-Datei (~3 KB komprimiert), keine Weichzeichner oder Animationen
- Vorschau ohne Umstellen: `?theme=home` an die Adresse hängen

### Fixes
- Kamera-Vorschaubilder sind ausgeblendet, wurden aber trotzdem geladen – jetzt nicht mehr (spart fünf große Bild-Downloads pro Event)
- Energie- und Wetter-Kacheln wurden in neueren Browsern zu schmalen Streifen gestaucht
- Live-Kamera fällt sauber auf das Event-Bild zurück, wenn go2rtc nicht erreichbar ist (vorher Fehler)
- Klingel-Popup: Überschrift sauber angeordnet; Mitteilungen erscheinen ohne Einblend-Animation (bleiben so nie unsichtbar)

## 1.8.0

### Neu: Durchsagen von jedem Tablet
- Megafon-Button in der Kopfleiste: an alle Tablets oder an ein bestimmtes Tablet „anbimmeln“
- Schnell-Durchsagen als große Buttons (ein Tipp sendet sofort), eigene Texte möglich
- Das sendende Tablet bekommt die eigene Durchsage nicht; Titel zeigt, aus welchem Raum sie kommt
- Schnell-Durchsagen unter Optionen → Tablets frei festlegbar

### Neu: Mitteilungen vorlesen
- Optional wird eine Mitteilung nach dem Ton vorgelesen – mit der Stimme der HA-Assist-Pipeline
- Für Durchsagen (Häkchen „Vorlesen“), die Verwaltung am Mac und HA-Automationen (`speak: true`)
- Die Sprachausgabe wird einmal erzeugt und von allen Tablets abgespielt; Tablets mit ausgeschalteten Tönen bleiben stumm

## 1.7.2

### Schönere Mitteilungen
- Neues Design: Glocken-Symbol, Uhrzeit, linksbündiger Text, großer OK-Button und ein ablaufender Balken bis zum Ausblenden
- Farbe nach Dringlichkeit: Alarm-Ton = rot („Dringend“), Hinweis/Glocke = gelb, sonst türkis – auch auf stummgeschalteten Tablets
- Ohne Titel wird der Text selbst zur Überschrift
- Verwaltung: Statt einer einfachen Eingabebox gibt es ein Formular mit Titel, Text, Ton und Anzeigedauer – pro Tablet und „An alle Tablets“

## 1.7.1

### Klingel
- Wird das Klingel-Popup auf einem Tablet geschlossen, schließt es sich auf allen Tablets (das automatische Schließen nach 3 Minuten bleibt pro Tablet)

## 1.7.0

### Neu: Töne
- Fünf Töne: Gong (Ding-Dong), Glocke, Ping, Hinweis, Alarm
- Klingel-Ton und Mitteilungston unter Optionen → Tablets → Töne wählbar und direkt anhörbar
- Pro Tablet „Töne abspielen“ an/aus und „Ton testen“
- HA-Event `wallpanel_notify` unterstützt `sound` (auch nur Ton ohne Mitteilung)
- Neue Rahmenseite `start.html`: bleibt dauerhaft geladen, damit Töne auch nach Seitenwechseln und im Bildschirmschoner funktionieren (iOS erlaubt Ton sonst nur nach einer Berührung auf der aktuellen Seite)

## 1.6.0

### Neu: Tablets zentral verwalten
- Jedes Wandtablet meldet sich mit eigener Kennung an und erscheint unter Optionen → Tablets – mit Online-Status, Gerät und aktueller Seite
- Name, Raum, Panel, Bildschirmschoner, Nachtmodus und Klingel-Popup pro Tablet aus der Ferne einstellbar (z. B. vom Mac)
- „Identifizieren“, „Mitteilung senden“, „Neu laden“ und „Entfernen“ pro Tablet
- Name des Tablets auch direkt am Tablet unter „Dieses Tablet“ einstellbar; Änderungen am Tablet werden zentral übernommen

### Neu: Klingel-Popup
- Klingelt es, zeigen die Tablets ein großes Popup mit Live-Bild der Klingelkamera – auch aus dem Bildschirmschoner heraus
- Buttons für „Hoftor auto öffnen“ und Licht (Hof, Garage, Terrasse – automatisch erkannt, anpassbar)
- Schließt sich nach 3 Minuten ohne Bedienung und beendet dabei den Live-Stream
- Klingel-Signal, Kamera und Lichter unter Optionen → Tablets → Klingel; dort auch „Klingel testen“

### Neu: Mitteilungen auf bestimmten Tablets
- HA-Automationen können per Event `wallpanel_notify` Mitteilungen an ein Tablet (nach Name) oder alle senden

### Neu: Automatisch neu laden nach Updates
- Tablets erkennen ein Add-on-Update und laden sich neu, sobald sie kurz nicht bedient werden

## 1.5.2

### Neu
- Warteanimation „Live wird gestartet …“ beim Umschalten auf Live, bis das erste Live-Bild da ist

### Bedienung auf alten iPads
- PIN-Eingabe der Optionen reagiert sofort; schnelle Tipps hintereinander gehen nicht mehr als Doppeltipp-Zoom verloren
- Optionen laden ihre Daten erst nach der PIN-Freigabe – vorher blockierte das Laden die Eingabe
- Zoomen per Doppeltipp/Pinch ist auf dem Wandtablet abgeschaltet
- Bildschirmschoner reagiert gedrosselt auf Scrollen (vorher wurde bei jedem Scroll-Ereignis neu geplant) – Scrollen und Dropdowns laufen flüssiger

## 1.5.1

### Fixes
- Assist-Button überlappte den letzten Navigationspunkt (z. B. „Sicherheit“) – die Navigation lässt jetzt Platz für beide Icons
- Uhr im Bildschirmschoner steht jetzt fest in der Bildschirmmitte
- Kamera-Live für Eufy: go2rtc wandelt H.264 nicht selbst in MJPEG um, daher blieb das Bild leer. Das Add-on legt jetzt in go2rtc einen abgeleiteten ffmpeg-Stream (`wallpanel_<Seriennummer>`, 960 px breit) an und drosselt auf ca. 4 Bilder/s – passend für alte iPads
- Ausführlichere Log-Meldungen beim Kamera-Live (welcher go2rtc-Stream, ob der Eufy-Livestream angefordert wurde), um Startprobleme leichter einzugrenzen

## 1.5.0

### Neu: Bildschirmschoner
- Pro Tablet in den Optionen einstellbar: an/aus und nach 1, 2, 5 oder 10 Minuten ohne Bedienung
- Schwarzer Bildschirm mit gedimmter Uhr und Datum (wandert jede Minute leicht)
- Ein Tipp weckt das Tablet, ohne dass der Tipp einen Button darunter auslöst
- Solange er läuft, pausiert die Datenabfrage der Startseite; offene Fenster (z. B. Kamera-Live) werden geschlossen
- Der Nachtmodus dimmt auch den Bildschirmschoner

### Fix: Kamera-Live mit Eufy und go2rtc
- Eufy-Kameras haben in go2rtc nur einen Platzhalter als Quelle (`tcp://127.0.0.1:65535 … connection refused`), bis ein P2P-Livestream gestartet wird
- Das Add-on startet den Eufy-P2P-Livestream jetzt selbst, wartet auf das erste Bild und stoppt ihn wieder, wenn niemand mehr zuschaut
- go2rtc-Streams werden automatisch zugeordnet – auch über die Eufy-Seriennummer
- Live läuft über das Add-on als MJPEG, damit auch alte iPads (iOS 9) das Bild anzeigen
- go2rtc-Adresse wird im Add-on automatisch aus der Host-IP ermittelt, wenn `go2rtc_public_url` leer ist

### Neu: Assist-Button
- Mikrofon-Button in der Kopfleiste öffnet ein Assist-Fenster
- Befehle und Fragen gehen an die bevorzugte Assist-Pipeline von Home Assistant (Sprache, Agent und Stimme wie in HA eingestellt)
- Die Antwort erscheint als Text und wird über den Lautsprecher des Tablets vorgelesen (sofern in der Pipeline eine Sprachausgabe eingerichtet ist)
- Folgefragen laufen im selben Gespräch, solange das Fenster offen bleibt
- Alte iPads (iOS 9) erlauben Webseiten keinen Mikrofonzugriff: Gesprochen wird über die Diktierfunktion der iPad-Tastatur (🎤-Taste)

## 1.4.0

### Performance für alte iPads
- Kamerabilder werden nur noch neu geladen, wenn es wirklich ein neues Event gibt – vorher wurden Hauptbild, Modal-Bild und alle Vorschaubilder alle 3 Sekunden komplett neu heruntergeladen
- Die Kamera-Vorschauleiste wird nicht mehr bei jeder Aktualisierung neu aufgebaut, sondern nur noch angepasst
- Das Kamera-Modal lädt sein Bild bzw. seinen Live-Stream nur, solange es geöffnet ist
- Die Startseite rendert nur noch neu, wenn sich die Daten tatsächlich geändert haben, und pausiert im Hintergrund
- Nachtmodus nutzt ein dunkles Overlay statt eines Helligkeitsfilters auf der ganzen Seite (deutlich weniger Rechenlast)
- CSS/JS werden gzip-komprimiert und vom Browser zwischengespeichert (Seitenwechsel schneller)
- Doppelt laufende Uhr auf der Startseite entfernt

### Fix: Offene Kamera-Streams
- Wird die Live-Ansicht geschlossen, beendet der Server jetzt auch die Stream-Verbindung zu Home Assistant – vorher blieb pro Live-Ansicht eine Verbindung offen

## 1.3.9

### Vollbild-Modus vom iPad-Homescreen
- Wird das Wallpanel über „Zum Home-Bildschirm" hinzugefügt, startet es jetzt ohne Safari-Leisten im Vollbild – auch auf alten iPads (`apple-mobile-web-app-capable`) und auf neuen Geräten per Web-App-Manifest (`display: standalone`)
- Eigenes Homescreen-Icon (`apple-touch-icon.png`, 192/512-px-Icons)
- Interne Links (Navigation, Räume, Optionen) bleiben im Homescreen-Modus in der App, statt auf älteren iOS-Versionen Safari zu öffnen
- Hinweis: Bereits vorhandene Homescreen-Verknüpfung entfernen und neu hinzufügen; dafür die direkte Adresse (`http://<HA-IP>:<Port>/`) nutzen, nicht den Ingress-Link

## 1.3.8

### Fix: Home-Sicherheitskachel ignorierte ausgeblendete Entitäten
- Die Sicherheits-Übersicht auf der Home-Seite („Sicher" / „Nicht sicher" / „Offline") zählte bisher alle passenden Entitäten direkt aus HA, unabhängig davon, was auf der Sicherheits-Seite über Optionen ausgeblendet wurde
- Dadurch tauchten z. B. verwaiste Sensoren (nach Rückbau der Wohnzimmer-Thermostate wegen Fußbodenheizung) weiterhin als „Offline" auf der Home-Kachel auf, obwohl sie auf der Sicherheits-Seite bereits ausgeblendet waren
- Home-Kachel respektiert jetzt dieselben `hiddenEntities` wie die Sicherheits-Seite

## 1.3.7

### Fixes für die Wetterseite
- Wetterseite war nicht scrollbar — behoben, ließ sich bei vielen Sektionen nicht mehr vollständig anzeigen
- Messwerte (Fassfüllstand, Wetterstation- und Energie-Metriken) zeigten teils viele Nachkommastellen (z. B. „95.8528747558594 %") — werden jetzt serverseitig auf eine Nachkommastelle gerundet

## 1.3.6

### Neue Wetterseite mit eigener Wetterstation + Wassertank

#### Wetterseite
- Neue Seite „Wetter" (eigener Menüpunkt) mit Live-Daten der Ecowitt-Wetterstation (GW3000A)
- Außentemperatur & -feuchte, Niederschlag (heute/Rate/Monat/Jahr), Luftdruck inkl. 3h-Trend und Barometer-Wetterlage
- Wind (Geschwindigkeit/Richtung) und UV-Index als Ring-Gauge
- DWD-Regenradar als Live-Bild, DWD-Tagesvorhersage
- Alle Kacheln einzeln ausblendbar über Optionen → Inhalte → Wetter

#### Wassertank
- Wassertank-Übersicht direkt in die Wetterseite integriert: Füllstand als Ring-Gauge, Inhalt (Liter), Wasserhöhe
- LED-Matrix-Anzeigepanel: Ein/Aus + Helligkeitsregler direkt auf der Seite
- Kalibrierung (max. Tankvolumen, Abstand bei Voll/Leer) neu unter Optionen → System, PIN-geschützt

#### Home-Seite
- Wetter-Kachel führt jetzt per Klick direkt zur Wetterseite (statt Popup)
- Kachel zeigt zusätzlich kompakt den Fassfüllstand und eine Niederschlags-Kurzprognose („Regen jetzt" / „Regen in X Std." / „Kein Niederschlag in Sicht")

## 1.3.5

### Aktivitätslog — Vollständiges Tor-Tracking + Redesign

#### Neue Entitäten werden jetzt getrackt
- **Automatik-Öffnen** (`button.esp_tor_automatik_offnen`) — zeigt wer ausgelöst hat: Nutzer, Automatisierung oder API
- **Endschalter Auf / Zu** (`binary_sensor.esp_tor_endschalter_tor_auf/zu`) — ausgelöst & freigegeben
- **Lichtschranke** (`binary_sensor.esp_tor_lichtschranke_tor`) — unterbrochen & frei
- **Schließzeit** (`sensor.esp_tor_countdown_bis_schliessung`) — nur bei Sprüngen ≥ 10 s (nicht jede Sekunde)
- **Fahrzeit** (`sensor.esp_tor_fahrzeit_tor`) — ebenso nur bei Sprüngen ≥ 10

#### Redesign des Aktivitätslogs
- **Icons** vor jedem Eintrag: 🚪 ⬆ ⬇ ⚡ ⏱ 📐 ⚙ 🔁 🔒 …
- **Datums-Trenner**: „Heute" / „Gestern" / Datum trennt die Tage
- **Farbige Akzentlinie** links: Blau = Statusänderung, Teal = manuelle Aktion, Orange = Sensor
- **Badge** zeigt jetzt `Status` / `Aktion` / `Sensor` / `Fehler` statt generischem `OK`
- **Trigger-Tag**: kleines Label `Nutzer` / `Automatisierung` bei button-Einträgen
- **Vorheriger Zustand** als Sub-Zeile bei Statusänderungen (z. B. „vorher: geschlossen")
- Uhrzeit kompakt (nur HH:MM)

#### Technisch
- HA-WebSocket-Subscription gibt jetzt `user_id` und `origin` weiter
- `ActivityEntry` um `kind` (action/state/sensor) und `trigger` erweitert

## 1.3.4
### Personenerkennung in Kameraansicht
- Neues Badge unter dem Kameranamen: zeigt die erkannte Person (z. B. „👤 Lucas")
- Sensor `sensor.hof_person_name` wird für die Hof-Kamera ausgewertet
- Klingel-Kamera bekommt **keine** Personeninfo (Datenschutz)
- „No Person" / „unavailable" / „unknown" → Badge wird ausgeblendet
- „Unknown Person" → wird angezeigt (jemand erkannt, aber nicht bekannt)
- Anzeige sowohl im Haupt-Kamerabild als auch in den Strip-Thumbnails

### Aktivitätslog — HA-Logbuch jetzt wirklich geladen
- Falscher Query-Parameter `entity` → korrigiert zu `entity_id` beim Logbuch-API-Aufruf
- Ohne diese Korrektur lieferte HA entweder alle Einträge oder einen Fehler zurück
- Fehlermeldungen im Logbuch-Abruf werden jetzt im Server-Log sichtbar gemacht

### Kamera-Bildabruf — Log-Spam unterdrückt
- Bildfehler (z. B. HTTP 500 für `image.werkstatt_richtung_garten_event_image`) werden max. 1× alle 5 Minuten geloggt
- Nach erfolgreichem Abruf wird der Throttle zurückgesetzt

### Startmeldung erweitert
- Zeigt jetzt HA-URL, Token-Status, Supervisor-Token-Status und Tor-Sensor-ID

## 1.3.3

### Add-on-Seite — HTTP 403 behoben
- `hassio_role: manager` in `config.yaml` ergänzt
- Ohne diese Role liefert der Supervisor `GET /addons` einen 403-Fehler, auch wenn der Token korrekt ist

## 1.3.2

- Boiler-Timer: `[boiler-timer] state changed` wird nicht mehr ins Server-Protokoll geschrieben

## 1.3.1

### Add-on-Seite — 401-Fehler behoben
- `SUPERVISOR_TOKEN` wird jetzt separat vom `HA_TOKEN` gelesen
- Supervisor-API-Aufrufe (`http://supervisor/addons`) nutzen nun immer den korrekten Add-on-Token, nicht den ggf. konfigurierten Nutzer-Token
- Behebt HTTP 401 beim Laden der Add-on-Liste, wenn ein eigener `ha_token` konfiguriert ist

### Raumseite — Nicht verfügbare Kacheln ausblenden
- Entitäten mit Status `unknown` oder `unavailable` werden auf der Raumseite nicht mehr als Kacheln angezeigt
- Reduziert Rauschen bei Geräten, die offline oder temporär nicht verfügbar sind

## 1.3.0

### Adminseite — Tab-Navigation
- Einstellungsseite in vier Tabs unterteilt: **Dieses Tablet**, **Inhalte**, **Automationen**, **System**
- Nachtmodus aus dem bisherigen Hauptbereich in den Tablet-Tab verschoben
- Speichern-Button nur noch im Inhalte-Tab sichtbar (server-seitige Einstellungen)

### Nachtmodus
- Konfigurierbarer Nachtmodus: Startzeit, Endzeit und Helligkeit einstellbar
- Einstellung wird lokal auf dem Tablet gespeichert (localStorage)
- Nachtmodus wird jede Minute automatisch geprüft und angewendet

### HA-Automationen im Adminbereich
- Neuer Tab "Automationen": alle HA-Automationen mit Name und letztem Ausführungszeitpunkt
- Automationen direkt per Knopfdruck aktivieren und deaktivieren
- Aktualisieren-Button zum manuellen Neuladen der Liste

### Aktivitäts-Log (System-Tab)
- Serverseitiger Ringpuffer: alle Tor-Befehle werden mit Zeitstempel, Torstatus und Ergebnis protokolliert
- Log bleibt auch ohne offenes Tablet erhalten (bis zum nächsten Add-on-Neustart, max. 500 Einträge)
- Filter-Ansichten: Tor | Automationen (live aus HA-Logbuch) | Alle
- Fehlgeschlagene Befehle werden rot hervorgehoben

### Mitteilungs-Schwellwerte (System-Tab)
- Batterie-Warnschwelle konfigurierbar (Standard: unter 20 %)
- Abfall-Ankündigungszeitraum konfigurierbar (Standard: 1 Tag vorher)
- Abfall-Mitteilung zeigt jetzt auch "Leerung in X Tagen" bei mehrtägigem Vorlauf

### HA-Offlinebanner
- Fixierter roter Banner auf allen Seiten wenn Home Assistant nicht erreichbar ist
- Zeigt an wie lange HA bereits offline ist ("nicht erreichbar seit X Minuten")

### Schnellere Reaktionszeit
- Optimistisches UI: Kacheln wechseln den Zustand sofort beim Antippen
- Ladeanimation (Pulsieren) blockiert Doppeltippen während der Server antwortet
- Echter Zustand wird nach 1 Sekunde von HA abgerufen (Zeit für HA-Verarbeitung)

### Sicherheitskachel — Zuverlässige Aktualisierung
- Struktur/Sensordaten werden auf der Homeseite jetzt alle 10 Sekunden neu geladen (vorher nur einmal beim Start)
- Sicherheitskachel zeigt nun denselben Stand wie der Sicherheitsreiter

### Boiler-Timer-Mitteilung
- `api.js` fehlte in `index.html` — Boiler-Timer-Mitteilung wurde daher nie angezeigt (behoben)
- Timer-Countdown läuft clientseitig sekündlich weiter ohne Server-Polling

### Sicherheit
- Kameraname wird jetzt korrekt mit `escapeHtml()` escaped (XSS-Fix)

## 1.2.1

- Klimaübersicht: Layout auf iOS 9 (iPad 2) repariert — CSS Grid wird dort nicht unterstützt, alle Layouts auf flexbox umgestellt
- Klimaübersicht: `gap`-Eigenschaft durch Margins ersetzt (gap in flexbox erst ab Safari 14.1)
- Alle flex-Container mit `-webkit-`-Prefixen versehen für ältere Safari-Versionen

## 1.2.0

- Wettervorhersage (5 Tage) im Dashboard und Wetter-Modal
- Sicherheitsseite mit Offline-Warnung bei fehlender HA-Verbindung

## 1.1.0

- Media Player Integration
- Energieseite: Delta2 und Powerstream Detailansicht

## 1.0.0

- Erstes Release
