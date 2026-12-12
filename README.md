# limit-bar

Mod für Claude Code: ein Band über dem Eingabefeld, das die eigenen Limits zeigt.

| Zeile | Inhalt | Farben |
|---|---|---|
| `5 Std.` | 5-Stunden-Limit mit Balken, Prozent und Reset-Zeit | grün unter 70 %, gelb ab 70 %, rot ab 90 % |
| `Woche` | Wochenlimit mit Tagesbudget (ein Siebtel pro Tag), z. B. `Tag 3/7 · Budget 43 % · 8 % übrig`, dazu eine Prognose bis zum Reset | grün im Budget, gelb kurz davor, rot darüber |
| `Kontext` | Füllstand des Kontextfensters | grün unter 70 %, gelb ab 70 %, rot ab 90 % |

Die Werte erscheinen nach der ersten Antwort einer Sitzung. In der Desktop-App sind die Balken gezeichnet, im Terminal bestehen sie aus Textzeichen.

## Installation

Am Prompt einer Terminal-Sitzung von Claude Code:

```
/plugin install limit-bar --marketplace formelio-dev/limit-bar
```

Danach mit `y` den Marketplace hinzufügen und den Geltungsbereich wählen.

Aus einer Shell:

```
claude plugin install limit-bar --marketplace formelio-dev/limit-bar
```

In der Desktop-App, wo `/plugin` nicht läuft: auf + neben dem Eingabefeld klicken, dann Plugins, Add marketplace mit `formelio-dev/limit-bar`, dann Add plugin.

## Anpassen

Die Schwellen und Maße stehen oben in `hooks/register.tsx`: `WARN_MARGIN` (Gelb-Schwelle des Wochenbalkens in Prozentpunkten), `SVG_WIDTH` und `SVG_HEIGHT` (Balkengröße in der Desktop-App), `TEXT_WIDTH` (Balkenbreite im Terminal).

## Tests

```
claude plugin test <Ordner des Mods>
```
