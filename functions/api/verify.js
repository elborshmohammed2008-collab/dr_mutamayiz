import { DAY, reply, open } from "../_lib/db.js";

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return reply({ message: "bad request" }, 400); }
  const id = String(body?.device || "");
  if (!/^[\w-]{12,64}$/.test(id)) return reply({ message: "bad device" }, 400);

  const db = await open(env.DB);
  await db.add("u_" + id, { start: Date.now() });
  const user = await db.get("u_" + id);
  const freeMode = (await db.get("free_mode")) !== false;

  if (body.code) {
    const code = String(body.code).trim().toUpperCase();
    // No fallbacks: an unset variable matches nothing.
    const ownerCode = String(env.OWNER_CODE || "").trim().toUpperCase();
    if (ownerCode && code === ownerCode) {
      user.owner = true;
      await db.set("u_" + id, user);
    } else if (!user.owner) {
      const codes = String(env.ACTIVATION_CODES || "")
        .split(",").map((c) => c.trim().toUpperCase()).filter(Boolean);
      const dyn = codes.includes(code) ? null : await db.get("k_" + code);
      if (!codes.includes(code) && !dyn) return reply({ ok: false, message: "الكود غير صحيح" });
      if (await db.add("c_" + code, { id, at: Date.now() })) {
        user.until = Math.max(user.until || 0, Date.now()) + (dyn?.days || 30) * DAY;
        await db.set("u_" + id, user);
      } else if ((await db.get("c_" + code)).id !== id) {
        return reply({ ok: false, message: "هذا الكود مستخدم على جهاز آخر" });
      }
    }
  }
  if (user.owner) return reply({ ok: true, owner: true, active: true, free: freeMode });
  if (freeMode) return reply({ ok: true, paid: true, days: 999, active: true, free: true });

  const paid = (user.until || 0) > Date.now();
  const end = paid ? user.until : user.start + 7 * DAY;
  const days = Math.max(0, Math.ceil((end - Date.now()) / DAY));
  return reply({ ok: true, paid, days, active: end > Date.now(), free: false });
}
