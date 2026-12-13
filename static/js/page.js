/* Interactive figures for the dissertation project page. Plain JS, no build step. */
"use strict";

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const C = {
  text: "#191919", text2: "#555", text3: "#8a8a8a", grid: "#ecebe7", axis: "#c9c7c0",
  seq: ["#257de0", "#f2a600", "#00b894", "#ec4647"],
  group: { "Baseline": "#8a8a8a", "Brain FM": "#f47230", "Broad FM": "#257de0" },
  model: { CATMIL: "#e3a000", CCDiceCE: "#d55e00", Tversky: "#808080", FocalTversky: "#a8a8a8", DiceCE: "#404040" },
  good: "#00845a", bad: "#c8322f",
};
const MODEL_NAME = { CATMIL: "CATMIL", CCDiceCE: "CC-DiceCE", Tversky: "Tversky", FocalTversky: "FocalTversky", DiceCE: "DiceCE" };
// Table of the chapter (Tab. repr_benchmark): dataset, sequence pooled, sequence within, LODO multi, LODO single
const TABLE = {
  handcrafted: [0.92, 0.72, 0.85, 0.44, 0.46], untrained: [0.94, 0.88, 0.93, 0.49, 0.73],
  medical: [0.94, 0.87, 0.89, 0.44, 0.58], selfsup: [0.91, 0.83, 0.91, 0.47, 0.67],
  brainiac: [0.84, 0.76, 0.84, 0.50, 0.53], brainfm: [0.93, 0.89, 0.93, 0.55, 0.75],
  "3dino": [0.95, 0.95, 0.97, 0.72, 0.97], sammed3d: [0.94, 0.92, 0.93, 0.69, 0.85],
};
// Disease groups for the "Dataset" view: four validated colours (all pairs pass the colour-vision checks)
const GROUPS = ["Tumour", "Multiple sclerosis", "Healthy", "Other neurological"];
const GROUP_COL = ["#257de0", "#f2a600", "#00b894", "#ec4647"];
const DOMAIN_GROUP = { tumor: 0, multiple_sclerosis: 1, healthy: 2, neurodegenerative: 3, parkinsons: 3, epilepsy: 3, stroke: 3 };
const METHOD_NAME = { none: "None", INLP: "INLP", LEACE: "LEACE", CORAL: "CORAL", Adversarial: "Adversarial" };

/* ---------------------------------------------------------------- helpers */
const $ = (s) => document.querySelector(s);
const NS = "http://www.w3.org/2000/svg";
function S(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}
function T(parent, x, y, str, attrs = {}) {
  const t = S("text", { x, y, "font-size": 12, fill: C.text2, "font-family": "Inter, sans-serif", ...attrs }, parent);
  t.textContent = str;
  return t;
}
const lin = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
const fmt = (v, d = 2) => (v == null || isNaN(v) ? "–" : v.toFixed(d));
function clear(svg) { while (svg.firstChild) svg.removeChild(svg.firstChild); }
function vb(svg) { const b = svg.viewBox.baseVal; return [b.width, b.height]; }

const tip = $("#tip");
function showTip(html, ev) {
  tip.innerHTML = html; tip.style.display = "block";
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
  if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
  tip.style.left = x + "px"; tip.style.top = y + "px";
}
const hideTip = () => (tip.style.display = "none");

// y axis with grid, x axis baseline
function yAxis(g, y, ticks, x0, x1, f = (v) => v.toFixed(1), label) {
  for (const v of ticks) {
    S("line", { x1: x0, x2: x1, y1: y(v), y2: y(v), stroke: C.grid }, g);
    T(g, x0 - 6, y(v) + 4, f(v), { "text-anchor": "end", "font-size": 11, fill: C.text3 });
  }
  if (label) T(g, x0 - 40, (y(ticks[0]) + y(ticks[ticks.length - 1])) / 2, label,
    { transform: `rotate(-90 ${x0 - 40} ${(y(ticks[0]) + y(ticks[ticks.length - 1])) / 2})`, "text-anchor": "middle", "font-size": 11.5 });
}
function xAxis(g, x, ticks, y0, f = (v) => v.toFixed(1), label, y1) {
  S("line", { x1: x(ticks[0]), x2: x(ticks[ticks.length - 1]), y1: y0, y2: y0, stroke: C.axis }, g);
  for (const v of ticks) {
    if (y1 != null) S("line", { x1: x(v), x2: x(v), y1, y2: y0, stroke: C.grid }, g);
    T(g, x(v), y0 + 16, f(v), { "text-anchor": "middle", "font-size": 11, fill: C.text3 });
  }
  if (label) T(g, (x(ticks[0]) + x(ticks[ticks.length - 1])) / 2, y0 + 34, label, { "text-anchor": "middle", "font-size": 11.5 });
}
function segmented(container, items, onPick, initial) {
  container.innerHTML = "";
  items.forEach(([v, label]) => {
    const b = document.createElement("button");
    b.dataset.v = v; b.textContent = label;
    if (v === initial) b.classList.add("on");
    b.onclick = () => { setSeg(container, v); onPick(v); };
    container.appendChild(b);
  });
}
function setSeg(container, v) {
  container.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
}

