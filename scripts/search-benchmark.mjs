import fs from "node:fs";
import { getSearchIndex } from "../lib/search-index.ts";
import { searchTerms, matchesKit } from "../lib/discovery.ts";
const source = JSON.parse(fs.readFileSync("data/courses.json", "utf8"));
for (const size of [10000, 40000]) {
  const rows = Array.from({ length: size }, (_, i) => ({
    ...source[i % source.length],
    id: String(i),
    exam_id: String(Math.floor(i / 6)),
  }));
  const start = performance.now(),
    index = getSearchIndex(rows);
  const queries = [
    "SSC CGL",
    "RRB NTPC",
    "राजस्थान पुलिस",
    "maths",
    "IBPS",
    "nothing found",
    "cet",
    "teaching",
    "reasoning",
    "railway",
  ];
  const first = index.find(["ssc", "cgl"]);
  const cold = performance.now() - start;
  const times = [],
    shelf = [];
  for (let i = 0; i < 100; i++) {
    const terms = searchTerms(queries[i % queries.length]),
      t = performance.now();
    const found = index.find(terms);
    const t2 = performance.now();
    index.shelf(String(i), []);
    shelf.push(performance.now() - t2);
    times.push(t2 - t);
    if (i < queries.length && found.length !== rows.filter((c) => matchesKit(c, terms)).length)
      throw Error("different results");
  }
  const stats = (a) => {
    a.sort((x, y) => x - y);
    return [a[49], a[94]].map((n) => +n.toFixed(3));
  };
  console.log(
    JSON.stringify({
      size,
      coldMs: +cold.toFixed(1),
      first: first.length,
      searchP50P95ms: stats(times),
      shelfP50P95ms: stats(shelf),
    })
  );
}
