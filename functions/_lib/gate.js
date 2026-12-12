import { DAY, open } from "./db.js";
const fail = (message, status) => Response.json({ message }, { status });

// Returns an error response, or null when this device may use Gemini.
export async function gate(env, request, id) {
  const db = await open(env.DB);
  const freeMode = (await db.get("free_mode")) !== false;
  const user = await db.get("u_" + id);
  
  if (!freeMode && (!user || !(user.owner || (user.until || 0) > Date.now() || user.start + 7 * DAY > Date.now())))
    return fail("انتهى اشتراكك، جدّده لتتابع", 403);

  // Daily caps protect your Gemini bill. The owner is exempt.
  if (!user?.owner) {
    const today = new Date().toISOString().slice(0, 10);
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const caps = [
      [`n_${today}_d_${id}`, Number(env.DEVICE_DAILY_LIMIT || 150)],
      [`n_${today}_ip_${ip}`, Number(env.IP_DAILY_LIMIT || 600)],
      [`n_${today}_all`, Number(env.GLOBAL_DAILY_LIMIT || 3000)],
    ];
    for (const [k, max] of caps)
      if ((await db.hit(k)) > max) return fail("وصلت للحد اليومي، حاول غداً", 429);
  }
  return null;
}
