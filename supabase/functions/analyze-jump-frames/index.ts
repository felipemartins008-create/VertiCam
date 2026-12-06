import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface StripInput {
  jumpIndex: number;
  kind: "takeoff" | "landing";
  imageBase64: string; // JPEG base64 sem prefixo data:image/...
  frameCount: number;
}

interface StripResult {
  jumpIndex: number;
  kind: "takeoff" | "landing";
  frameIndex: number;
  confidence: number;
  reason?: string;
}

const PROMPT_TEXT = `You are a biomechanics expert analyzing vertical jump frame strips (like My Jump Lab).
Each image is a 4x4 grid of consecutive zoomed-in video frames of an athlete's feet/shoes, labeled F0 through F15 in yellow at the top-left of each tile, in chronological order (left-to-right, top-to-bottom).

For each image, determine ONE exact frame index (integer from 0 to frameCount-1):
- If kind is "takeoff": identify the FIRST frame where BOTH feet/shoes have completely lost contact with the floor (the bottom edge of the soles clearly separates from the floor/reflection; ignore faint shadows on shiny floors).
- If kind is "landing": identify the FIRST frame where at least one toe/sole first touches the floor again after flight (the gap between the sole and the floor closes).

Return ONLY valid JSON matching:
{
  "results": [
    { "jumpIndex": 0, "kind": "takeoff", "frameIndex": 5, "confidence": 0.95, "reason": "short note" }
  ]
}`;

const MAX_STRIPS = 12;
// Limite de análises por usuário por hora (protege o custo do Gemini). Ajustável por variável.
const HOURLY_LIMIT = Math.max(1, Number(Deno.env.get("AI_HOURLY_LIMIT") || 30));
const MAX_IMAGE_BASE64_CHARS = 800_000; // ~600 KB de JPEG

function isValidStrip(s: any): s is StripInput {
  return (
    s &&
    Number.isInteger(s.jumpIndex) && s.jumpIndex >= 0 && s.jumpIndex < 10 &&
    (s.kind === "takeoff" || s.kind === "landing") &&
    Number.isInteger(s.frameCount) && s.frameCount >= 1 && s.frameCount <= 16 &&
    typeof s.imageBase64 === "string" &&
    s.imageBase64.length > 100 &&
    s.imageBase64.length <= MAX_IMAGE_BASE64_CHARS &&
    /^[A-Za-z0-9+/=]+$/.test(s.imageBase64.slice(0, 200))
  );
}

function adminConfig() {
  const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const headers: Record<string, string> = { apikey: serviceKey, "Content-Type": "application/json" };
  if (serviceKey && !serviceKey.startsWith("sb_secret_")) headers.Authorization = `Bearer ${serviceKey}`;
  return { supabaseUrl, headers };
}

/** Registra a chamada e diz se o usuário ainda está dentro do limite da última hora. */
async function consumeQuota(userId: string, strips: number): Promise<boolean> {
  const { supabaseUrl, headers } = adminConfig();
  const since = new Date(Date.now() - 3600_000).toISOString();
  const countResp = await fetch(
    `${supabaseUrl}/rest/v1/ai_usage_events?user_id=eq.${encodeURIComponent(userId)}&created_at=gte.${encodeURIComponent(since)}&select=id`,
    { headers: { ...headers, Prefer: "count=exact", Range: "0-0" } }
  );
  // Se a contagem falhar, não bloqueia o atleta (falha aberta), mas registra no log
  if (!countResp.ok) {
    console.error(`[analyze-jump-frames] quota count failed ${countResp.status}`);
    return true;
  }
  const range = countResp.headers.get("content-range") || "";
  const total = Number(range.split("/")[1] || 0);
  if (Number.isFinite(total) && total >= HOURLY_LIMIT) return false;
  await fetch(`${supabaseUrl}/rest/v1/ai_usage_events`, {
    method: "POST",
    headers: { ...headers, Prefer: "return=minimal" },
    body: JSON.stringify({ user_id: userId, strips }),
  });
  // Limpeza: registros do usuário com mais de 2 dias
  const old = new Date(Date.now() - 2 * 86400_000).toISOString();
  fetch(`${supabaseUrl}/rest/v1/ai_usage_events?user_id=eq.${encodeURIComponent(userId)}&created_at=lt.${encodeURIComponent(old)}`, {
    method: "DELETE",
    headers,
  }).catch(() => {});
  return true;
}

