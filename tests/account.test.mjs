import { createApi } from "../server/api.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

test("Local sessions, two separate accounts, version conflicts and password rotation", async () => {
  const api = createApi(":memory:");
  const server = createServer(api.handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + server.address().port;
  let cookie = "";
  async function post(action, data = {}, expected = 200) {
    const r = await fetch(origin + "/api/" + action, {
      method: "POST",
      headers: { origin, cookie, "content-type": "application/json" },
      body: JSON.stringify(data),
    });
    assert.equal(r.status, expected, action);
    if (r.headers.has("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    return r.json();
  }
  try {
    const login = randomUUID().slice(0, 12),
      password = randomUUID().slice(0, 20);
    assert.equal(await post("session"), null);
    const a = await post("register", { login, password });
    assert.deepEqual(a.rows, []);
    const id = a.id;
    const old = cookie;
    const record = {
      id,
      revision: 0,
      rows: [
        {
          id: "visit",
          city: "1816670",
          day: "2024-01",
          entries: [
            { id: "s", note: "Test", day: "2024-01-02", photoCount: 1 },
          ],
        },
      ],
      entry: "s",
      images: ["data:image/jpeg;base64,YQ=="],
    };
    assert.equal(await post("save", record), 1);
    await post("save", record, 409);
    assert.deepEqual(await post("photos", { id, entry: "s" }), record.images);
    assert.equal((await post("profile", { id, name: "旅人" })).name, "旅人");
    const newPassword = randomUUID().slice(0, 30);
    await post("password", { id, password, newPassword });
    cookie = old;
    assert.equal(await post("session"), null);
    await post("login", { login, password }, 401);
    const b = await post("register", {
      login: randomUUID().slice(0, 10),
      password,
    });
    assert.deepEqual(b.rows, []);
    await post("photos", { id, entry: "s" }, 401);
    assert.deepEqual(await post("photos", { id: b.id, entry: "s" }), []);
    await post("logout", { id: b.id });
    assert.deepEqual(
      (await post("login", { login, password: newPassword })).rows,
      record.rows,
    );
    await post("save", { id, revision: 1, rows: [] });
    assert.deepEqual(await post("photos", { id, entry: "s" }), []);
  } finally {
    server.close();
    api.close();
  }
});
test("Account name and password boundaries are checked by the server", async () => {
  const api = createApi(":memory:"),
    server = createServer(api.handler);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = "http://127.0.0.1:" + server.address().port;
  try {
    for (const [login, password, expected] of [
      ["x", "12345", 400],
      ["x", "1".repeat(31), 400],
      ["a".repeat(21), "123456", 400],
      ["A!@#中" + "9".repeat(15), "123456", 200],
      ["@", "!".repeat(30), 200],
    ]) {
      const res = await fetch(origin + "/api/register", {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ login, password }),
      });
      assert.equal(res.status, expected);
      await res.json();
    }
  } finally {
    server.close();
    api.close();
  }
});
