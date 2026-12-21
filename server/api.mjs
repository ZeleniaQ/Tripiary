import { validLogin, validPassword } from "../src/account/rules.ts";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, scrypt, createHash, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
const random = () => randomBytes(32).toString("hex");
const digest = (x) => createHash("sha256").update(x).digest("hex");
const derive = (password, salt) =>
  promisify(scrypt)(password, salt, 64, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 192 * 1024 * 1024,
  });
const fail = (status) => {
  throw Object.assign(new Error(), { status });
};

export function createApi(file) {
  if (!file) {
    const dir = join(homedir(), ".tripiary");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    file = join(dir, "journal.sqlite");
  }
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, login TEXT UNIQUE, name TEXT, salt TEXT, hash BLOB, revision INTEGER DEFAULT 0, trips TEXT DEFAULT '[]');
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, uid TEXT, expires INTEGER);
 CREATE TABLE IF NOT EXISTS albums(uid TEXT, entry TEXT, images TEXT, PRIMARY KEY(uid,entry));`);
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  let attempts = [],
    pending = 0;
  async function handler(req, res, next) {
    if (!req.url.startsWith("/api/")) return next();
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    const send = (x) => res.end(JSON.stringify(x));
    try {
      if (
        req.method !== "POST" ||
        !req.headers["content-type"]?.startsWith("application/json") ||
        req.headers.origin !== "http://" + req.headers.host ||
        !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host)
      )
        fail(403);
      const chunks = [];
      let size = 0;
      for await (const part of req) {
        size += part.length;
        if (size > 24 * 1024 * 1024) fail(413);
        chunks.push(part);
      }
      let b;
      try {
        b = JSON.parse(Buffer.concat(chunks).toString());
      } catch {
        fail(400);
      }
      if (!b || typeof b !== "object") fail(400);
      const action = req.url.slice(5);
      const token = digest(
        req.headers.cookie?.match(
          /(?:^|; *)tripiary=([a-f0-9]{64})(?:;|$)/,
        )?.[1] || "",
      );
      const now = Date.now();
      run("DELETE FROM sessions WHERE expires<=?", now);
      const u = one(
        "SELECT users.* FROM sessions JOIN users ON uid=users.id WHERE token=?",
        token,
      );
      const session = (user) =>
        user
          ? {
              id: user.id,
              login: user.login,
              name: user.name,
              revision: user.revision,
              rows: JSON.parse(user.trips),
            }
          : null;
      if (action === "session") return send(session(u));
      const cookie = (t) =>
        res.setHeader(
          "Set-Cookie",
          "tripiary=" +
            t +
            "; Path=/api; HttpOnly; SameSite=Strict; Max-Age=" +
            (t ? 604800 : 0),
        );
      if (
        action === "login" ||
        action === "register" ||
        action === "password"
      ) {
        attempts = attempts.filter((t) => t > now - 60000);
        if (pending >= 2 || attempts.length >= 15) fail(429);
        attempts.push(now);
        pending++;
        try {
          const login =
            action === "password"
              ? u?.login
              : String(b.login || "")
                  .trim()
                  .toLowerCase();
          // Existing v0.5 credentials can exceed the new creation limits.
          if (
            !login ||
            login.length > 100 ||
            typeof b.password !== "string" ||
            b.password.length > 128
          )
            fail(400);
          if (
            action === "register" &&
            (!validLogin(b.login) || !validPassword(b.password))
          )
            fail(400);
          let user = one("SELECT * FROM users WHERE login=?", login);
          const salt =
            action === "register" ? random() : user?.salt || random();
          const hash = await derive(b.password, salt);
          if (action === "register") {
            if (
              user ||
              !run(
                "INSERT OR IGNORE INTO users(id,login,name,salt,hash) VALUES(?,?,?,?,?)",
                random(),
                login,
                login,
                salt,
                hash,
              ).changes
            )
              fail(409);
            user = one("SELECT * FROM users WHERE login=?", login);
          } else if (!user || !timingSafeEqual(user.hash, hash)) fail(401);
          if (action === "password") {
            if (!validPassword(b.newPassword) || b.id !== u.id) fail(400);
            const s = random(),
              h = await derive(b.newPassword, s);
            if (
              !run(
                "UPDATE users SET salt=?,hash=? WHERE id=? AND salt=?",
                s,
                h,
                u.id,
                salt,
              ).changes
            )
              fail(409);
            run("DELETE FROM sessions WHERE uid=?", u.id);
          } else if (
            action === "login" &&
            one("SELECT salt FROM users WHERE id=?", user.id).salt !== salt
          )
            fail(409);
          const t = random();
          run("DELETE FROM sessions WHERE token=?", token);
          run(
            "INSERT INTO sessions VALUES(?,?,?)",
            digest(t),
            user.id,
            Date.now() + 604800000,
          );
          cookie(t);
          return send(session(one("SELECT * FROM users WHERE id=?", user.id)));
        } finally {
          pending--;
        }
      }
      if (!u || u.id !== b.id) fail(401);
      if (action === "logout") {
        run("DELETE FROM sessions WHERE token=?", token);
        cookie("");
        return send(null);
      }
      if (action === "profile") {
        if (typeof b.name !== "string" || !b.name.trim() || b.name.length > 32)
          fail(400);
        run("UPDATE users SET name=? WHERE id=?", b.name.trim(), u.id);
        return send(session({ ...u, name: b.name.trim() }));
      }
      if (action === "photos")
        return send(
          JSON.parse(
            one(
              "SELECT images FROM albums WHERE uid=? AND entry=?",
              u.id,
              b.entry,
            )?.images || "[]",
          ),
        );
      if (action !== "save") fail(404);
      if (b.revision !== u.revision) fail(409);
      if (!Array.isArray(b.rows)) fail(400);
      const entries = new Set();
      for (const v of b.rows) {
        if (
          !v ||
          typeof v.id !== "string" ||
          typeof v.city !== "string" ||
          typeof v.day !== "string" ||
          !Array.isArray(v.entries)
        )
          fail(400);
        for (const e of v.entries) {
          if (
            !e ||
            typeof e.id !== "string" ||
            entries.has(e.id) ||
            typeof e.day !== "string" ||
            typeof e.note !== "string" ||
            !Number.isInteger(e.photoCount) ||
            e.photoCount < 0 ||
            (!e.note.trim() && !e.photoCount)
          )
            fail(400);
          entries.add(e.id);
        }
      }
      if (
        b.images !== undefined &&
        (!entries.has(b.entry) ||
          !Array.isArray(b.images) ||
          !b.images.every(
            (x) =>
              typeof x === "string" && x.startsWith("data:image/jpeg;base64,"),
          ))
      )
        fail(400);
      db.exec("BEGIN IMMEDIATE");
      try {
        if (
          !run(
            "UPDATE users SET trips=?,revision=revision+1 WHERE id=? AND revision=?",
            JSON.stringify(b.rows),
            u.id,
            b.revision,
          ).changes
        )
          fail(409);
        for (const { entry } of db
          .prepare("SELECT entry FROM albums WHERE uid=?")
          .all(u.id))
          if (!entries.has(entry))
            run("DELETE FROM albums WHERE uid=? AND entry=?", u.id, entry);
        if (b.images !== undefined)
          run(
            "INSERT OR REPLACE INTO albums VALUES(?,?,?)",
            u.id,
            b.entry,
            JSON.stringify(b.images),
          );
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      send(u.revision + 1);
    } catch (e) {
      res.statusCode = e.status || 500;
      send({ error: res.statusCode });
    }
  }
  return { handler, close: () => db.close() };
}
