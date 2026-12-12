import { open } from "../_lib/db.js";
const fail = (m, s) => Response.json({ message: m }, { status: s });
const KEY = /^[2-9A-Z]{5}(-[2-9A-Z]{5}){3}$/;

export async function onRequestPost({ request, env }) {
  let b;
  try { const raw = await request.text(); if (raw.length > 6e5) return fail("البيانات كبيرة جداً", 413); b = JSON.parse(raw); } catch { return fail("طلب غير صالح", 400); }
  const id = String(b.device || "");
  if (!/^[\w-]{12,64}$/.test(id)) return fail("طلب غير صالح", 400);
  const db = await open(env.DB);
  if (!(await db.get("u_" + id))) return fail("افتح الموقع أولاً ثم أعد المحاولة", 403);
  if ((await db.hit(`sy_${new Date().toISOString().slice(0, 10)}_${id}`)) > 300) return fail("وصلت للحد اليومي", 429);

  if (b.action === "new") {
    const raw = Array.from(crypto.getRandomValues(new Uint8Array(20)), (x) => "23456789ABCDEFGHJKMNPQRSTUVWXYZ"[x % 31]).join("");
    const key = raw.match(/.{5}/g).join("-");
    await db.set("s_" + key, { data: "{}", at: Date.now() });
    return Response.json({ key });
  }
  const key = String(b.key || "").toUpperCase();
  if (!KEY.test(key)) return fail("الكود غير صحيح", 400);
  const rec = await db.get("s_" + key);
  if (!rec) return fail("الكود غير صحيح", 404);
  if (b.action === "pull") return Response.json({ data: rec.data });
  if (b.action === "push") {
    try { if (typeof b.data !== "string" || typeof JSON.parse(b.data) !== "object") throw 0; } catch { return fail("بيانات غير صالحة", 400); }
    await db.set("s_" + key, { data: b.data, at: Date.now() });
    return Response.json({ ok: true });
  }
  return fail("طلب غير صالح", 400);
}
