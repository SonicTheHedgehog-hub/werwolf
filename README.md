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
| `bilder.js` | Eigene Dorfbilder für Tag und Nacht eintragen |
| `bots.js` | Computerspieler (COM) |
| `sim.js` | Computerpartien für die Balance-Ampel |
| `config.js` | Adresse des Supabase-Projekts |
| `supabase/` | Serverfunktion und Datenbank |

**Wichtig:** `engine.js`, `texte.js`, `fragen.js` und `bots.js` laufen auch auf dem Server. Nach einer Änderung müssen sie nach `supabase/functions/spiel/` kopiert und die Serverfunktion `spiel` neu veröffentlicht werden. Online liegt sie zu einer Datei zusammengefasst: `npx esbuild supabase/functions/spiel/index.ts --bundle --format=esm --minify --charset=utf8 '--external:npm:*' --outfile=index.ts`.

## Datenschutz

Rollen verlassen den Server nur für das Gerät, das sie sehen darf. Fotos und Spielstände werden gelöscht, wenn der Erzähler das Spiel beendet, sonst automatisch nach sechs bis sieben Stunden ohne Aktivität.
