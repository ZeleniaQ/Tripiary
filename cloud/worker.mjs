import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { validLogin } from "../src/account/rules.ts";
const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
const reject = (status = 400) => {
  throw json({ error: status }, status);
};
const random = () => crypto.randomUUID() + crypto.randomUUID();
const encode = (bytes) => btoa(String.fromCharCode(...bytes));
const digest = async (s) =>
  encode(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  );
function shape(u) {
  return {
    id: u.id,
    login: u.login,
    name: u.name,
    revision: u.revision,
    rows: JSON.parse(u.journal),
  };
}
const short = (s) => typeof s === "string" && s.length > 0 && s.length <= 100;
function journal(b) {
  if (
    !Array.isArray(b.rows) ||
    b.images !== undefined ||
    !Number.isSafeInteger(b.revision)
  )
    reject();
  const seen = new Set();
  function check(id) {
    if (!short(id) || seen.has(id)) reject();
    seen.add(id);
  }
  const rows = b.rows.map((v) => {
    if (
      !v ||
      !short(v.city) ||
      !/^\d{4}-\d{2}(-\d{2})?$/.test(v.day) ||
      !Array.isArray(v.entries)
    )
      reject();
    check(v.id);
    return {
      id: v.id,
      city: v.city,
      day: v.day,
      entries: v.entries.map((e) => {
        if (
          !e ||
          e.photoCount !== 0 ||
          typeof e.note !== "string" ||
          !e.note.trim() ||
          e.note.length > 10000 ||
          !Number.isSafeInteger(e.created) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(e.day)
        )
          reject();
        check(e.id);
        return {
          id: e.id,
          note: e.note,
          day: e.day,
          created: e.created,
          photoCount: 0,
        };
      }),
    };
  });
  return JSON.stringify(rows);
}
async function handle(req, env, url) {
  const action = url.pathname.slice(5);
  if (
    req.method !== "POST" ||
    req.headers.get("Origin") !== url.origin ||
    req.headers.get("Content-Type")?.split(";")[0] !== "application/json"
  )
    reject(403);
  const auth = action === "begin" || action === "finish";
  const key = req.headers.get("CF-Connecting-IP") || "local";
  if (!(await (auth ? env.AUTH_LIMIT : env.API_LIMIT).limit({ key })).success)
    reject(429);
  const max = action === "save" ? 700000 : 32768;
  if (
    !req.headers.get("content-length") ||
    Number(req.headers.get("content-length")) > max
  )
    reject(413);
  let b;
  try {
    b = await req.json();
  } catch {
    reject();
  }
  if (!b || typeof b !== "object") reject();
  const db = env.DB;
  const statement = (sql, ...args) => db.prepare(sql).bind(...args);
  const first = (...args) => statement(...args).first();
  const run = (...args) => statement(...args).run();
  const now = Date.now();
  const cookieName =
    url.protocol === "https:" ? "__Host-tripiary" : "tripiary_dev";
  const token = req.headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((x) => x.startsWith(cookieName + "="))
    ?.slice(cookieName.length + 1);
  const cookie = (data, value) => {
    const response = json(data);
    response.headers.append(
      "Set-Cookie",
      cookieName +
        "=" +
        value +
        "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
        (value ? 604800 : 0) +
        (url.protocol === "https:" ? "; Secure" : ""),
    );
    return response;
  };
  if (action === "begin") {
    const signup = b.mode === "register";
    if (!signup && b.mode !== "login") reject();
    if (signup && !validLogin(b.login)) reject();
    const login = signup ? b.login.normalize("NFC").toLowerCase() : "";
    if (signup && (await first("SELECT id FROM accounts WHERE login=?", login)))
      reject(409);
    const uid = crypto.randomUUID(),
      ticket = random();
    const options = signup
      ? await generateRegistrationOptions({
          rpName: "Tripiary",
          rpID: url.hostname,
          userName: login,
          userID: new TextEncoder().encode(uid),
          authenticatorSelection: {
            residentKey: "required",
            userVerification: "required",
          },
          attestationType: "none",
          supportedAlgorithmIDs: [-7, -257],
        })
      : await generateAuthenticationOptions({
          rpID: url.hostname,
          userVerification: "required",
        });
    await db.batch([
      statement("DELETE FROM challenges WHERE expiry<=?", now),
      statement("DELETE FROM sessions WHERE expiry<=?", now),
      statement(
        "INSERT INTO challenges VALUES(?,?,?,?,?,?)",
        ticket,
        b.mode,
        options.challenge,
        login,
        uid,
        now + 180000,
      ),
    ]);
    return json({ options, ticket });
  }
  if (action === "finish") {
    if (!short(b.ticket) || !shortCredential(b.response?.id)) reject();
    const challenge = await first(
      "DELETE FROM challenges WHERE token=? AND expiry>? RETURNING *",
      b.ticket,
      now,
    );
    if (!challenge) reject(401);
    const verify = {
      response: b.response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: url.origin,
      expectedRPID: url.hostname,
      requireUserVerification: true,
    };
    let user;
    if (challenge.operation === "register") {
      const result = await verifyRegistrationResponse(verify).catch(() =>
        reject(401),
      );
      if (!result.verified || !result.registrationInfo) reject(401);
      const c = result.registrationInfo.credential;
      const insert = await run(
        "INSERT OR IGNORE INTO accounts(id,login,name,credential,public_key,counter) VALUES(?,?,?,?,?,?)",
        challenge.uid,
        challenge.login,
        challenge.login,
        c.id,
        encode(c.publicKey),
        c.counter,
      );
      if (!insert.meta.changes) reject(409);
      user = await first("SELECT * FROM accounts WHERE id=?", challenge.uid);
    } else {
      user = await first(
        "SELECT * FROM accounts WHERE credential=?",
        b.response.id,
      );
      if (!user) reject(401);
      const result = await verifyAuthenticationResponse({
        ...verify,
        credential: {
          id: user.credential,
          publicKey: Uint8Array.from(atob(user.public_key), (x) =>
            x.charCodeAt(0),
          ),
          counter: user.counter,
        },
      }).catch(() => reject(401));
      if (!result.verified) reject(401);
      if (
        result.authenticationInfo.newCounter > 0 &&
        !(
          await run(
            "UPDATE accounts SET counter=? WHERE id=? AND counter=?",
            result.authenticationInfo.newCounter,
            user.id,
            user.counter,
          )
        ).meta.changes
      )
        reject(401);
    }
    const secret = random();
    await run(
      "INSERT INTO sessions VALUES(?,?,?)",
      await digest(secret),
      user.id,
      now + 604800000,
    );
    return cookie(shape(user), secret);
  }
  const hash = token ? await digest(token) : "";
  if (action === "logout") {
    if (hash) await run("DELETE FROM sessions WHERE token=?", hash);
    return cookie(null, "");
  }
  const user = hash
    ? await first(
        "SELECT a.id,a.name,a.login,a.revision" +
          (action === "session" ? ",a.journal" : "") +
          " FROM accounts a JOIN sessions s ON a.id=s.owner WHERE s.token=? AND s.expiry>?",
        hash,
        now,
      )
    : null;
  if (action === "session") return json(user ? shape(user) : null);
  if (!user || b.id !== user.id) reject(401);
  if (action === "profile") {
    if (typeof b.name !== "string" || !b.name.trim() || b.name.length > 32)
      reject();
    return json(
      shape(
        await first(
          "UPDATE accounts SET name=? WHERE id=? RETURNING *",
          b.name.trim(),
          user.id,
        ),
      ),
    );
  }
  if (action === "save") {
    const result = await run(
      "UPDATE accounts SET journal=?, revision=revision+1 WHERE id=? AND revision=?",
      journal(b),
      user.id,
      b.revision,
    );
    if (!result.meta.changes) reject(409);
    return json(b.revision + 1);
  }
  reject(404);
}
function shortCredential(s) {
  return typeof s === "string" && s.length > 0 && s.length <= 2048;
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    try {
      return await handle(req, env, url);
    } catch (e) {
      return e instanceof Response ? e : json({ error: 500 }, 500);
    }
  },
};
