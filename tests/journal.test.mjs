import test from "node:test";
import assert from "node:assert/strict";
import {
  migrate,
  changeStory,
  timeline,
  firstVisit,
  pack,
  unpack,
} from "../app/journal.ts";
const v = { id: "v", city: "Beijing", day: "2022-12", entries: [] };
const s = {
  id: "s",
  created: 1,
  day: "2023-02-01",
  note: "hello",
  photoCount: 0,
};
test("A text entry and photo-only entry leave the first check-in intact", () => {
  const v1 = changeStory(v, s);
  const v2 = changeStory(v1, {
    ...s,
    id: "s2",
    day: "2024-05-01",
    note: "",
    photoCount: 1,
  });
  assert.equal(v2.day, v.day);
  assert.equal(v2.entries.length, 2);
  assert.deepEqual(
    timeline([v2]).map((p) => p.story.id),
    ["s2", "s"],
  );
  const v3 = changeStory(v2, { ...s, day: "2025-10-02" });
  assert.equal(v3.entries.length, 2);
  assert.equal(timeline([v3])[0].story.id, "s");
  assert.equal(changeStory(v3, s, true).day, v.day);
  assert.deepEqual(unpack(pack(v3.entries)).entries, v3.entries);
});
test("Blank entries are rejected", () => {
  assert.throws(() => changeStory(v, { ...s, note: " \n  " }));
});
test("The legacy note and local photo key survive region changes", () => {
  const old = migrate(
    { id: "photo", city: "old", day: "2003-05", note: "" },
    { old: v.city },
    2,
  );
  assert.equal(old.entries[0].id, "photo");
  assert.equal(firstVisit([v, old], v.city).day, old.day);
  assert.equal(
    migrate({ ...old, entries: undefined, note: "test" }, {}).entries[0].note,
    "test",
  );
  assert.equal(
    migrate({ id: "a", city: "b", day: "2020-05" }, {}).entries.length,
    0,
  );
});
