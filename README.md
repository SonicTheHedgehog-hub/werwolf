# Werwolf in Düsterwald

Partyspiel für 5 bis 20 Personen im selben Raum: Jeder spielt am eigenen Handy, ein iPad zeigt das Dorf, einer erzählt.

## So startet ihr

1. Der Erzähler öffnet die Seite am Handy und tippt auf „Ich bin der Erzähler“.
2. Auf dem iPad die Seite öffnen, den Code eingeben, „Als Dorf-iPad anzeigen“.
3. Alle anderen scannen den QR-Code.

## Aufbau

| Datei | Zweck |
| --- | --- |
| `engine.js` | Alle Spielregeln |
| `texte.js` | Erzähltexte, Sprüche und Aufträge. Hier könnt ihr eigene ergänzen |
| `fragen.js` | Fragen zum Aussehen, aus denen die Spuren entstehen |
| `rollen.js` | Kartenbilder und Erklärungen |
| `app.js`, `style.css` | Die drei Ansichten |
| `ton.js` | Geräusche und Musik |
| `bilder.js` | Eigene Hintergründe eintragen (Nacht, Tag, Erzähler, Theater) |
| `bots.js` | Computerspieler (COM) |
| `sim.js` | Computerpartien für die Balance-Ampel |
| `config.js` | Adresse des Supabase-Projekts |
| `supabase/` | Serverfunktion und Datenbank |

**Wichtig:** `engine.js`, `texte.js`, `fragen.js` und `bots.js` laufen auch auf dem Server. Nach einer Änderung müssen sie nach `supabase/functions/spiel/` kopiert und die Serverfunktion `spiel` neu veröffentlicht werden. Online liegen `engine.js` und `bots.js` verkleinert (`npx esbuild DATEI --format=esm --minify --charset=utf8`), der Inhalt ist derselbe.

## Datenschutz

Rollen verlassen den Server nur für das Gerät, das sie sehen darf. Fotos und Spielstände werden gelöscht, wenn der Erzähler das Spiel beendet, sonst automatisch nach sechs bis sieben Stunden ohne Aktivität.

## Server einspielen

Die Edge Function `spiel` lädt `engine.js` und `bots.js` beim Einspielen aus einem festen Commit dieses Repos (`raw.githubusercontent.com/…/<commit>/…`). Nach Änderungen an den Regeln: erst pushen, dann die Function mit dem neuen Commit neu einspielen.
