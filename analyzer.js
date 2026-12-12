// SkipMark core: timestamp parsing + heuristic segment detection.
// Pure functions, shared by the page and the Node tests. No network, no storage.

export function parseTimestamp(s) {
  const m = String(s).trim().match(/^(?:(\d+):)?([0-5]?\d):([0-5]\d)(?:\.(\d+))?$/);
  if (!m) return null;
  const h = m[1] ? Number(m[1]) : 0;
  return h * 3600 + Number(m[2]) * 60 + Number(m[3]) + (m[4] ? Number("0." + m[4]) : 0);
}

export function formatTimestamp(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const mm = String(m).padStart(2, "0"), ss = String(s).padStart(2, "0");
  return h > 0 ? `${String(h).padStart(2, "0")}:${mm}:${ss}` : `${mm}:${ss}`;
}

// Lines look like "00:05:40 text" or "[05:40] text" or "05:40 text".
export function parseLines(text) {
  const out = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^\[?((?:\d+:)?[0-5]?\d:[0-5]\d(?:\.\d+)?)\]?\s*(.*)$/);
    if (!m) continue;
    const t = parseTimestamp(m[1]);
    if (t === null) continue;
    out.push({ time: t, text: m[2].trim() });
  }
  return out.sort((a, b) => a.time - b.time);
}

const SPONSOR_START = /(感谢.{0,12}(赞助|支持)|赞助商|品牌爸爸|金主|恰饭|广告时间|插一句|本期.{0,6}(赞助|由))/;
const PURCHASE_CUE = /(专属链接|优惠码|折扣码|链接在简介|链接放简介|简介.{0,4}链接|下单|购买链接|扫码|领券|立减|再减|官网|旗舰店)/;
const FEATURE_CUE = /(防水|续航|装得下|就是这个|这款|这个包|性价比|材质|面料|容量|轻便|耐用)/;
const SELFPROMO_CUE = /(订阅我的|关注我的频道|我的新书|我的周边|来我直播间|加入我的粉丝群)/;
const RETURN_CUE = /(回到正题|说回|继续刚才|言归正传)/;

function classify(line) {
  const t = line.text;
  if (SELFPROMO_CUE.test(t)) return { kind: "selfpromo", strength: 0.8, reason: "UP主自荐/引流" };
  if (SPONSOR_START.test(t)) return { kind: "sponsor", strength: 0.9, reason: "赞助声明" };
  if (PURCHASE_CUE.test(t)) return { kind: "sponsor", strength: 0.75, reason: "购买引导/专属链接" };
  return null;
}

// Heuristic fallback used when no AI key is configured. Deliberately
// conservative: a segment needs a sponsor/purchase/selfpromo cue, so plain
// product discussion without a purchase cue is not flagged.
export function analyzeHeuristic(text) {
  const lines = parseLines(text);
  const segments = [];
  let i = 0;
  while (i < lines.length) {
    const hit = classify(lines[i]);
    if (!hit) { i++; continue; }

    let startIdx = i;
    // A bare purchase cue usually continues a pitch that started a line
    // earlier ("就是这个，装得下… / 链接放简介了"). A sponsor declaration
    // starts the segment itself, so only backtrack for purchase cues.
    if (!SPONSOR_START.test(lines[i].text) && i > 0 && FEATURE_CUE.test(lines[i - 1].text)) {
      startIdx = i - 1;
    }

    let lastCue = i;
    let confidence = hit.strength;
    const reasons = [hit.reason];
    let j = i + 1;
    for (; j < lines.length; j++) {
      if (RETURN_CUE.test(lines[j].text)) break;
      const c = classify(lines[j]);
      if (c && c.kind === hit.kind) {
        lastCue = j;
        confidence = Math.max(confidence, Math.min(0.95, c.strength + 0.05));
        if (!reasons.includes(c.reason)) reasons.push(c.reason);
        continue;
      }
      if (FEATURE_CUE.test(lines[j].text) && j - lastCue <= 1) { lastCue = j; continue; }
      break;
    }
    // End = timestamp of the first line after the pitch (back to topic),
    // or last cue + 30s when the pitch runs to the end of the transcript.
    const endTime = j < lines.length ? lines[j].time : lines[lastCue].time + 30;
    segments.push({
      startTime: lines[startIdx].time,
      endTime,
      category: hit.kind,
      confidence: Math.round(confidence * 100) / 100,
      reason: reasons.join(" + "),
      evidence: lines.slice(startIdx, lastCue + 1).map((l) => l.text).join(" / "),
    });
    i = Math.max(j, i + 1);
  }
  return segments;
}

export const BV_RE = /^BV[0-9A-Za-z]{10}$/;

export function exportJSON(videoID, segments) {
  const accepted = segments.filter((s) => s.accepted !== false);
  const body = {
    segments: accepted.map((s) => ({
      startTime: Number(s.startTime),
      endTime: Number(s.endTime),
      category: s.category,
    })),
  };
  if (videoID && BV_RE.test(videoID.trim())) body.videoID = videoID.trim();
  // videoID first for readability
  return JSON.stringify(
    body.videoID ? { videoID: body.videoID, segments: body.segments } : body,
    null, 2,
  );
}

export function exportText(segments) {
  return segments
    .filter((s) => s.accepted !== false)
    .map((s) => `${formatTimestamp(s.startTime)}-${formatTimestamp(s.endTime)} ${s.category}`)
    .join("\n");
}
