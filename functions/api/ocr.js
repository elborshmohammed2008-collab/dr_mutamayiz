import { gate } from "../_lib/gate.js";
const fail = (message, status) => Response.json({ message }, { status });

export async function onRequestPost({ request, env }) {
  const apiKey = env.OCR_API_KEY || "helloworld";
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 8e6) return fail("الصورة كبيرة جداً", 413);
    body = JSON.parse(raw);
  } catch { return fail("طلب غير صالح", 400); }

  const id = String(body?.device || ""), image = body?.image;
  if (!/^[\w-]{12,64}$/.test(id) || typeof image !== "string" || !image) return fail("طلب غير صالح", 400);
  const denied = await gate(env, request, id);
  if (denied) return denied;

  const form = new FormData();
  form.append("base64Image", `data:image/jpeg;base64,${image}`);
  form.append("language", "eng");
  form.append("isOverlayRequired", "true");
  form.append("isTable", "true");
  form.append("scale", "true");
  form.append("OCREngine", "2");

  const upstream = await fetch("https://" + "api.ocr.space/parse/image", {
    method: "POST",
    headers: { apikey: apiKey },
    body: form,
  });

  if (!upstream.ok) return fail("تعذر الاتصال بخدمة قراءة الصور، رمز الخطأ " + upstream.status, 502);

  try {
    const data = await upstream.json();
    if (data.IsErroredOnProcessing) {
      return fail(data.ErrorMessage?.[0] || "تعذرت قراءة النص من الصورة", 502);
    }

    const overlay = data.ParsedResults?.[0]?.TextOverlay;
    const rawLines = overlay?.Lines || [];
    if (!rawLines.length) return Response.json({ lines: [] });

    let maxW = 0, maxH = 0;
    for (const ln of rawLines) {
      for (const w of ln.Words || []) {
        maxW = Math.max(maxW, w.Left + w.Width);
        maxH = Math.max(maxH, w.Top + w.Height);
      }
    }
    const imgW = maxW || 1000, imgH = maxH || 1000;

    const lines = rawLines.map((ln) => {
      const ws = ln.Words || [];
      if (!ws.length) return null;
      let minX = Infinity, minY = Infinity, maxX = 0, maxY = 0;
      for (const w of ws) {
        minX = Math.min(minX, w.Left);
        minY = Math.min(minY, w.Top);
        maxX = Math.max(maxX, w.Left + w.Width);
        maxY = Math.max(maxY, w.Top + w.Height);
      }
      const box_2d = [
        Math.max(0, Math.round((minY / imgH) * 1000)),
        Math.max(0, Math.round((minX / imgW) * 1000)),
        Math.min(1000, Math.round((maxY / imgH) * 1000)),
        Math.min(1000, Math.round((maxX / imgW) * 1000)),
      ];
      return { text: ln.LineText.trim(), box_2d };
    }).filter((l) => l && l.text);

    return Response.json({ lines });
  } catch {
    return fail("تعذرت معالجة نتيجة القراءة، حاول مرة أخرى", 502);
  }
}
