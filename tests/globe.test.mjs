import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { project, inverse } from "../src/globe/earth.ts";

const cities = JSON.parse(
  readFileSync(new URL("../public/cities.json", import.meta.url), "utf8"),
);
test("City IDs are unique and each coordinate is valid", () => {
  assert.equal(new Set(cities.map((c) => c[0])).size, cities.length);
  assert.ok(cities.every((c) => Math.abs(c[4]) <= 90 && Math.abs(c[5]) <= 180));
});
test("Visible cities round-trip through the globe projection", () => {
  for (const lon of [-179, 0, 108, 179]) {
    const view = { lat: 23, lon, k: 1 };
    assert.equal(inverse(1, 1, view), null);
    for (const c of cities) {
      const [x, y, z] = project(c, view);
      if (z < 0.001) continue;
      const [a, b] = inverse(x, y, view);
      assert.ok(Math.abs(a - c[4]) < 1e-6);
      assert.ok(Math.abs(((b - c[5] + 540) % 360) - 180) < 1e-6);
    }
  }
});

const read = (file) =>
  JSON.parse(
    readFileSync(
      new URL("../public/" + file + ".json", import.meta.url),
      "utf8",
    ),
  );
const caps = read("capitals");
const world = read("world");
test("Language columns, map layers and capitals agree", () => {
  for (const c of cities) {
    assert.match(c[2], /^[\p{Script=Han}· ]+$/u);
    assert.doesNotMatch(c[1], /\p{Script=Han}/u);
    assert.ok(world[c[3]], c[1]);
  }
  for (const [code, id] of Object.entries(caps))
    assert.ok(
      cities.some((c) => c[3] === code && c[0] === id),
      code,
    );
  for (const code of Object.keys(world)) {
    const { box, land } = read("atlas/" + code);
    assert.ok(box[2] > box[0] && box[3] > box[1] && land.length, code);
  }
});
test("Independent city zones use stable IDs", () => {
  for (const [code, names] of [
    ["CN", ["北京", "上海", "滁州", "金华", "香港", "澳门", "台北"]],
    ["US", ["香槟县", "洛杉矶县", "纽约县"]],
  ]) {
    const zones = new Map(read("atlas/" + code).local);
    for (const n of names) {
      const city = cities.find((c) => c[2] === n && c[3] === code);
      assert.ok(zones.get(city[0])?.length, n);
    }
  }
});

import { contains } from "../src/atlas/geo.ts";
test("Every place has its own selectable area and anchor", () => {
  const lookup = new Map(cities.map((c) => [c[0], c]));
  for (const code of Object.keys(world)) {
    const { local, land } = read("atlas/" + code);
    for (const [id, shape] of local) {
      const c = lookup.get(id);
      assert.equal(c?.[3], code, id);
      assert.ok(contains(shape, c[5], c[4]), code + " " + c[1] + " " + id);
      lookup.delete(id);
    }
  }
  assert.equal(lookup.size, 0);
});
test("Seoul, Seongnam and the old county-level points resolve independently", () => {
  const names = new Map(cities.map((c) => [c[0], c[2]]));
  const remap = read("remap");
  assert.equal(names.get(remap["1814870"]), "金华");
  assert.equal(names.get(remap["900004322"]), "滁州");
  for (const [k, x, y, n] of [
    ["KR", 126.9784, 37.566, "首尔"],
    ["KR", 127.1358, 37.4406, "城南"],
    ["CN", 119.0112, 32.6815, "滁州"],
    ["CN", 120.0768, 29.3151, "金华"],
    ["CN", 114.1747, 22.2783, "香港"],
    ["CN", 113.5461, 22.2006, "澳门"],
    ["CN", 121.5264, 25.0531, "台北"],
    ["US", -88.24, 40.11, "香槟县"],
  ]) {
    const hits = read("atlas/" + k).local.filter(([, r]) => contains(r, x, y));
    assert.deepEqual(
      hits.map(([id]) => names.get(id)),
      [n],
    );
  }
  assert.equal(read("atlas/AQ").local.length, 24);
  assert.ok(!["HK", "MO", "TW"].some((k) => world[k]));
});
test("All boundaries meet pairwise, including administrative holes and coasts", () => {
  for (const code of Object.keys(world)) {
    const { land, local } = read("atlas/" + code);
    const edges = new Map();
    for (const [, rings] of [...local, ["coast", land]])
      for (const r of rings) {
        for (let i = 1; i < r.length; i++) {
          const a = r[i - 1].join(","),
            b = r[i].join(",");
          const key = a < b ? a + " " + b : b + " " + a;
          edges.set(key, (edges.get(key) || 0) + 1);
        }
      }
    for (const [edge, n] of edges) assert.equal(n, 2, code + " " + edge);
  }
});
test("Migration targets must still exist", () => {
  const ids = new Set(cities.map((c) => c[0]));
  for (const [from, to] of Object.entries(read("remap"))) {
    assert.ok(ids.has(to) && !ids.has(from), from + " -> " + to);
  }
});