/* ---------------------------------------------------------------- state */
const state = { rep: "3dino", mode: "seq", ds: "MS-60", meth: "none", hoverDs: null };
const listeners = [];
function setRep(r) {
  state.rep = r;
  document.querySelectorAll("#a-rep, #c-rep").forEach((c) => setSeg(c, r));
  listeners.forEach((f) => f());
}

/* ================================================================ CHAPTER 1 */
let D1, R1;
const REP_ORDER = ["handcrafted", "untrained", "medical", "selfsup", "brainiac", "brainfm", "3dino", "sammed3d"];

function initCh1() {
  const repItems = REP_ORDER.map((k) => [k, D1.reps[k].name]);
  segmented($("#a-rep"), repItems, setRep, state.rep);
  segmented($("#c-rep"), repItems, setRep, state.rep);
  segmented($("#a-meth"), D1.methods.map((m) => [m, METHOD_NAME[m]]), (m) => { state.meth = m; drawA(); }, state.meth);
  document.querySelectorAll("#a-mode button").forEach((b) => (b.onclick = () => {
    state.mode = b.dataset.v; setSeg($("#a-mode"), state.mode);
    $("#a-lodo-ctl").style.display = $("#a-meth-ctl").style.display = state.mode === "lodo" ? "" : "none";
    drawA();
  }));
  const sel = $("#a-ds");
  const opt = (d) => `<option value="${d}">${d}${D1.multi.includes(d) ? "" : " (single sequence)"}</option>`;
  sel.innerHTML = `<optgroup label="Multi-sequence">${D1.multi.map(opt).join("")}</optgroup>` +
    `<optgroup label="Single sequence">${D1.datasets.filter((d) => !D1.multi.includes(d)).map(opt).join("")}</optgroup>`;
  sel.value = state.ds;
  sel.onchange = () => { state.ds = sel.value; drawA(); };
  setupCanvas();
  listeners.push(() => animateTo(state.rep), drawB, drawC, drawD);
  drawB(); drawC(); drawD();
}

