# MissQL

An interactive demonstration of causality-aware query answering on incomplete data.

**Open the demo:** https://lalzamil.github.io/missql/

**Watch the video** (under 5 minutes, without sound): https://lalzamil.github.io/missql/video/

The demo runs in the browser.
It needs no server and no installation.
All computation happens in the page.

## What it shows

Two relations, Jobs and Offers, have missing values.
A missingness graph (m-graph) gives the causes of missingness of each relation.
The left panel changes the m-graph, the number of tuples and the rate of missingness, and draws new relations.

| Tab | Content |
|---|---|
| Relation | The tuples of the relation and its missing values. |
| Query answering | CADE. Aggregation and non-aggregation queries over one relation, a join, a union or a difference. Each answer is shown next to the answer of SQL semantics and the answer on the complete data. |
| Sampled repairs | CAMC. Answers computed over sampled repairs of the relation. |
| Repair | MNAR-Repair and MAR-Repair. |

Add `#tour` to the address to play a guided tour of about five minutes:
https://lalzamil.github.io/missql/#tour

## Run it on your machine

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765/.

## Files

- `index.html`, `styles.css`: the page.
- `engine.js`: the relations, the m-graphs and the algorithms.
- `app.js`: the screens.
- `tour.js`: the guided tour.
- `video/`: a recording of the guided tour and the page that plays it.
- `fonts/`: IBM Plex Sans and IBM Plex Mono, licensed under the SIL Open Font License 1.1 (see `fonts/NOTICE.txt` and `fonts/OFL.txt`).