test("Lake surfaces take precedence over county and national polygons", () => {
  const water = read("water");
  for (const [x, y, n] of [
    [-87, 43, "密歇根湖"],
    [-88, 48, "苏必利尔湖"],
    [-82, 44.8, "休伦湖"],
    [-81.5, 42.05, "伊利湖"],
    [-77.9, 43.65, "安大略湖"],
  ]) {
    const l = water.lakes.find((a) => contains(a[5], x, y));
    assert.equal(l?.[1], n);
  }
  const boxes = water.lakes.map((l) => {
    const a = l[5].flat(),
      u = a.map((p) => p[0]),
      v = a.map((p) => p[1]);
    return [
      Math.min(...u),
      Math.max(...u),
      Math.min(...v),
      Math.max(...v),
      l[5],
    ];
  });
  for (const r of cities) {
    const [, e, , , y, x] = r;
    assert.ok(
      !boxes.some(
        ([l, h, b, t, rings]) =>
          x >= l && x <= h && y >= b && y <= t && contains(rings, x, y),
      ),
      e,
    );
  }
  assert.ok(water.rivers.length > 300);
});
test("Champaign and Urbana have one county, and Sydney and Newcastle are separate", () => {
  const identify = (k, x, y) =>
    read("atlas/" + k).local.find(([, r]) => contains(r, x, y))?.[0];
  const c = identify("US", -88.24, 40.11);
  assert.equal(c, identify("US", -88.2073, 40.1106));
  assert.equal(cities.find((a) => a[0] === c)[2], "香槟县");
  const au = identify("AU", 151.2093, -33.8688);
  assert.ok(au);
  assert.ok(identify("AU", 151.775, -32.928));
  assert.notEqual(au, identify("AU", 151.775, -32.928));
  assert.equal(read("atlas/US").local.length, 3144);
  assert.equal(read("atlas/AU").local.length, 72);
});
test("All maps have bilingual division labels and both Chinese exclaves retain their parent region", () => {
  const readJson = (path) =>
    JSON.parse(readFileSync(new URL("../" + path, import.meta.url), "utf8"));
  const units = readJson("src/atlas/divisions.json");
  for (const c of readJson("public/cities.json"))
    assert.ok(units[c[3]]?.length === 2 && units[c[3]].every(Boolean));
  const zones = readJson("public/atlas/CN.json").local;
  for (const [id, points] of [
    [
      "71654000",
      [
        [84.98, 44.43],
        [81.32, 43.92],
      ],
    ],
    [
      "71632800",
      [
        [91.5, 33.8],
        [97.37, 37.37],
      ],
    ],
  ]) {
    for (const [x, y] of points)
      assert.deepEqual(
        zones.filter((z) => contains(z[1], x, y)).map((z) => z[0]),
        [id],
      );
  }
});