/** Só aceita da IA respostas que batem com as tirinhas enviadas e com índices válidos. */
function sanitizeResults(raw: unknown, strips: StripInput[]): StripResult[] {
  if (!Array.isArray(raw)) return [];
  const byKey = new Map(strips.map((s) => [`${s.jumpIndex}:${s.kind}`, s]));
  const seen = new Set<string>();
  const out: StripResult[] = [];
  for (const r of raw as any[]) {
    const key = `${r?.jumpIndex}:${r?.kind}`;
    const strip = byKey.get(key);
    if (!strip || seen.has(key)) continue;
    const frameIndex = Number(r.frameIndex);
    if (!Number.isInteger(frameIndex) || frameIndex < 0 || frameIndex >= strip.frameCount) continue;
    const c = Number(r.confidence);
    seen.add(key);
    out.push({
      jumpIndex: strip.jumpIndex,
      kind: strip.kind,
      frameIndex,
      confidence: Number.isFinite(c) ? Math.min(1, Math.max(0, c)) : 0.5,
      reason: typeof r.reason === "string" ? r.reason.slice(0, 200) : undefined,
    });
  }
  return out;
}

/** Confere o token do usuário no Supabase Auth e se o perfil dele é assinante ativo. */
async function getAuthorizedSubscriber(req: Request): Promise<{ id: string } | null> {
  const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || serviceKey;
  const auth = req.headers.get("authorization") || "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!supabaseUrl || !serviceKey || !token) return null;

  const userResp = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
  });
  if (!userResp.ok) return null;
  const user = await userResp.json();
  if (!user?.id) return null;

  const adminHeaders: Record<string, string> = { apikey: serviceKey };
  if (!serviceKey.startsWith("sb_secret_")) adminHeaders.Authorization = `Bearer ${serviceKey}`;
  const profResp = await fetch(
    `${supabaseUrl}/rest/v1/profiles?user_id=eq.${encodeURIComponent(user.id)}&select=is_subscribed&limit=1`,
    { headers: adminHeaders }
  );
  if (!profResp.ok) return null;
  const rows = await profResp.json();
  return Array.isArray(rows) && rows[0]?.is_subscribed === true ? { id: user.id } : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "GEMINI_API_KEY not configured", results: [] }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 1. Só atleta logado e com assinatura ativa usa a IA (protege o custo do Gemini)
    const authUser = await getAuthorizedSubscriber(req);
    if (!authUser) {
      return new Response(
        JSON.stringify({ error: "Unauthorized", results: [] }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    const rawStrips: unknown[] = Array.isArray(body?.strips) ? body.strips : [];
    // 2. Limites de tamanho: no máximo 12 tirinhas por chamada, ~600 KB cada
    if (rawStrips.length > MAX_STRIPS) {
      return new Response(
        JSON.stringify({ error: "Too many strips", results: [] }),
        { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const strips: StripInput[] = rawStrips.filter(isValidStrip);
    if (strips.length === 0) {
      return new Response(
        JSON.stringify({ error: "No strips provided", results: [] }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 3. Limite por hora por usuário
    if (!(await consumeQuota(authUser.id, strips.length))) {
      return new Response(
        JSON.stringify({ error: "rate_limited", results: [] }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": "3600" } }
      );
    }

    const parts: any[] = [{ text: PROMPT_TEXT }];
    for (const s of strips) {
      parts.push({
        text: `Item: jumpIndex=${s.jumpIndex}, kind="${s.kind}", frameCount=${s.frameCount} (labels F0..F${s.frameCount - 1})`,
      });
      parts.push({
        inlineData: {
          mimeType: "image/jpeg",
          data: s.imageBase64,
        },
      });
    }

    const preferred = Deno.env.get("GEMINI_VISION_MODEL");
    const candidateModels = Array.from(
      new Set(
        [
          preferred,
          "gemini-3.5-flash",
          "gemini-3.8-flash",
          "gemini-3.5-flash-lite",
          "gemini-2.0-flash",
        ].filter((m): m is string => Boolean(m))
      )
    );

    let model = candidateModels[0];
    let geminiResp: Response | null = null;
    let lastErrText = "";
    let lastStatus = 502;

    for (const m of candidateModels) {
      model = m;
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;
      const resp = await fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      });

      if (resp.ok) {
        geminiResp = resp;
        break;
      }

      lastStatus = resp.status;
      lastErrText = await resp.text();
      // Se 404 (modelo indisponível) ou 503/429 (sobrecarga), tenta o próximo modelo
      if (resp.status !== 404 && resp.status !== 503 && resp.status !== 429) {
        break;
      }
    }

    if (!geminiResp) {
      console.error(`[analyze-jump-frames] Gemini ${lastStatus}: ${lastErrText.slice(0, 500)}`);
      return new Response(
        JSON.stringify({ error: `Gemini error ${lastStatus}`, results: [] }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const geminiJson = await geminiResp.json();
    const rawText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    let parsed: { results?: StripResult[] } = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { results: [] };
    }

    return new Response(
      JSON.stringify({ model, results: sanitizeResults(parsed.results, strips) }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("[analyze-jump-frames] error:", err);
    return new Response(
      JSON.stringify({ error: "internal_error", results: [] }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
