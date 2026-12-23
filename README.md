# Weihnachts-Duell

Mathe-Wettkampf für zwei Teams am interaktiven Whiteboard. Jede Runde endet, sobald ein Team 20 Punkte
hat (einstellbar); das andere Team behält seine erreichten Punkte. Am Ende zählt die Gesamtsumme.

1. **Koordinaten tippen** – gesuchten Punkt im Koordinatensystem antippen
2. **Zahlengerade** – ganze Zahlen antippen, von 1er-Schritten (−5 bis 5) bis zu 100er-Schritten (−1000 bis 1000)
3. **Kopfrechnen** – Einmaleins, Summen und Differenzen ganzer Zahlen, Quadratzahlen bis 20²; vier Antworten
4. **Teilbarkeit** – Regeln für 2, 3, 5, 6 und 9; teilbare Zahl auswählen oder eine vierstellige Zahl eingeben

In den Runden 3 und 4 bekommen beide Teams dieselbe Frage. Wer falsch liegt, ist für diese Frage gesperrt,
das andere Team darf noch antworten. Punktabzug gibt es nur in den Runden 1 und 2 (abschaltbar).

## Entwicklung

```bash
npm install
npm run dev     # lokal starten
npm test        # Aufgabengeneratoren prüfen
npm run check   # Typprüfung
npm run build
```

Aufgaben und Schwierigkeitsstufen stehen in `src/lib/tasks.ts`. Ein Push auf `main` veröffentlicht auf GitHub Pages.
