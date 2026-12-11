import { gate } from "../_lib/gate.js";
const fail = (message, status) => Response.json({ message }, { status });

export async function onRequestPost({ request, env }) {
  const key = env.GEMINI_API_KEY;
  if (!key) return fail("خدمة الذكاء الاصطناعي غير مفعّلة بعد", 503);

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 60000) return fail("النص طويل جداً، حدد جزءاً أصغر", 413);
    body = JSON.parse(raw);
  } catch { return fail("طلب غير صالح", 400); }

  const id = String(body?.device || "");
  const list = body?.contents;
  if (!/^[\w-]{12,64}$/.test(id) || !Array.isArray(list) || !list.length || list.length > 20)
    return fail("طلب غير صالح", 400);
  // Only plain text is forwarded to Gemini.
  const contents = list.map((m) => ({
    role: m?.role === "model" ? "model" : "user",
    parts: [{ text: String(m?.parts?.[0]?.text || "") }],
  }));

  const denied = await gate(env, request, id);
  if (denied) return denied;

  const model = env.GEMINI_MODEL || "gemini-flash-latest";
  const upstream = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents,
        generationConfig: { maxOutputTokens: 8192, ...(body.json ? { responseMimeType: "application/json" } : {}) },
      }),
    }
  );
  if (!upstream.ok) return fail("تعذر الاتصال بخدمة الذكاء الاصطناعي", 502);
  return new Response(upstream.body, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
}
