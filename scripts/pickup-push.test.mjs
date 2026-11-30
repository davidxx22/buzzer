import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import https from "node:https";
import { test } from "node:test";
import { generateVAPIDKeys } from "web-push";
import api from "../api/ticket-status.mjs";

test("Notify sends one signed pickup notification after an opted-in QR scan", async (t) => {
  const origin = "https://buzzer.example";
  const pending = [];
  const requests = [];
  const context = Symbol.for("@vercel/request-context");
  globalThis[context] = { get: () => ({ waitUntil: (promise) => pending.push(promise) }) };
  t.after(() => { delete globalThis[context]; });

  t.mock.method(https, "request", (options, onResponse) => {
    const request = new EventEmitter();
    const response = new EventEmitter();
    response.statusCode = 201;
    response.headers = {};
    request.write = (body) => requests.push({ ...options, body });
    request.end = () => {
      onResponse(response);
      response.emit("end");
    };
    return request;
  });

  async function call(body, staffSecret, requestOrigin = origin) {
    const headers = { Origin: requestOrigin, "Content-Type": "application/json" };
    if (staffSecret) headers.Authorization = `Bearer ${staffSecret}`;
    return api.fetch(new Request(origin + "/api/ticket-status", { method: "POST", headers, body: JSON.stringify(body) }));
  }

  const configUrl = origin + "/api/ticket-status?push=1";
  const vapid = generateVAPIDKeys();
  process.env.BUZZER_PUSH_PUBLIC_KEY = vapid.publicKey;
  process.env.BUZZER_PUSH_PRIVATE_KEY = vapid.privateKey;
  process.env.BUZZER_PUSH_CONTACT = "mailto:demo@example.com";
  assert.deepEqual(await (await api.fetch(new Request(configUrl))).json(), { publicKey: vapid.publicKey });
  const id = () => randomBytes(16).toString("hex");
  const orderId = id();
  const scanId = id();
  const staffSecret = id() + id();
  const create = await call({ orderId, scanId, status: "waiting" }, staffSecret);
  assert.equal(create.status, 200);
  const { id: liveId } = await create.json();
  const endpoint = "https://web.push.apple.com/demo-subscription";
  const keys = { p256dh: generateVAPIDKeys().publicKey, auth: randomBytes(16).toString("base64url") };
  const registration = {
    action: "subscribe-pickup", orderId, liveId, scanId, preview: "dGVzdA", subscription: { endpoint, keys },
  };

  assert.equal((await call(registration, undefined, "https://other.example")).status, 403);
  assert.equal((await call({ ...registration, scanId: id() })).status, 404);
  assert.equal((await call({ ...registration, subscription: { endpoint: origin + "/push", keys } })).status, 400);
  assert.equal((await call(registration)).status, 204);
  assert.equal((await call(registration)).status, 204);
  assert.equal(requests.length, 0);

  assert.equal((await call({ orderId, status: "ready", notify: true })).status, 401);
  assert.equal((await call({ orderId, status: "ready", notify: true }, staffSecret)).status, 200);
  await Promise.all(pending);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].hostname, "web.push.apple.com");
  assert.equal(requests[0].headers.Topic, orderId);
  assert.match(requests[0].headers.Authorization, /^vapid /i);
  assert.ok(Buffer.isBuffer(requests[0].body));
  assert.equal((await call(registration)).status, 409);

  assert.equal((await call({ orderId, status: "ready", notify: true }, staffSecret)).status, 200);
  await Promise.all(pending);
  assert.equal(requests.length, 1);
  assert.equal((await call({ orderId, status: "collected" }, staffSecret)).status, 200);
  const status = await api.fetch(new Request(origin + `/api/ticket-status?order=${orderId}&id=${liveId}`));
  assert.equal((await status.json()).status, "collected");
});
