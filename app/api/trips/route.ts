import { getChatGPTUser } from "../../chatgpt-auth";
import { getDb } from "../../../db";
import { visits as v } from "../../../db/schema";
import { eq, and, sql } from "drizzle-orm";
import mapping from "../../../public/remap.json";
import places from "../../../public/cities.json";
import { pack, unpack } from "../../journal";
import { z } from "zod";
const date = z.union([
  z.string().date(),
  z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
]);
const story = z
  .object({
    id: z.string().uuid(),
    day: date,
    note: z.string().trim().max(10000),
    created: z.number().int().nonnegative(),
    photoCount: z.number().int().nonnegative(),
  })
  .refine((s) => !!s.note || s.photoCount > 0);
const input = z.object({
  id: z.string().uuid(),
  city: z.string().regex(/^\d+$/),
  day: date,
  entries: z.array(story),
  remove: z.boolean().optional(),
  create: z.boolean().optional(),
});
const fail = (status: number) => Response.json(null, { status });
export async function GET() {
  const u = await getChatGPTUser();
  if (!u) return fail(401);
  const rows = await getDb()
    .select({ id: v.id, city: v.city, note: v.note, day: v.day })
    .from(v)
    .where(eq(v.owner, u.userId));
  return Response.json(
    rows.map(({ note, ...row }) => ({ ...row, ...unpack(note) })),
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function POST(req: Request) {
  const u = await getChatGPTUser();
  if (!u) return fail(401);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return fail(400);
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400);
  const { id, city, day, entries, create, remove } = parsed.data;
  if (
    !places.some((c) => c[0] === city) ||
    new Set(entries.map((s) => s.id)).size !== entries.length
  )
    return fail(400);
  const db = getDb(),
    owner = u.userId;
  const ids = JSON.stringify([
    city,
    ...Object.entries(mapping)
      .filter(([, to]) => to === city)
      .map(([from]) => from),
  ]);
  if (remove) {
    await db.delete(v).where(and(eq(v.owner, owner), eq(v.id, id)));
    return Response.json(true);
  }
  if (create && entries.length) return fail(400);
  const result = create
    ? await db.run(sql`INSERT OR IGNORE INTO visits(owner,id,city,day,note)
 SELECT ${owner},${id},${city},${day},${pack([])}
 WHERE NOT EXISTS (SELECT 1 FROM visits WHERE owner=${owner} AND city IN (SELECT value FROM json_each(${ids})))`)
    : await db.run(sql`UPDATE visits SET note=${pack(entries)},city=${city} WHERE owner=${owner} AND id=${id} AND day=${day}
 AND city IN (SELECT value FROM json_each(${ids}))`);
  return result.meta.changes ? Response.json(true) : fail(409);
}
