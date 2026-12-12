import { open, DAY } from "../_lib/db.js";
const fail = (m, s) => Response.json({ message: m }, { status: s });
const A = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (x) => A[x % 31]).join("");
const all = async (DB, p) => (await DB.prepare(`SELECT k, v FROM kv WHERE k LIKE '${p}\\_%' ESCAPE '\\'`).all()).results;

export async function onRequestPost({ request, env }) {
  const db = await open(env.DB), day = new Date().toISOString().slice(0, 10);
  if ((await db.hit(`ad_${day}_${request.headers.get("CF-Connecting-IP") || "x"}`)) > 100) return fail("محاولات كثيرة", 429);
  const k = request.headers.get("x-admin-key") || "", s = env.ADMIN_KEY || "";
  let d = 0; for (let i = 0; i < k.length; i++) d |= k.charCodeAt(i) ^ s.charCodeAt(i);
  if (!s || k.length !== s.length || d) return fail("غير مصرح", 401);
  let b; try { b = await request.json(); } catch { return fail("طلب غير صالح", 400); }

  if (b.action === "toggle_free") {
    const current = (await db.get("free_mode")) !== false;
    await db.set("free_mode", !current);
    return Response.json({ freeMode: !current });
  }

  if (b.action === "gen") {
    const n = Math.min(50, Math.max(1, +b.n || 1)), days = Math.min(365, Math.max(1, +b.days || 30)), pre = /^[A-Z]{2,3}$/.test(b.prefix) ? b.prefix : "MT", codes = [];
    while (codes.length < n) { const c = `${pre}-${rnd()}`; if (await db.add("k_" + c, { days, at: Date.now() })) codes.push(c); }
    return Response.json({ codes, days });
  }

  const freeMode = (await db.get("free_mode")) !== false;
  const now = Date.now(), users = (await all(env.DB, "u")).map((r) => JSON.parse(r.v));
  const st = { devices: users.length, owners: 0, paid: 0, trial: 0, expired: 0, expiringSoon: 0, freeMode };
  for (const u of users) {
    if (u.owner) st.owners++;
    else if ((u.until || 0) > now) { st.paid++; if (u.until - now < 3 * DAY) st.expiringSoon++; }
    else if (u.start + 7 * DAY > now) st.trial++;
    else st.expired++;
  }
  const used = new Set((await all(env.DB, "c")).map((r) => r.k.slice(2)));
  const unused = (await all(env.DB, "k")).map((r) => r.k.slice(2)).filter((c) => !used.has(c));
  return Response.json({ ...st, unusedCodes: unused });
}
