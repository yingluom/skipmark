// Acceptance tests: prep-pack.md three samples.
// Run: node test.mjs
import { analyzeHeuristic, exportJSON, exportText, parseLines } from "./analyzer.js";

const samples = [
  {
    name: "样例1 明显恰饭",
    text: `00:03:12 今天聊聊我最近在用的降噪耳机
00:03:20 先说结论，续航真的离谱
00:05:40 这里插一句，感谢耳机品牌爸爸的赞助
00:05:47 用我的专属链接下单还能再减五十
00:06:30 好，回到正题，音质部分我测了三首歌`,
    expect: { count: 1, start: 340, end: 390, tol: 15, minConf: 0.8 },
  },
  {
    name: "样例2 软广植入",
    text: `00:01:05 这次去大理，我只带了一个包
00:01:18 就是这个，装得下相机和两套衣服
00:01:32 防水面料，下雨也不怕，链接放简介了
00:02:00 大理的风真的很大，大家注意防晒`,
    expect: { count: 1, start: 78, end: 120, tol: 15, minConf: 0.5 },
  },
  {
    name: "样例3 无广告防误报",
    text: `00:00:30 今天讲一个数学问题
00:00:41 先把条件列出来
00:01:15 这里用反证法，假设结论不成立
00:02:02 所以原命题成立，证毕`,
    expect: { count: 0 },
  },
];

let failed = 0;
for (const s of samples) {
  const segs = analyzeHeuristic(s.text);
  const e = s.expect;
  let ok = segs.length === e.count;
  if (ok && e.count > 0) {
    const g = segs[0];
    ok = Math.abs(g.startTime - e.start) <= e.tol
      && Math.abs(g.endTime - e.end) <= e.tol
      && g.confidence >= e.minConf
      && g.category === "sponsor";
  }
  console.log(`${ok ? "PASS" : "FAIL"} ${s.name}: ${JSON.stringify(segs)}`);
  if (!ok) failed++;
}

// Export format check (blueprint: startTime/endTime/category, optional BV)
const segs = analyzeHeuristic(samples[0].text);
const json = JSON.parse(exportJSON("BV1xx411c7mD", segs));
const jsonOk = json.videoID === "BV1xx411c7mD"
  && json.segments[0].startTime === 340 && json.segments[0].endTime === 390
  && json.segments[0].category === "sponsor";
console.log(`${jsonOk ? "PASS" : "FAIL"} exportJSON: ${exportJSON("BV1xx411c7mD", segs)}`);
if (!jsonOk) failed++;
console.log(`exportText: ${exportText(segs)}`);
console.log(`parseLines: ${parseLines(samples[0].text).length} lines`);

process.exit(failed ? 1 : 0);
