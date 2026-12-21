export type Story = {
  id: string;
  day: string;
  note: string;
  photoCount: number;
  created: number;
};
export type Visit = { id: string; city: string; day: string; entries: Story[] };
export type Legacy = Omit<Visit, "entries"> & {
  entries?: Story[];
  note?: string;
};
export function migrate(
  row: Legacy,
  ids: Record<string, string>,
  count = 0,
): Visit {
  const { id, city, day, note = "" } = row;
  return {
    id,
    city: ids[city] || city,
    day,
    entries:
      row.entries ??
      (note.trim() || count
        ? [{ id, day, note, photoCount: count, created: 0 }]
        : []),
  };
}
export function timeline(rows: Visit[]) {
  return rows
    .flatMap((visit) => visit.entries.map((story) => ({ visit, story })))
    .sort(
      (a, b) =>
        b.story.day.localeCompare(a.story.day) ||
        b.story.created - a.story.created,
    );
}
export function changeStory(visit: Visit, draft: Story, remove = false) {
  if (!remove && !draft.note.trim() && !draft.photoCount) throw Error("empty");
  const other = visit.entries.filter((s) => s.id !== draft.id);
  return {
    ...visit,
    entries: remove ? other : [{ ...draft, note: draft.note.trim() }, ...other],
  };
}
export function firstVisit(rows: Visit[], city: string) {
  return rows
    .filter((v) => v.city === city)
    .sort((a, b) => a.day.localeCompare(b.day))[0];
}
