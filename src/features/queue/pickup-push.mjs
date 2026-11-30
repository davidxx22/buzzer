// @ts-check
import { sendNotification } from "web-push";
import { isOrderId } from "./ticket-rules.mjs";

/** @typedef {import("@vercel/functions").RuntimeCache} RuntimeCache */

export function getPushConfig() {
  const { BUZZER_PUSH_PUBLIC_KEY: publicKey, BUZZER_PUSH_PRIVATE_KEY: privateKey, BUZZER_PUSH_CONTACT: subject } = process.env;
  if (!publicKey || !/^[\w-]{87}$/.test(publicKey) ||
      !privateKey || !/^[\w-]{43}$/.test(privateKey) ||
      !subject || !/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subject)) return null;
  return { publicKey, privateKey, subject };
}

/** @param {unknown} value */
function readAppleSubscription(value) {
  if (!value || typeof value !== "object" || !("endpoint" in value) || !("keys" in value)) return null;
  const { endpoint, keys } = value;
  if (typeof endpoint !== "string" || endpoint.length > 512 || !keys || typeof keys !== "object" ||
      !("p256dh" in keys) || !("auth" in keys) ||
      typeof keys.p256dh !== "string" || !/^[\w-]{87}$/.test(keys.p256dh) ||
      typeof keys.auth !== "string" || !/^[\w-]{22}$/.test(keys.auth)) return null;

  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !url.hostname.endsWith(".push.apple.com") ||
      url.port || url.username || url.password || url.search || url.hash ||
      !/^\/[^\s]+$/.test(url.pathname)) return null;

  return { endpoint: url.href, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

/** @param {RuntimeCache} cache @param {string} key @param {unknown} scanId
 * @param {unknown} preview @param {unknown} subscription @param {number} ttl */
export async function registerPickupPush(cache, key, scanId, preview, subscription, ttl) {
  if (!getPushConfig()) return 404;
  const recipient = readAppleSubscription(subscription);
  if (!isOrderId(scanId) || typeof preview !== "string" || !/^[\w-]{1,3000}$/.test(preview) || !recipient) return 400;
  const [issued, ready, collected, previous] = await Promise.all([
    cache.get(`${key}:qr:${scanId}:push`),
    cache.get(`${key}:ready`),
    cache.get(`${key}:collected`),
    cache.get(`${key}:push`),
  ]);
  if (issued !== true) return 404;
  if (ready === true || collected === true) return 409;
  const previousRecipient = readAppleSubscription(previous);
  if (previousRecipient && previousRecipient.endpoint !== recipient.endpoint) return 409;
  await cache.set(`${key}:push`, { ...recipient, scanId, preview }, { ttl });
  return 204;
}

/** @param {RuntimeCache} cache @param {string} orderId @param {string} liveId
 * @param {NonNullable<ReturnType<typeof getPushConfig>>} config */
export async function sendPickupPush(cache, orderId, liveId, config) {
  const key = `${orderId}:${liveId}`;
  try {
    const [saved, collected] = await Promise.all([cache.get(`${key}:push`), cache.get(`${key}:collected`)]);
    if (collected === true || !saved || typeof saved !== "object" || !("scanId" in saved) || !("preview" in saved) ||
        !isOrderId(saved.scanId) || typeof saved.preview !== "string") return;
    const subscription = readAppleSubscription(saved);
    if (!subscription) return;

    const params = new URLSearchParams({ order: orderId, live: liveId, scan: saved.scanId, preview: saved.preview });
    await sendNotification(subscription, JSON.stringify({ ticket: `/ticket/?${params}`, orderId }), {
      vapidDetails: config,
      TTL: 90,
      urgency: "high",
      topic: orderId,
      timeout: 4000,
    });
  } catch (error) {
    const code = error && typeof error === "object" && "statusCode" in error ? error.statusCode : undefined;
    console.warn("Pickup notification delivery failed.", typeof code === "number" ? code : "");
  } finally {
    await cache.delete(`${key}:push`).catch(() => {});
  }
}
