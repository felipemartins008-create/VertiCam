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

    const body = await req.json();
    const strips: StripInput[] = Array.isArray(body?.strips) ? body.strips : [];
    if (strips.length === 0) {
      return new Response(
        JSON.stringify({ error: "No strips provided", results: [] }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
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
      return new Response(
        JSON.stringify({ error: `Gemini error ${lastStatus}`, detail: lastErrText, results: [] }),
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
      JSON.stringify({ model, results: Array.isArray(parsed.results) ? parsed.results : [] }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: String(err), results: [] }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
