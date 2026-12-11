export const DAY = 864e5;
export const reply = (body, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

// One key-value table in D1, created on first use.
export async function open(DB) {
  await DB.prepare("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)").run();
  const get = async (k) => {
    const row = await DB.prepare("SELECT v FROM kv WHERE k = ?").bind(k).first();
    return row ? JSON.parse(row.v) : null;
  };
  // add() writes only if the key is new, and says whether it did.
  const add = async (k, v) =>
    (await DB.prepare("INSERT OR IGNORE INTO kv (k, v) VALUES (?, ?)").bind(k, JSON.stringify(v)).run()).meta.changes === 1;
  const set = (k, v) =>
    DB.prepare("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)").bind(k, JSON.stringify(v)).run();
  // Atomic counter.
  const hit = async (k) =>
    Number((await DB.prepare(
      "INSERT INTO kv (k, v) VALUES (?, '1') ON CONFLICT(k) DO UPDATE SET v = CAST(v AS INTEGER) + 1 RETURNING v"
    ).bind(k).first()).v);
  return { get, add, set, hit };
}
