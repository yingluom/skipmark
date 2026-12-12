// Cloudflare Worker proxy (template — NOT deployed).
// Purpose: keep the Nebius API key server-side once deployed, so visitors
// don't need their own key. Deploying this is an account action and needs
// the owner's explicit go-ahead first.
//
// Setup when approved:
//   wrangler secret put NEBIUS_API_KEY
//   wrangler deploy
// Then point the page at POST /api/analyze instead of BYOK direct calls.

const AI_PROMPT = `你是视频广告段落标注助手。输入是带时间戳的字幕行。
找出疑似广告/赞助段落，只输出 JSON 数组，不要其他文字。每项字段：
startTime/endTime（秒，数字）、category（"sponsor" 或 "selfpromo"）、
confidence（0-1）、reason（中文一句话）、evidence（命中的原句）。
规则：赞助声明/专属链接/优惠码/「链接在简介」→ sponsor 高置信；
产品卖点罗列+购买引导 → sponsor 中置信；UP主自荐自己频道/周边 → selfpromo；
纯内容讨论产品但无购买引导 → 不圈。段落结束点取回到正题那句的时间戳。
不确定时给低置信，宁缺毋滥。没有广告段时输出 []。`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/analyze" || request.method !== "POST") {
      return new Response("Not found", { status: 404 });
    }
    let body;
    try { body = await request.json(); } catch {
      return Response.json({ error: "invalid json" }, { status: 400 });
    }
    const text = String(body.text || "").slice(0, 60000);
    if (!text) return Response.json({ error: "text required" }, { status: 400 });

    const upstream = await fetch("https://api.tokenfactory.nebius.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.NEBIUS_API_KEY}`,
      },
      body: JSON.stringify({
        model: "Qwen/Qwen3-235B-A22B",
        temperature: 0,
        messages: [
          { role: "system", content: AI_PROMPT },
          { role: "user", content: text },
        ],
      }),
    });
    if (!upstream.ok) {
      return Response.json({ error: `upstream ${upstream.status}` }, { status: 502 });
    }
    const data = await upstream.json();
    const raw = data.choices?.[0]?.message?.content ?? "[]";
    let segments;
    try {
      segments = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "").trim());
    } catch {
      return Response.json({ error: "model output not json" }, { status: 502 });
    }
    return Response.json({ segments: Array.isArray(segments) ? segments : [] });
  },
};