/* ---- Demo A: canvas scatter */
let cv, ctx, W, H, cur = null, anim = null, hoverI = -1;
const PAD = 22;
function setupCanvas() {
  cv = $("#a-canvas"); ctx = cv.getContext("2d");
  const resize = () => {
    const dpr = devicePixelRatio || 1, w = cv.clientWidth;
    W = w; H = Math.min(560, Math.max(380, w * 0.82));
    cv.style.height = H + "px"; cv.width = w * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawA();
  };
  cur = D1.reps[state.rep].xy.map((p) => p.slice());
  addEventListener("resize", resize);
  resize();
  cv.addEventListener("mousemove", onHoverA);
  cv.addEventListener("mouseleave", () => { hoverI = -1; state.hoverDs = null; hideTip(); drawA(); });
}
const px = (p) => [PAD + p[0] * (W - 2 * PAD), PAD + (1 - p[1]) * (H - 2 * PAD)];
function animateTo(rep) {
  const from = cur.map((p) => p.slice()), to = D1.reps[rep].xy, t0 = performance.now();
  cancelAnimationFrame(anim);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / 650), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    cur = from.map((p, i) => [p[0] + (to[i][0] - p[0]) * e, p[1] + (to[i][1] - p[1]) * e]);
    drawA(k < 1);
    if (k < 1) anim = requestAnimationFrame(step);
  };
  anim = requestAnimationFrame(step);
}
function dot(x, y, r, fill, stroke, lw = 1.5) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function drawA(moving = false) {
  if (!ctx) return;
  ctx.clearRect(0, 0, W, H);
  const P = D1.points, rep = D1.reps[state.rep], n = P.dataset.length;
  const held = D1.datasets.indexOf(state.ds);
  const pred = rep.pred[state.meth];
  // background points
  for (let i = 0; i < n; i++) {
    const [x, y] = px(cur[i]);
    if (state.mode === "seq") dot(x, y, 3.2, C.seq[P.sequence[i]] + "cc", "#fff", 0.6);
    else if (state.mode === "ds") {
      const on = state.hoverDs != null && P.dataset[i] === state.hoverDs;
      const g = DOMAIN_GROUP[D1.domains[D1.datasets[P.dataset[i]]]];
      dot(x, y, on ? 4.2 : 3.2, on ? "#222" : GROUP_COL[g] + "cc", "#fff", 0.6);
    } else if (P.dataset[i] !== held) dot(x, y, 2.6, "#dcdad4");
  }
  if (state.mode === "lodo") {
    for (let i = 0; i < n; i++) {
      if (P.dataset[i] !== held) continue;
      const [x, y] = px(cur[i]), tr = P.sequence[i], ok = +pred[i] === tr;
      if (ok) dot(x, y, 5, C.seq[tr], "#fff", 1.5);
      else { dot(x, y, 4.6, "#fff", C.seq[tr], 2); ctx.strokeStyle = "#222"; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(x - 2.4, y - 2.4); ctx.lineTo(x + 2.4, y + 2.4); ctx.moveTo(x + 2.4, y - 2.4); ctx.lineTo(x - 2.4, y + 2.4); ctx.stroke(); }
    }
  }
  if (state.mode === "ds" && !moving) {
    // direct labels: anchor on each dataset's most central scan, then place greedily without overlap
    ctx.font = "600 11.5px Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    const items = D1.datasets.map((d, di) => {
      const pts = [];
      for (let i = 0; i < n; i++) if (P.dataset[i] === di) pts.push(px(cur[i]));
      if (!pts.length) return { n: 0 };
      const mx = pts.map((p) => p[0]).sort((a, b) => a - b)[pts.length >> 1];
      const my = pts.map((p) => p[1]).sort((a, b) => a - b)[pts.length >> 1];
      let best = pts[0], bd = Infinity;
      pts.forEach((p) => { const dd = (p[0] - mx) ** 2 + (p[1] - my) ** 2; if (dd < bd) { bd = dd; best = p; } });
      return { d, di, ax: best[0], ay: best[1], w: ctx.measureText(d).width + 6, h: 14, n: pts.length };
    }).filter((it) => it.n > 0).sort((u, v) => v.n - u.n || u.ay - v.ay);
    const placed = [];
    const hit = (r) => placed.some((q) => r.x0 < q.x1 && r.x1 > q.x0 && r.y0 < q.y1 && r.y1 > q.y0);
    const offs = [[0, -9], [0, 17], [1, 4], [-1, 4]];
    for (let k = 1; k <= 6; k++) offs.push([0, -9 - 15 * k], [0, 17 + 15 * k], [1.2 * k, -9 - 8 * k], [-1.2 * k, -9 - 8 * k], [1.2 * k, 17 + 8 * k], [-1.2 * k, 17 + 8 * k]);
    items.forEach((it) => {
      let pos = null;
      for (const [fx, dy] of offs) {
        const cx = it.ax + (fx === 0 ? 0 : Math.sign(fx) * (it.w / 2 + 6) + (Math.abs(fx) - 1) * 30 * Math.sign(fx)), cy = it.ay + dy;
        const r = { x0: cx - it.w / 2, x1: cx + it.w / 2, y0: cy - it.h + 3, y1: cy + 3 };
        if (r.x0 < 2 || r.x1 > W - 2 || r.y0 < 2 || r.y1 > H - 2 || hit(r)) continue;
        pos = { cx, cy, r, moved: !(fx === 0 && dy === -9) }; break;
      }
      if (!pos) { const cx = it.ax, cy = it.ay - 9; pos = { cx, cy, r: { x0: cx - it.w / 2, x1: cx + it.w / 2, y0: cy - 11, y1: cy + 3 }, moved: false }; }
      placed.push(pos.r);
      if (pos.moved) {
        ctx.strokeStyle = "rgba(60,60,60,.55)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(it.ax, it.ay);
        ctx.lineTo(Math.max(pos.r.x0, Math.min(it.ax, pos.r.x1)), pos.cy < it.ay ? pos.r.y1 : pos.r.y0); ctx.stroke();
      }
      ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.strokeText(it.d, pos.cx, pos.cy);
      ctx.fillStyle = state.hoverDs === it.di ? "#000" : "#333"; ctx.fillText(it.d, pos.cx, pos.cy);
    });
  }
  if (hoverI >= 0) { const [x, y] = px(cur[hoverI]); dot(x, y, 7, null, "#111", 2); }
  sideA(); legendA();
}
function onHoverA(ev) {
  const r = cv.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
  const P = D1.points, held = D1.datasets.indexOf(state.ds);
  let best = -1, bd = 81;
  for (let i = 0; i < cur.length; i++) {
    if (state.mode === "lodo" && P.dataset[i] !== held) continue;
    const [x, y] = px(cur[i]), d = (x - mx) ** 2 + (y - my) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  hoverI = best;
  state.hoverDs = best >= 0 ? P.dataset[best] : null;
  drawA();
  if (best < 0) return hideTip();
  const col = best % 40, row = Math.floor(best / 40);
  const ds = D1.datasets[P.dataset[best]], seq = D1.sequences[P.sequence[best]];
  let extra = `<span class="muted">${D1.domains[ds].replace("_", " ")}</span>`;
  if (state.mode === "lodo") {
    const p = +D1.reps[state.rep].pred[state.meth][best];
    extra = `Probe trained on the other 16 datasets predicts <b style="display:inline;color:${p === P.sequence[best] ? C.good : C.bad}">${D1.sequences[p] || "?"}</b>`;
  }
  showTip(`<div class="thumb" style="background-size:3840px auto;background-position:-${col * 96}px -${row * 96}px"></div>
    <b>${ds}</b>${seq}<br>${extra}<div style="clear:both"></div>`, ev);
}
function legendA() {
  const L = $("#a-legend");
  if (state.mode === "seq") L.innerHTML = D1.sequences.map((s, i) => `<span><i style="background:${C.seq[i]}"></i>${s}</span>`).join("");
  else if (state.mode === "ds") L.innerHTML = GROUPS.map((g, i) => `<span><i style="background:${GROUP_COL[i]}"></i>${g}</span>`).join("") +
    `<span>Colour = disease group of the source dataset; names mark each dataset. Hover a point to highlight its whole dataset.</span>`;
  else L.innerHTML = `<span><i style="background:#555"></i>correct (colour = true sequence)</span><span><i class="ring"></i>wrong, marked ×</span>` +
    D1.sequences.map((s, i) => `<span><i style="background:${C.seq[i]}"></i>${s}</span>`).join("") + `<span><i style="background:#dcdad4"></i>training datasets</span>`;
}
function sideA() {
  const rep = D1.reps[state.rep], t = TABLE[state.rep], el = $("#a-side");
  if (state.mode !== "lodo") {
    el.innerHTML = `<h5>${rep.name} · ${({ "Baseline": "baseline encoder", "Brain FM": "brain-specific foundation model", "Broad FM": "broad medical foundation model" })[rep.group]}</h5>
      <div class="readout">
        <div class="stat"><div class="k">Identifies the source dataset</div><div class="v">${fmt(t[0])}</div><div class="d">balanced acc., chance 0.06</div></div>
        <div class="stat"><div class="k">Sequence within a dataset</div><div class="v">${fmt(t[2])}</div><div class="d">mean over 10 datasets</div></div>
        <div class="stat"><div class="k">Sequence on an unseen dataset</div><div class="v" style="color:${t[3] > 0.6 ? C.good : C.bad}">${fmt(t[3])}</div><div class="d">LODO, 10 multi-sequence datasets</div></div>
        <div class="stat"><div class="k">Drop from within to unseen</div><div class="v">${fmt(t[3] - t[2])}</div><div class="d">balanced accuracy</div></div>
      </div>
      <p class="small muted">${state.mode === "seq"
        ? "Look for whether each colour forms one region or splits into many islands. Islands mean the sequence is encoded separately in each dataset."
        : "Scans cluster by source dataset in every encoder, even the untrained CNN. Datasets of the same disease, such as the three multiple sclerosis datasets, form separate islands rather than one region."}</p>`;
    return;
  }
  const b0 = rep.bacc.none[state.ds], b1 = rep.bacc[state.meth][state.ds];
  const mean = (m) => D1.multi.reduce((s, d) => s + rep.bacc[m][d], 0) / D1.multi.length;
  const m0 = mean("none"), m1 = mean(state.meth), multi = D1.multi.includes(state.ds);
  const delta = (a, b) => { const d = b - a; return `<span class="${d > 0.005 ? "up" : d < -0.005 ? "down" : "flat"}">${d >= 0 ? "+" : ""}${d.toFixed(2)}</span>`; };
  el.innerHTML = `<h5>${rep.name} · held out: ${state.ds}</h5>
    <div class="readout">
      <div class="stat"><div class="k">${multi ? "Balanced accuracy" : "Accuracy"} on ${state.ds}</div><div class="v">${fmt(state.meth === "none" ? b0 : b1)}</div>
        <div class="d">${state.meth === "none" ? "no removal" : `${METHOD_NAME[state.meth]}: ${fmt(b0)} → ${fmt(b1)} (${delta(b0, b1)})`}</div></div>
      <div class="stat"><div class="k">Mean over 10 multi-sequence held-out datasets</div><div class="v">${fmt(state.meth === "none" ? m0 : m1)}</div>
        <div class="d">${state.meth === "none" ? "chance 0.25" : `${fmt(m0)} → ${fmt(m1)} (${delta(m0, m1)})`}</div></div>
    </div>
    <p class="small muted">${state.meth === "none"
      ? "Pick a removal method to erase dataset information before training the probe. Watch whether more held-out points turn correct."
      : "The method was fitted on the 16 training datasets only. Removing what identifies the dataset does not, on average, make the sequence transfer."}</p>`;
}

/* ---- Chart B: identify vs transfer, and within vs across */
function drawB() {
  const svg = $("#b-scatter"); clear(svg);
  const [w, h] = vb(svg), x = lin(0.82, 0.97, 52, w - 16), y = lin(0.40, 0.76, h - 44, 12);
  yAxis(svg, y, [0.4, 0.5, 0.6, 0.7], 52, w - 16, (v) => v.toFixed(1), "Sequence transfer to unseen dataset");
  xAxis(svg, x, [0.84, 0.88, 0.92, 0.96], h - 44, (v) => v.toFixed(2), "Source-dataset identification (balanced acc.)");
  const off = { handcrafted: [-8, 14, "end"], untrained: [8, 4, "start"], medical: [8, 14, "start"], selfsup: [-8, -6, "end"],
    brainiac: [8, 4, "start"], brainfm: [-8, -6, "end"], "3dino": [-8, -6, "end"], sammed3d: [-8, 14, "end"] };
  for (const k of REP_ORDER) {
    const r = D1.reps[k], t = TABLE[k], on = k === state.rep, cx = x(t[0]), cy = y(t[3]);
    const g = S("g", { style: "cursor:pointer" }, svg);
    S("circle", { cx, cy, r: 14, fill: "transparent" }, g);
    S("circle", { cx, cy, r: on ? 8 : 6, fill: C.group[r.group], stroke: on ? "#111" : "#fff", "stroke-width": on ? 2 : 1.5 }, g);
    T(g, cx + off[k][0], cy + off[k][1], r.name, { "text-anchor": off[k][2], "font-size": 11.5, fill: on ? C.text : C.text2, "font-weight": on ? 600 : 400 });
    g.onclick = () => setRep(k);
    g.onmousemove = (ev) => showTip(`<b>${r.name}</b>Dataset identification ${fmt(t[0])}<br>Sequence transfer ${fmt(t[3])}`, ev);
    g.onmouseleave = hideTip;
  }
  // within vs across dumbbell
  const s2 = $("#b-gap"); clear(s2);
  const [w2, h2] = vb(s2), x2 = lin(0.3, 1.0, 100, w2 - 14), rowH = (h2 - 44) / REP_ORDER.length;
  xAxis(s2, x2, [0.3, 0.5, 0.7, 0.9], h2 - 34, (v) => v.toFixed(1), null, 4);
  REP_ORDER.forEach((k, i) => {
    const t = TABLE[k], cy = 14 + i * rowH + rowH / 2, on = k === state.rep, col = C.group[D1.reps[k].group];
    const g = S("g", { style: "cursor:pointer" }, s2);
    S("rect", { x: 0, y: cy - rowH / 2, width: w2, height: rowH, fill: on ? "#f6f6f4" : "transparent" }, g);
    T(g, 92, cy + 4, D1.reps[k].name, { "text-anchor": "end", "font-size": 11.5, fill: on ? C.text : C.text2, "font-weight": on ? 600 : 400 });
    S("line", { x1: x2(t[3]), x2: x2(t[2]), y1: cy, y2: cy, stroke: col, "stroke-width": 2, opacity: 0.6 }, g);
    S("circle", { cx: x2(t[2]), cy, r: 5, fill: "#fff", stroke: col, "stroke-width": 2 }, g);
    S("circle", { cx: x2(t[3]), cy, r: 5.5, fill: col, stroke: "#fff", "stroke-width": 1.2 }, g);
    g.onclick = () => setRep(k);
    g.onmousemove = (ev) => showTip(`<b>${D1.reps[k].name}</b>Within a dataset ${fmt(t[2])}<br>Unseen dataset ${fmt(t[3])}`, ev);
    g.onmouseleave = hideTip;
  });
  T(s2, x2(0.97), 10, "○ within  ● unseen", { "text-anchor": "end", "font-size": 11, fill: C.text3 });
}

/* ---- Chart C: removal */
function drawC() {
  const r = R1[state.rep], before = r.before;
  const rows = [["INLP", "INLP"], ["LEACE", "LEACE"], ["CORAL", "CORAL"], ["Adversarial", "Adversarial"], ["Conditional", "Conditional LEACE"]];
  const panel = (svg, key, title, lo, hi, withCtrl) => {
    clear(svg);
    const [w, h] = vb(svg), x = lin(lo, hi, 128, w - 18), rowH = (h - 62) / rows.length;
    T(svg, 128, 16, title, { "font-size": 12.5, "font-weight": 600, fill: C.text });
    xAxis(svg, x, [lo, (lo + hi) / 2, hi].map((v) => +v.toFixed(2)), h - 30, (v) => v.toFixed(2), null, 26);
    S("line", { x1: x(before[key]), x2: x(before[key]), y1: 24, y2: h - 30, stroke: "#bbb", "stroke-width": 2, "stroke-dasharray": "4 3" }, svg);
    T(svg, x(before[key]) - 4, 34, `before ${fmt(before[key])}`, { "font-size": 10.5, fill: C.text3, "text-anchor": "end" });
    rows.forEach(([m, name], i) => {
      const v = r[m]; if (!v) return;
      const cy = 30 + i * rowH + rowH / 2, g = S("g", {}, svg);
      T(g, 120, cy + 4, name, { "text-anchor": "end", "font-size": 11.5, fill: m === "Conditional" ? C.text : C.text2, "font-weight": m === "Conditional" ? 600 : 400 });
      S("line", { x1: x(before[key]), x2: x(v[key]), y1: cy, y2: cy, stroke: "#999", "stroke-width": 1.5 }, g);
      if (withCtrl && v.control != null) S("circle", { cx: x(v.control), cy, r: 5, fill: "#fff", stroke: "#666", "stroke-width": 1.8 }, g);
      S("circle", { cx: x(v[key]), cy, r: 6, fill: "#222", stroke: "#fff", "stroke-width": 1.5 }, g);
      S("rect", { x: 0, y: cy - rowH / 2, width: w, height: rowH, fill: "transparent" }, g);
      g.onmousemove = (ev) => showTip(`<b>${name}</b>${title}: ${fmt(before[key])} → ${fmt(v[key])}` +
        (withCtrl && v.control != null ? `<br>control ${fmt(v.control)}` : "") + (withCtrl && v.p != null ? `<br>p = ${v.p.toFixed(3)} vs before` : ""), ev);
      g.onmouseleave = hideTip;
    });
  };
  panel($("#c-ds"), "dataset", "Dataset identification after removal", 0, 1, false);
  panel($("#c-tr"), "transfer", "Sequence transfer to unseen datasets", 0.2, 0.8, true);
}

/* ---- Chart D: consistency */
function drawD() {
  const svg = $("#d-cons"); clear(svg);
  const [w, h] = vb(svg), x = lin(-0.7, 1.0, 60, w - 20), y = lin(0, 1, h - 44, 12);
  yAxis(svg, y, [0, 0.25, 0.5, 0.75, 1], 60, w - 20, (v) => v.toFixed(2), "Transfer (balanced acc.)");
  xAxis(svg, x, [-0.6, -0.3, 0, 0.3, 0.6, 0.9], h - 44, (v) => v.toFixed(1), "Sequence-direction consistency of the held-out dataset");
  const pts = D1.consistency.filter((p) => D1.reps[p.rep]);
  const draw = (sel) => pts.filter((p) => (p.rep === state.rep) === sel).forEach((p) => {
    const r = D1.reps[p.rep], on = p.rep === state.rep;
    const c = S("circle", { cx: x(p.consistency), cy: y(p.transfer), r: on ? 6.5 : 4.5, fill: C.group[r.group],
      "fill-opacity": on ? 1 : 0.28, stroke: on ? "#111" : "#fff", "stroke-width": on ? 1.5 : 1, style: "cursor:pointer" }, svg);
    c.onmousemove = (ev) => showTip(`<b>${r.name} · ${p.dataset}</b>consistency ${fmt(p.consistency)}<br>held-out transfer ${fmt(p.transfer)}`, ev);
    c.onmouseleave = hideTip;
    c.onclick = () => setRep(p.rep);
  });
  draw(false); draw(true);
  const mine = pts.filter((p) => p.rep === state.rep);
  const mc = mine.reduce((s, p) => s + p.consistency, 0) / mine.length;
  $("#d-cap").innerHTML = `Spearman ρ = 0.57 over the 80 pairs shown (0.60 over 110 pairs in the dissertation, which adds three control encoders). <b>${D1.reps[state.rep].name}</b>: mean consistency ${fmt(mc)}, transfer ${fmt(TABLE[state.rep][3])}.`;
}

/* ================================================================ CHAPTER 3 */
let D3, ds3 = "MSLesSeg";

function drawE() {
  const size = +$("#e-size").value, s = +$("#e-s").value / 100;
  $("#e-size-v").textContent = size + " vox"; $("#e-s-v").textContent = s.toFixed(2);
  const L = [{ name: "Large", n: 1200, s: 0.95 }, { name: "Medium", n: 150, s: 0.95 }, { name: "Small", n: size, s }];
  const K = L.length;
  const terms = [
    ["Voxel-wise loss (Dice + CE)", L.map((l) => l.n)],
    ["CAT term", L.map((l) => l.n / (l.n + 5))],
    ["MIL term", L.map((l) => 1 / (K * l.s))],
  ];
  const svg = $("#e-bars"); clear(svg);
  const [w] = vb(svg), x0 = 210, x1 = w - 150, colors = ["#c9c7c0", "#9b9890", "#e3a000"];
  terms.forEach(([name, v], i) => {
    const tot = v.reduce((a, b) => a + b, 0), cy = 30 + i * 66;
    T(svg, x0 - 12, cy + 18, name, { "text-anchor": "end", "font-size": 13, fill: C.text, "font-weight": i ? 600 : 400 });
    let acc = x0;
    v.forEach((val, j) => {
      const wd = (val / tot) * (x1 - x0);
      if (wd > 0.5) S("rect", { x: acc + (j ? 1 : 0), y: cy, width: Math.max(0.5, wd - (j ? 1 : 0)), height: 28, rx: 4, fill: colors[j] }, svg);
      if (j === 2) {
        const pct = (100 * val) / tot, lab = (pct < 0.1 ? "<0.1" : pct.toFixed(pct < 10 ? 1 : 0)) + "%";
        T(svg, x1 + 12, cy + 19, `small: ${lab}`, { "font-size": 13, "font-weight": 600, fill: C.text });
      }
      acc += wd;
    });
  });
  T(svg, x0, 18, "Share of the per-lesion influence →", { "font-size": 11, fill: C.text3 });
  const lg = S("g", {}, svg);
  ["Large lesion", "Medium lesion", "Small lesion"].forEach((n, j) => {
    S("rect", { x: x0 + j * 130, y: 232, width: 12, height: 12, rx: 3, fill: colors[j] }, lg);
    T(lg, x0 + j * 130 + 18, 242, n, { "font-size": 12 });
  });
}

function drawF() {
  const t = D3.t[+$("#f-t").value], s = D3.s[+$("#f-s").value], key = `${t}_${s}`;
  $("#f-t-v").textContent = t.toFixed(1); $("#f-s-v").textContent = s;
  const svg = $("#f-size"); clear(svg);
  const [w, h] = vb(svg), nb = D3.bins.length, x = (i) => 58 + (i * (w - 82)) / (nb - 1), y = lin(0, 1, h - 52, 14);
  yAxis(svg, y, [0, 0.25, 0.5, 0.75, 1], 58, w - 14, (v) => v.toFixed(2), "Share of lesions detected");
  D3.bins.forEach((b, i) => {
    T(svg, x(i), h - 34, b, { "text-anchor": "middle", "font-size": 11, fill: C.text3 });
    T(svg, x(i), h - 20, `n=${D3.nles[ds3][i]}`, { "text-anchor": "middle", "font-size": 9.5, fill: C.text3 });
  });
  T(svg, (x(0) + x(nb - 1)) / 2, h - 4, "Reference lesion size (voxels)", { "text-anchor": "middle", "font-size": 11.5 });
  S("rect", { x: x(0) - 14, y: 10, width: x(4) - x(0) + 28, height: h - 62, fill: "#e3a000", "fill-opacity": 0.07, rx: 6 }, svg);
  T(svg, x(0) - 8, 24, "small lesions (≤150)", { "font-size": 10.5, fill: "#9a6a00" });
  const order = ["DiceCE", "FocalTversky", "Tversky", "CCDiceCE", "CATMIL"];
  for (const m of order) {
    const v = D3.bysize[ds3][m][key], hl = m === "CATMIL";
    const d = v.map((val, i) => `${i ? "L" : "M"}${x(i)},${y(val)}`).join("");
    S("path", { d, fill: "none", stroke: C.model[m], "stroke-width": hl ? 3 : 2, "stroke-dasharray": m === "Tversky" ? "5 3" : m === "FocalTversky" ? "2 3" : "" }, svg);
    v.forEach((val, i) => {
      const c = S("circle", { cx: x(i), cy: y(val), r: hl ? 4.5 : 3.5, fill: C.model[m], stroke: "#fff", "stroke-width": 1.5 }, svg);
      const hit = S("circle", { cx: x(i), cy: y(val), r: 10, fill: "transparent" }, svg);
      hit.onmousemove = (ev) => showTip(`<b>${MODEL_NAME[m]}</b>${D3.bins[i]} voxels: ${(val * 100).toFixed(1)}% detected`, ev);
      hit.onmouseleave = hideTip;
    });
  }
  // table
  const rows = ["CATMIL", "CCDiceCE", "Tversky", "FocalTversky", "DiceCE"].map((m) => {
    const g = D3.grid[ds3][m][key];
    return `<tr class="${m === "CATMIL" ? "hl" : ""}"><td><span class="sw" style="background:${C.model[m]}"></span>${MODEL_NAME[m]}</td>
      <td>${fmt(g[1], 3)}</td><td>${fmt(g[2], 3)}</td><td>${fmt(g[3], 3)}</td><td>${g[4].toFixed(0)}</td></tr>`;
  }).join("");
  $("#f-table").innerHTML = `<tr><th>Loss</th><th>Small recall</th><th>Precision</th><th>F1</th><th>Pred.</th></tr>${rows}`;
  $("#f-legend").innerHTML = order.slice().reverse().map((m) => `<span><i class="line" style="background:${C.model[m]}"></i>${MODEL_NAME[m]}</span>`).join("");
}

function drawG() {
  const svg = $("#g-silent"); clear(svg);
  const [w, h] = vb(svg), nb = D3.bins.length, order = ["DiceCE", "FocalTversky", "Tversky", "CCDiceCE", "CATMIL"];
  const y = lin(0, 1, h - 46, 14), gw = (w - 80) / nb, bw = (gw - 18) / order.length;
  yAxis(svg, y, [0, 0.25, 0.5, 0.75, 1], 56, w - 10, (v) => (v * 100).toFixed(0) + "%", "No response");
  D3.bins.forEach((b, i) => {
    const gx = 66 + i * gw;
    order.forEach((m, j) => {
      const v = D3.silent[ds3][m][i]; if (v == null || isNaN(v)) return;
      const bx = gx + j * bw, top = y(v), base = y(0);
      const r = S("path", { d: `M${bx},${base}V${top + 3}q0,-3 3,-3h${bw - 8}q3,0 3,3V${base}z`, fill: C.model[m] }, svg);
      r.onmousemove = (ev) => showTip(`<b>${MODEL_NAME[m]}</b>${b} voxels: ${(v * 100).toFixed(1)}% of lesions get p &lt; 0.1`, ev);
      r.onmouseleave = hideTip;
    });
    T(svg, gx + (gw - 18) / 2, h - 28, b, { "text-anchor": "middle", "font-size": 11, fill: C.text3 });
  });
  T(svg, w / 2, h - 8, "Reference lesion size (voxels)", { "text-anchor": "middle", "font-size": 11.5 });
  const lg = S("g", {}, svg);
  order.forEach((m, j) => {
    S("rect", { x: w - 560 + j * 110, y: 6, width: 10, height: 10, rx: 2, fill: C.model[m] }, lg);
    T(lg, w - 560 + j * 110 + 15, 15, MODEL_NAME[m].split(" ")[0], { "font-size": 11.5 });
  });
}

function initCh3() {
  ["#e-size", "#e-s"].forEach((s) => ($(s).oninput = drawE));
  ["#f-t", "#f-s"].forEach((s) => ($(s).oninput = drawF));
  document.querySelectorAll("#f-ds button").forEach((b) => (b.onclick = () => {
    ds3 = b.dataset.v; setSeg($("#f-ds"), ds3); drawF(); drawG();
  }));
  drawE(); drawF(); drawG();
}

/* ================================================================ CHAPTER 4 */
let D4;
function drawH() {
  const ri = +$("#h-r").value, r = ri / 10;
  $("#h-r-v").textContent = r.toFixed(1);
  const models = D4.models;
  const at = (k) => models.map((m) => D4.sweep[m][ri][k]);
  const series = (k) => D4.sweep[models[0]].map((_, i) => {
    const v = models.map((m) => D4.sweep[m][i][k]);
    return [D4.sweep[models[0]][i][0], v.reduce((a, b) => a + b) / v.length, Math.min(...v), Math.max(...v)];
  });
  const panel = (svg, k, lo, hi, f, unit) => {
    clear(svg);
    const [w, h] = vb(svg), x = lin(0, 1, 52, w - 16), y = lin(lo, hi, h - 40, 14);
    const ticks = [lo, lo + (hi - lo) / 2, hi];
    yAxis(svg, y, ticks, 52, w - 16, f);
    xAxis(svg, x, [0, 0.25, 0.5, 0.75, 1], h - 40, (v) => v.toFixed(2), "r = probability of losing a positive indicator");
    const s = series(k);
    S("path", { d: s.map((p, i) => `${i ? "L" : "M"}${x(p[0])},${y(p[3])}`).join("") + s.slice().reverse().map((p) => `L${x(p[0])},${y(p[2])}`).join("") + "Z",
      fill: "#257de0", "fill-opacity": 0.13 }, svg);
    S("path", { d: s.map((p, i) => `${i ? "L" : "M"}${x(p[0])},${y(p[1])}`).join(""), fill: "none", stroke: "#257de0", "stroke-width": 2.2 }, svg);
    // measured miss rates (MSLesSeg)
    [["MSLesSeg/DiceCE", "DiceCE"], ["MSLesSeg/CATMIL", "CATMIL"]].forEach(([key, lab], j) => {
      const v = models.map((m) => D4.measured[m][key]), rr = v[0][0], mv = v.reduce((a, b) => a + b[k === 1 ? 1 : 2], 0) / v.length;
      const c = S("circle", { cx: x(rr), cy: y(mv), r: 5.5, fill: lab === "CATMIL" ? "#e3a000" : "#404040", stroke: "#fff", "stroke-width": 1.5 }, svg);
      c.onmousemove = (ev) => showTip(`<b>${lab} miss rate on MSLesSeg</b>r = ${rr.toFixed(3)} → ${f(mv)}${unit} (mean of 6 models)`, ev);
      c.onmouseleave = hideTip;
    });
    const cx = x(r), mv = at(k).reduce((a, b) => a + b) / models.length, lo2 = Math.min(...at(k)), hi2 = Math.max(...at(k));
    S("line", { x1: cx, x2: cx, y1: 10, y2: h - 40, stroke: "#222", "stroke-width": 1, "stroke-dasharray": "3 3" }, svg);
    S("circle", { cx, cy: y(mv), r: 6, fill: "#257de0", stroke: "#111", "stroke-width": 1.5 }, svg);
    T(svg, cx + (r > 0.6 ? -8 : 8), 26, `${f(mv)}${unit}  (${f(lo2)}–${f(hi2)})`, { "text-anchor": r > 0.6 ? "end" : "start", "font-size": 12.5, "font-weight": 600, fill: C.text });
  };
  panel($("#h-auc"), 1, 0.82, 0.91, (v) => v.toFixed(3), "");
  panel($("#h-miss"), 2, 0, 0.36, (v) => (v * 100).toFixed(0), "%");
}
function initCh4() { $("#h-r").oninput = drawH; drawH(); }

/* ================================================================ boot */
function tocSpy() {
  const links = [...document.querySelectorAll("nav.toc a")];
  const secs = links.map((a) => document.querySelector(a.getAttribute("href"))).filter(Boolean);
  addEventListener("scroll", () => {
    let i = 0; secs.forEach((s, j) => { if (s.getBoundingClientRect().top < 120) i = j; });
    links.forEach((a, j) => a.classList.toggle("on", j === i));
  }, { passive: true });
}

addEventListener("DOMContentLoaded", async () => {
  tocSpy();
  const get = (f) => fetch(`static/data/${f}`).then((r) => r.json());
  [D1, R1, D3, D4] = await Promise.all([get("ch1.json"), get("ch1_removal.json"), get("ch3.json"), get("ch4.json")]);
  // shareable views: ?rep=brainiac&mode=lodo&ds=MS-60&meth=LEACE
  const q = new URLSearchParams(location.search);
  if (D1.reps[q.get("rep")]) state.rep = q.get("rep");
  if (["seq", "ds", "lodo"].includes(q.get("mode"))) state.mode = q.get("mode");
  if (D1.datasets.includes(q.get("ds"))) state.ds = q.get("ds");
  if (D1.methods.includes(q.get("meth"))) state.meth = q.get("meth");
  initCh1(); initCh3(); initCh4();
  setSeg($("#a-mode"), state.mode);
  $("#a-lodo-ctl").style.display = $("#a-meth-ctl").style.display = state.mode === "lodo" ? "" : "none";
  drawA();
  const render = () => window.renderMathInElement && renderMathInElement(document.body, {
    delimiters: [{ left: "$$", right: "$$", display: true }, { left: "\\(", right: "\\)", display: false }],
  });
  if (window.renderMathInElement) render(); else addEventListener("load", render);
});
