import { analyzeHeuristic, exportJSON, exportText, formatTimestamp } from "./analyzer.js";

const $ = (id) => document.getElementById(id);
let segments = [];

const SAMPLE = `00:03:12 今天聊聊我最近在用的降噪耳机
00:03:20 先说结论，续航真的离谱
00:05:40 这里插一句，感谢耳机品牌爸爸的赞助
00:05:47 用我的专属链接下单还能再减五十
00:06:30 好，回到正题，音质部分我测了三首歌`;

$("sample").addEventListener("click", () => { $("input").value = SAMPLE; });

const AI_PROMPT = `你是视频广告段落标注助手。输入是带时间戳的字幕行。
找出疑似广告/赞助段落，只输出 JSON 数组，不要其他文字。每项字段：
startTime/endTime（秒，数字）、category（"sponsor" 或 "selfpromo"）、
confidence（0-1）、reason（中文一句话）、evidence（命中的原句）。
规则：赞助声明/专属链接/优惠码/「链接在简介」→ sponsor 高置信；
产品卖点罗列+购买引导 → sponsor 中置信；UP主自荐自己频道/周边 → selfpromo；
纯内容讨论产品但无购买引导 → 不圈。段落结束点取回到正题那句的时间戳。
不确定时给低置信，宁缺毋滥。没有广告段时输出 []。`;

async function analyzeWithAI(text, key) {
  const res = await fetch("https://api.tokenfactory.nebius.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: "Qwen/Qwen3-235B-A22B",
      temperature: 0,
      messages: [
        { role: "system", content: AI_PROMPT },
        { role: "user", content: text },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Nebius API ${res.status}`);
  const data = await res.json();
  const raw = data.choices?.[0]?.message?.content ?? "[]";
  const jsonText = raw.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  const parsed = JSON.parse(jsonText);
  if (!Array.isArray(parsed)) throw new Error("AI 返回格式异常");
  return parsed
    .filter((s) => Number.isFinite(s.startTime) && Number.isFinite(s.endTime) && s.endTime > s.startTime)
    .map((s) => ({
      startTime: Number(s.startTime),
      endTime: Number(s.endTime),
      category: s.category === "selfpromo" ? "selfpromo" : "sponsor",
      confidence: Math.min(1, Math.max(0, Number(s.confidence) || 0.5)),
      reason: String(s.reason || ""),
      evidence: String(s.evidence || ""),
    }));
}

function render() {
  const box = $("results");
  box.innerHTML = "";
  if (!segments.length) {
    box.innerHTML = "<p>没有发现疑似广告段。</p>";
  }
  segments.forEach((s, idx) => {
    const div = document.createElement("div");
    div.className = "seg" + (s.confidence < 0.6 ? " low" : "");
    div.innerHTML = `
      <label class="accept"><input type="checkbox" ${s.accepted === false ? "" : "checked"}> 接受</label>
      <span class="cat">${s.category}</span>
      <span class="conf">置信度 ${Math.round(s.confidence * 100)}%</span>
      <label>起 <input type="number" step="1" min="0" value="${s.startTime}" data-f="startTime"> 秒（${formatTimestamp(s.startTime)}）</label>
      <label>止 <input type="number" step="1" min="0" value="${s.endTime}" data-f="endTime"> 秒（${formatTimestamp(s.endTime)}）</label>
      <p class="reason"></p><p class="evidence"></p>`;
    div.querySelector(".reason").textContent = s.reason;
    div.querySelector(".evidence").textContent = s.evidence;
    div.querySelector(".accept input").addEventListener("change", (e) => {
      segments[idx].accepted = e.target.checked; renderExports();
    });
    div.querySelectorAll("input[type=number]").forEach((inp) => {
      inp.addEventListener("change", () => {
        segments[idx][inp.dataset.f] = Number(inp.value); render();
      });
    });
    box.appendChild(div);
  });
  $("results-card").hidden = false;
  renderExports();
}

function renderExports() {
  $("export-json").value = exportJSON($("bv").value, segments);
  $("export-text").value = exportText(segments);
}
$("bv").addEventListener("input", renderExports);

$("analyze").addEventListener("click", async () => {
  const text = $("input").value.trim();
  const status = $("status");
  if (!text) { status.textContent = "先粘贴带时间戳的字幕文本。"; return; }
  const key = $("apikey").value.trim();
  status.textContent = key ? "AI 分析中…" : "本地规则分析中…";
  try {
    segments = key ? await analyzeWithAI(text, key) : analyzeHeuristic(text);
    status.textContent = `完成：${segments.length} 个候选段（${key ? "Nebius AI" : "本地规则"}）。`;
  } catch (err) {
    // AI failure must never break the core flow: fall back to local rules.
    segments = analyzeHeuristic(text);
    status.textContent = `AI 调用失败（${err.message}），已降级为本地规则：${segments.length} 个候选段。`;
  }
  segments.forEach((s) => { s.accepted = true; });
  render();
});

for (const [btn, area] of [["copy-json", "export-json"], ["copy-text", "export-text"]]) {
  $(btn).addEventListener("click", async () => {
    await navigator.clipboard.writeText($(area).value);
    $("status").textContent = "已复制。";
  });
}
