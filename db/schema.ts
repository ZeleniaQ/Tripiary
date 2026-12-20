import { sqliteTable, text, primaryKey } from "drizzle-orm/sqlite-core";
export const visits = sqliteTable(
  "visits",
  {
    owner: text("owner").notNull(),
    id: text("id").notNull(),
    city: text("city").notNull(),
    day: text("day").notNull(),
    note: text("note").notNull(),
  },
  (t) => [primaryKey({ columns: [t.owner, t.id] })],
);
