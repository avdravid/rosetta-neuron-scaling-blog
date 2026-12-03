/**
 * matching-explainer: how Rosetta Neurons are found, as one continuous
 * three-beat animation on a single SVG stage.
 *
 *   1. Align:     two tokenizations of one sentence; shared byte boundaries
 *                 drop in as dotted rules; tokens fuse into aligned spans.
 *   2. Correlate: a real Rosetta pair's activations on a real context, pooled
 *                 onto aligned spans, drawn as two traces; the pair's recorded
 *                 Pearson r.
 *   3. Match:     an ILLUSTRATIVE correlation matrix; row-best and column-best
 *                 lines converge on mutual nearest neighbours; one non-mutual
 *                 pair fails.
 *
 * DATA SOURCES
 *  - Step 1 token lists: paper_facts.md, "Method (Sec 3, App B)", Fig 23 example
 *    (camera-ready). Model A / Model B / aligned spans copied verbatim below; the
 *    aligned spans are also recomputed here and checked against the paper list.
 *  - Step 2: static/rosetta/data/examples_language.json,
 *      neurons[id = "pythia-6.9b_L27_U826"] (paper Fig 12d, "Assumptions in
 *      mathematical proofs"), contexts[rank = 0] (in_paper_figure, #1 in Fig 12d).
 *      Per-token activations of Pythia-6.9B L27/U826 (anchor) and Qwen2.5-7B
 *      L26/U5796 (partner) are mean-pooled here onto shared byte spans, as in
 *      the paper's method. The r shown is partners[Qwen2.5-7B].correlation
 *      (0.5664), the Pearson correlation the pipeline recorded over the ~10M
 *      Pile validation tokens (paper_facts.md: "language ~10M tokens"). It is
 *      read from the file, never computed from the 16 spans drawn.
 *  - Step 3: the 5 x 5 matrix is ILLUSTRATIVE (made-up values chosen to show
 *      the rule); the figure and caption label it so.
 *  - sim(u,v) formula: paper_facts.md, "Method".
 */
import * as V from "../viz-theme.js";

export const css = true;

// ---- Step 1: paper Fig 23 (camera-ready), verbatim -------------------------
const FIG23 = {
  A: ["Sad", "io", " M", "ane", "'s", " goal", " settled", " this", " season", "'s", " first", " Mer", "seys", "ide", " der", "by"],
  B: ["S", "adio", " Mane", "'s", " goal", " settled", " this", " season", "'s", " first", " Mer", "seys", "ide", " derby"],
  spans: ["Sadio", " Mane", "'s", " goal", " settled", " this", " season", "'s", " first", " Mer", "seys", "ide", " derby"],
};

// ---- Step 2: one real Rosetta pair ----------------------------------------
const PAIR = { neuron: "pythia-6.9b_L27_U826", partner: "Qwen/Qwen2.5-7B", rank: 0, focus: " Suppose" };

// ---- Step 3: ILLUSTRATIVE correlations (not data) --------------------------
const MAT = [
  [0.12, 0.71, 0.05, 0.18, 0.09],
  [0.08, 0.15, 0.22, 0.66, 0.30],
  [0.20, 0.48, 0.11, 0.06, 0.14],
  [0.83, 0.10, 0.27, 0.04, 0.12],
  [0.05, 0.09, 0.19, 0.13, 0.16],
];
const FAIL_ROW = 2;   // A3: its best is B2, but B2's best is A1

const NS = "http://www.w3.org/2000/svg";
const { seg, smoothstep: sm, easeOutCubic: eo, easeOutQuad: eq, clamp01 } = V;
const lerp = (a, b, t) => a + (b - a) * t;
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const argmax = (v) => v.reduce((bi, x, i) => (x > v[bi] ? i : bi), 0);

// Step ends on the timeline T: step k is fully built at T = k.
const T_INTRO = 0.1;          // rows already visible before autoplay starts
const MS_PER_UNIT = 4200;     // forward playback, one step
const MS_BACK = 1100;         // rewinding one step
const HOLD_MS = [0, 2600, 3200];

// ============================================================================
// Alignment (byte spans): shared boundaries of both tokenizations
// ============================================================================
function place(tokens, offset) {
  let c = offset;
  return tokens.map((d) => {
    const s = c; c += d.t.length;
    return { s, e: c, t: d.t, a: d.a };
  });
}

/** Offset of B's text inside A's coordinates with the longest exact overlap. */
function overlapOffset(tA, tB) {
  let best = null;
  for (let o = -tB.length + 1; o < tA.length; o++) {
    const lo = Math.max(0, o), hi = Math.min(tA.length, o + tB.length);
    if (hi - lo <= (best ? best.len : 0)) continue;
    if (tA.slice(lo, hi) === tB.slice(lo - o, hi - o)) best = { o, len: hi - lo };
  }
  return best;
}

function align(tokA, tokB) {
  const tA = tokA.map((d) => d.t).join(""), tB = tokB.map((d) => d.t).join("");
  const ov = overlapOffset(tA, tB);
  if (!ov) throw new Error("matching-explainer: token streams do not overlap");
  const A = place(tokA, 0), B = place(tokB, ov.o);
  const bA = new Set(A.flatMap((d) => [d.s, d.e])), bB = new Set(B.flatMap((d) => [d.s, d.e]));
  const lo = Math.max(A[0].s, B[0].s), hi = Math.min(A[A.length - 1].e, B[B.length - 1].e);
  const shared = [...bA].filter((b) => bB.has(b) && b >= lo && b <= hi).sort((x, y) => x - y);
  const S = shared[0], E = shared[shared.length - 1];
  const keepA = A.filter((d) => d.s >= S && d.e <= E), keepB = B.filter((d) => d.s >= S && d.e <= E);
  const spans = [];
  for (let i = 0; i + 1 < shared.length; i++) {
    const s = shared[i], e = shared[i + 1];
    const inA = keepA.filter((d) => d.s < e && d.e > s), inB = keepB.filter((d) => d.s < e && d.e > s);
    spans.push({
      i, s, e, t: tA.slice(s, e),
      a: inA.every((d) => d.a != null) ? mean(inA.map((d) => d.a)) : null,
      b: inB.every((d) => d.a != null) ? mean(inB.map((d) => d.a)) : null,
      split: inA.length > 1 || inB.length > 1,
    });
  }
  return { A: keepA, B: keepB, spans, text: tA };
}

/** Sub-alignment covering spans [i0, i1). */
function sliceAlign(al, i0, i1) {
  const S = al.spans[i0].s, E = al.spans[i1 - 1].e;
  return {
    A: al.A.filter((d) => d.s >= S && d.e <= E),
    B: al.B.filter((d) => d.s >= S && d.e <= E),
    spans: al.spans.slice(i0, i1),
    S, E,
  };
}

// ============================================================================
// Geometry of a token block (chips on a shared character axis)
// ============================================================================
function lineGeom(line, M) {
  const { cw, pad, gap } = M;
  const sep = 2 * pad + gap;
  const S = line.spans[0].s, E = line.spans[line.spans.length - 1].e;
  const union = [...new Set([...line.A, ...line.B, ...line.spans].flatMap((d) => [d.s, d.e]))]
    .filter((b) => b > S && b <= E).sort((x, y) => x - y);
  const before = (c) => union.filter((b) => b <= c).length;   // union boundaries in (S, c]
  const P = (c) => pad + (c - S) * cw + sep * before(c);
  const chip = (d) => ({ x: P(d.s) - pad, w: (P(d.e) - sep + pad) - (P(d.s) - pad), t: d.t });
  const width = P(E) - sep + 2 * pad;
  const rules = line.spans.map((d) => d.s).concat([E])
    .map((b) => (b === S ? -gap / 2 : P(b) - sep / 2));
  return {
    width,
    A: line.A.map((d) => ({ ...chip(d), split: false })),
    B: line.B.map((d) => ({ ...chip(d), split: false })),
    spans: line.spans.map((d) => ({ ...chip(d), d, cx: chip(d).x + chip(d).w / 2 })),
    rules,
  };
}

/** Greedy wrap at shared boundaries, then balanced: the narrowest width that
 *  still needs no more lines than the greedy fit (no short orphan line). */
function wrapLines(al, avail, M) {
  const greedy = (limit) => {
    const lines = [];
    let i0 = 0;
    while (i0 < al.spans.length) {
      let i1 = i0 + 1;
      while (i1 < al.spans.length && lineGeom(sliceAlign(al, i0, i1 + 1), M).width <= limit) i1++;
      lines.push(sliceAlign(al, i0, i1));
      i0 = i1;
    }
    return lines;
  };
  const best = greedy(avail);
  if (best.length < 2) return best;
  let lo = 0, hi = avail;
  for (let it = 0; it < 18; it++) {
    const mid = (lo + hi) / 2;
    if (greedy(mid).length <= best.length) hi = mid; else lo = mid;
  }
  return greedy(hi);
}

/** Widest window of spans around `focus` that fits in `avail`. */
function windowAround(al, focusIdx, avail, M) {
  let i0 = focusIdx, i1 = focusIdx + 1;
  for (let grew = true; grew;) {
    grew = false;
    if (i1 < al.spans.length && lineGeom(sliceAlign(al, i0, i1 + 1), M).width <= avail) { i1++; grew = true; }
    if (i0 > 0 && lineGeom(sliceAlign(al, i0 - 1, i1), M).width <= avail) { i0--; grew = true; }
  }
  return sliceAlign(al, i0, i1);
}

// ============================================================================
// Tiny SVG helpers (plain DOM: hundreds of attribute writes per frame)
// ============================================================================
function el(parent, tag, attrs = {}, cls) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (cls) n.setAttribute("class", cls);
  parent.appendChild(n);
  return n;
}
const setA = (n, k, v) => n.setAttribute(k, v);
const fx = (v) => (Math.round(v * 100) / 100);

/** Token text with spaces shown as a light middle dot (same advance in mono). */
function chipText(textEl, str) {
  const parts = str.replace(/\n/g, "↵").match(/( +|[^ ]+)/g) || [];
  for (const p of parts) {
    const ts = el(textEl, "tspan", {}, p[0] === " " ? "me-sp" : null);
    ts.textContent = p[0] === " " ? "·".repeat(p.length) : p;
  }
}

/** A chip: <g> translated to (x, y); box w x h. kind: quiet | strong. */
function makeChip(parent, c, y, h, kind) {
  const g = el(parent, "g", { transform: `translate(${fx(c.x)},${fx(y)})` }, `me-chip me-chip--${kind}`);
  if (kind === "strong") el(g, "rect", { x: 0.6, y: 1.3, width: fx(c.w), height: h, rx: 5 }, "me-chip-shadow");
  el(g, "rect", { x: 0, y: 0, width: fx(c.w), height: h, rx: 5 }, "me-chip-box");
  const t = el(g, "text", { x: fx(c.w / 2), y: h / 2, dy: "0.36em", "text-anchor": "middle" }, "me-chip-text");
  chipText(t, c.t);
  return { g, x: c.x, y, w: c.w, h };
}

// ============================================================================
// Mount
// ============================================================================
export default async function mount(stage, ctx) {
  const [d3, ex] = await Promise.all([ctx.d3(), ctx.data("examples_language.json"), V.fontsReady()]);

  // ---- data --------------------------------------------------------------
  const fig23 = align(FIG23.A.map((t) => ({ t, a: null })), FIG23.B.map((t) => ({ t, a: null })));
  const got = fig23.spans.map((d) => d.t);
  if (got.join("|") !== FIG23.spans.join("|")) {
    console.warn("[matching-explainer] recomputed Fig 23 spans differ from the paper list:", got);
  }

  const neuron = ex.neurons.find((n) => n.id === PAIR.neuron);
  const partner = neuron.partners.find((p) => p.model === PAIR.partner);
  const context = neuron.contexts.find((c) => c.rank === PAIR.rank);
  const mA = context.models.find((m) => m.model === neuron.anchor.model);
  const mB = context.models.find((m) => m.model === PAIR.partner);
  const real = align(mA.tokens, mB.tokens);
  const focusIdx = Math.max(0, real.spans.findIndex((d) => d.t === PAIR.focus));
  const R = partner.correlation;   // recorded, ~10M tokens
  const nameA = neuron.anchor.display, nameB = partner.display;
  const idA = `L${neuron.anchor.layer}/U${neuron.anchor.unit}`, idB = `L${partner.layer}/U${partner.unit}`;

  // matrix logic (illustrative values)
  const rowBest = MAT.map((r) => argmax(r));
  const colBest = MAT[0].map((_, j) => argmax(MAT.map((r) => r[j])));
  const mutual = rowBest.map((j, i) => colBest[j] === i);

  // ---- DOM shell -----------------------------------------------------------
  const root = d3.select(stage).classed("me-root", true);
  root.attr("tabindex", null);

  const controls = root.append("div").attr("class", "viz-controls me-controls");
  const segEl = controls.append("div").attr("class", "viz-seg me-seg").attr("role", "group").attr("aria-label", "Step");
  const STEP_NAMES = ["Align", "Correlate", "Match"];
  const stepBtns = STEP_NAMES.map((n, i) => segEl.append("button").attr("type", "button")
    .attr("aria-pressed", "false").attr("data-step", i + 1)
    .html(`<span class="me-num">${i + 1}</span> ${n}`));
  const nav = controls.append("div").attr("class", "me-nav");
  const prevBtn = nav.append("button").attr("type", "button").attr("class", "viz-btn me-icon")
    .attr("aria-label", "Previous step").html(`<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
  const nextBtn = nav.append("button").attr("type", "button").attr("class", "viz-btn me-icon me-next")
    .attr("aria-label", "Next step");

  const svgSel = root.append("svg").attr("class", "me-svg").attr("role", "img");
  const svg = svgSel.node();

  const notes = root.append("div").attr("class", "me-notes").attr("aria-live", "polite");
  const chip = (s, cls = "") => `<span class="viz-chip viz-chip--quiet ${cls}">${s}</span>`;
  const NOTE_HTML = [
    `<p><b>Align.</b> Two tokenizers cut the same text differently. We keep only the byte boundaries both share (dotted), which gives spans that exist in both models; a model's activation on a span is the mean over its tokens inside it.</p>`,
    `<p><b>Correlate.</b> On aligned spans, <span class="me-mname--a">${nameA}</span> ${chip(idA)} and <span class="me-mname--b">${nameB}</span> ${chip(idB)} rise and fall together. Over about 10M aligned Pile tokens their Pearson correlation is <span class="me-r">r&nbsp;=&nbsp;${R.toFixed(2)}</span>:</p><div class="me-eq"></div>`,
    `<p><b>Match.</b> Score every pair of neurons, then keep a pair only if each neuron is the other's best match: mutual nearest neighbors. A3's best match is B2, but B2's is A1, so A3 stays unmatched. <span class="me-illus">Values illustrative.</span></p>`,
  ];
  const notePanels = NOTE_HTML.map((h, i) => notes.append("div").attr("class", "me-note").attr("data-step", i + 1).html(h));
  ctx.tex(notePanels[1].select(".me-eq").node(),
    String.raw`\mathrm{sim}(u,v)=\frac{1}{N}\sum_{i,t}\frac{m^{u}_{t}(x_i)-\mu_u}{\sigma_u}\cdot\frac{m^{v}_{t}(x_i)-\mu_v}{\sigma_v}`,
    { display: true });

  // ---- state -------------------------------------------------------------
  let T = ctx.static ? clampStep(+ctx.opts.step || 1) : (ctx.reducedMotion ? 1 : T_INTRO);
  let target = Math.max(1, Math.ceil(T));
  let raf = 0, holdTimer = 0, autoplaying = false;
  let S = null;   // scene: geometry + element handles, rebuilt by render()

  function clampStep(k) { return Math.max(1, Math.min(3, Math.round(k))); }

  // ==========================================================================
  // Build the scene for the current width
  // ==========================================================================
  function render() {
    const W = Math.max(300, ctx.width());
    const narrow = W < 560;
    const M = { cw: measureCw(), pad: 4.5, gap: narrow ? 4 : 5 };
    const CH = 22, DY = 34, BAND = 2 * DY + CH, BAND_GAP = 22;
    const G = narrow ? 34 : 86;          // left gutter: row names, y ticks
    const avail = W - G - 4;

    // --- Step 1 layout
    const lines1 = wrapLines(fig23, avail, M).map((l) => lineGeom(l, M));
    const h1 = lines1.length * BAND + (lines1.length - 1) * BAND_GAP;

    // --- Step 2 layout
    const showRows2 = !narrow;
    const nameRoom = 96;
    // narrow: aligned row only (no per-model rows), so no union gaps to reserve
    const strip = (l) => (showRows2 ? l : { ...l, A: [], B: [] });
    const realFit = showRows2 ? real : { ...real, A: [], B: [] };
    let line2 = lineGeom(strip(sliceAlign(realFit, 0, real.spans.length)), M);
    if (line2.width > avail) line2 = lineGeom(strip(windowAround(realFit, focusIdx, avail, M)), M);
    const namesAtEnd = !narrow && G + line2.width + nameRoom <= W;
    const HEAD = namesAtEnd ? 30 : 54, GAP2 = 16;
    const block2 = showRows2 ? BAND : CH;
    let PH = narrow ? 150 : 168;

    // --- Step 3 layout
    const cs = narrow ? 40 : 44;
    const h3 = 44 + 5 * cs;

    // the plot takes up spare height (e.g. when step 1 wraps onto several lines)
    PH += Math.max(0, Math.min(60, Math.max(h1, h3) - (HEAD + PH + GAP2 + block2)));
    const h2 = HEAD + PH + GAP2 + block2;

    // each step gets its own height (content + margin); apply() eases the SVG
    // height between them, so step 1 is compact instead of floating in the
    // reserve of the tallest step.
    const PADV = 32;
    const H1 = Math.round(h1 + PADV), H2 = Math.round(h2 + PADV), H3 = Math.round(h3 + PADV);
    svgSel.attr("width", W);
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    // ======================= Step 1 ========================================
    const g1 = el(svg, "g", {}, "me-g1");
    const y1 = (H1 - h1) / 2;
    const s1 = { g: g1, rowsA: [], rowsB: [], ghostsA: [], ghostsB: [], spans: [], rules: [], labels: [] };
    const rulesG1 = el(g1, "g", {}, "me-rules");
    const rowsG1 = el(g1, "g");
    const ghostG1 = el(g1, "g");
    const spanG1 = el(g1, "g");
    let spanCount = 0;
    lines1.forEach((L, li) => {
      const yA = y1 + li * (BAND + BAND_GAP), yM = yA + DY, yB = yA + 2 * DY;
      L.rules.forEach((rx) => {
        const ln = el(rulesG1, "line", { x1: G + rx, x2: G + rx, y1: yA - 5, y2: yA - 5 }, "me-rule");
        s1.rules.push({ n: ln, top: yA - 5, bot: yB + CH + 5 });
      });
      const off = (c) => ({ ...c, x: c.x + G });
      L.A.forEach((c) => s1.rowsA.push(makeChip(rowsG1, off(c), yA, CH, "quiet")));
      L.B.forEach((c) => s1.rowsB.push(makeChip(rowsG1, off(c), yB, CH, "quiet")));
      // ghosts: copies that travel to the middle row, grouped by span index
      const spanIdx = (c0) => L.spans.findIndex((sp) => c0.x >= sp.x - 0.5 && c0.x + c0.w <= sp.x + sp.w + 0.5);
      L.A.forEach((c) => s1.ghostsA.push({ ...makeChip(ghostG1, off(c), yA, CH, "quiet"), from: yA, to: yM, k: spanCount + spanIdx(c) }));
      L.B.forEach((c) => s1.ghostsB.push({ ...makeChip(ghostG1, off(c), yB, CH, "quiet"), from: yB, to: yM, k: spanCount + spanIdx(c) }));
      L.spans.forEach((c, j) => s1.spans.push({ ...makeChip(spanG1, off(c), yM, CH, "strong"), k: spanCount + j }));
      spanCount += L.spans.length;
      if (li === 0) {
        const lx = G - (narrow ? 9 : 14);
        const names = narrow ? ["A", "", "B"] : ["Model A", "Aligned", "Model B"];
        names.forEach((nm, r) => {
          if (!nm) return;
          const t = el(g1, "text", { x: lx, y: yA + r * DY + CH / 2, dy: "0.36em", "text-anchor": "end" },
            `me-rowname${r === 1 ? " me-rowname--mid" : ""}`);
          t.textContent = nm;
          s1.labels.push({ n: t, r });
        });
      }
    });
    s1.nSpans = spanCount;
    s1.nRules = s1.rules.length;

    // ======================= Step 2 ========================================
    const g2 = el(svg, "g", {}, "me-g2");
    const y2 = (H2 - h2) / 2;
    const fieldT = y2 + HEAD, fieldB = fieldT + PH;
    const blockY = fieldB + GAP2;
    const xs = line2.spans.map((c) => G + c.cx);
    const fieldL = G + line2.spans[0].x - 8;
    const fieldR = G + line2.spans[line2.spans.length - 1].x + line2.spans[line2.spans.length - 1].w + 8;
    const vals = line2.spans.flatMap((c) => [c.d.a, c.d.b]);
    const yMax = Math.max(...real.spans.flatMap((d) => [d.a, d.b]));
    const y = d3.scaleLinear().domain([Math.min(-1.6, d3.min(vals) - 0.8), yMax * 1.06]).range([fieldB, fieldT]);
    const s2 = { g: g2, rowsA: [], rowsB: [], ghostsA: [], ghostsB: [], spans: [], rules: [], labels: [] };
    // plot frame
    const plotG = el(g2, "g", {}, "me-plot");
    el(plotG, "rect", { x: fieldL, y: fieldT, width: fieldR - fieldL, height: PH }, "viz-field");
    const ticks = y.ticks(narrow ? 3 : 4).filter((v) => v >= 0);
    ticks.forEach((v) => {
      if (v > 0) el(plotG, "line", { x1: fieldL, x2: fieldR, y1: fx(y(v)), y2: fx(y(v)) }, "me-grid");
      const t = el(plotG, "text", { x: fieldL - 7, y: y(v), dy: "0.34em", "text-anchor": "end" }, "me-tick");
      t.textContent = d3.format("~g")(v);
    });
    el(plotG, "line", { x1: fieldL, x2: fieldL, y1: fieldT, y2: fieldB }, "me-spine");
    el(plotG, "line", { x1: fieldL, x2: fieldR, y1: fieldB, y2: fieldB }, "me-spine");
    xs.forEach((x) => el(plotG, "line", { x1: x, x2: x, y1: fieldB, y2: fieldB + 4 }, "me-xtick"));
    const yl = el(plotG, "text", { x: fieldL, y: fieldT - 9, "text-anchor": "start" }, "me-axislabel");
    yl.textContent = "Activation";
    // r readout (recorded correlation over ~10M tokens)
    const rG = el(g2, "g", {}, "me-rG");
    const rText = el(rG, "text", { x: fieldR, y: fieldT - 9, "text-anchor": "end" }, "me-rval");
    const rt1 = el(rText, "tspan", {}, "me-rnote"); rt1.textContent = narrow ? "Pearson  " : "Pearson over 10M tokens  ";
    const rt2 = el(rText, "tspan", {}); rt2.textContent = `r = ${R.toFixed(2)}`;
    // traces
    // straight segments: one value per aligned span, no interpolated values between spans
    const lineGen = d3.line().x((d) => d[0]).y((d) => d[1]).curve(d3.curveLinear);
    const ptsA = line2.spans.map((c, i) => [xs[i], y(c.d.a)]), ptsB = line2.spans.map((c, i) => [xs[i], y(c.d.b)]);
    const trG = el(g2, "g", {}, "me-traces");
    const clipId = ctx.uid("clip");
    const defs = el(svg, "defs");
    const clip = el(defs, "clipPath", { id: clipId });
    const clipRect = el(clip, "rect", { x: fieldL - 10, y: fieldT - 20, width: 0, height: PH + 40 });
    const pB = el(trG, "path", { d: lineGen(ptsB), "clip-path": `url(#${clipId})` }, "me-trace me-trace--b");
    const pA = el(trG, "path", { d: lineGen(ptsA), "clip-path": `url(#${clipId})` }, "me-trace me-trace--a");
    const dotsB = ptsB.map((p, i) => el(trG, "circle", { cx: p[0], cy: p[1], r: 3.6 }, "me-dot me-dot--b"));
    const dotsA = ptsA.map((p, i) => el(trG, "circle", { cx: p[0], cy: p[1], r: 4 }, "me-dot me-dot--a"));
    line2.spans.forEach((c, i) => {
      const tt = el(dotsA[i], "title"); tt.textContent = `${nameA} on "${c.t}": ${c.d.a.toFixed(2)}`;
      const tb = el(dotsB[i], "title"); tb.textContent = `${nameB} on "${c.t}": ${c.d.b.toFixed(2)}`;
    });
    // names
    const nmG = el(g2, "g", {}, "me-names");
    // key glyph: a short line sample through the model's marker, so each name
    // matches its trace by colour and by filled / hollow point.
    const keyGlyph = (k, x, yy) => {
      el(nmG, "line", { x1: x, x2: x + 18, y1: yy, y2: yy }, `me-key-line me-key-line--${k}`);
      el(nmG, "circle", { cx: x + 9, cy: yy, r: k === "a" ? 4 : 3.6 }, `me-dot me-dot--${k}`);
    };
    if (namesAtEnd) {
      const last = ptsA.length - 1;
      // the two traces end close together: keep the names 20px apart, ordered by end value
      const items = V.spreadLabels([{ y: ptsA[last][1], k: "a" }, { y: ptsB[last][1] + 1e-3, k: "b" }], 20, fieldT + 8, fieldB - 8);
      items.forEach((it) => {
        keyGlyph(it.k, fieldR + 6, it.yLabel);
        const t = el(nmG, "text", { x: fieldR + 30, y: it.yLabel, dy: "0.34em" }, `me-name me-name--${it.k}`);
        t.textContent = it.k === "a" ? nameA : nameB;
      });
    } else {
      // stacked key above the plot (narrow): marker + name
      [["a", nameA], ["b", nameB]].forEach(([k, nm], i) => {
        const yy = y2 + 8 + i * 0;
        const xx = fieldL + (i === 0 ? 0 : Math.min(160, (fieldR - fieldL) / 2));
        keyGlyph(k, xx, yy);
        const t = el(nmG, "text", { x: xx + 24, y: yy, dy: "0.34em" }, `me-name me-name--${k}`);
        t.textContent = nm;
      });
    }
    // token block under the plot
    const rulesG2 = el(g2, "g", {}, "me-rules");
    const rowsG2 = el(g2, "g"), ghostG2 = el(g2, "g"), spanG2 = el(g2, "g");
    const off2 = (c) => ({ ...c, x: c.x + G });
    const yA2 = blockY, yM2 = showRows2 ? blockY + DY : blockY, yB2 = blockY + 2 * DY;
    if (showRows2) {
      line2.rules.forEach((rx) => {
        const ln = el(rulesG2, "line", { x1: G + rx, x2: G + rx, y1: yA2 - 5, y2: yA2 - 5 }, "me-rule");
        s2.rules.push({ n: ln, top: yA2 - 5, bot: yB2 + CH + 5 });
      });
      const spanIdx = (c0) => line2.spans.findIndex((sp) => c0.x >= sp.x - 0.5 && c0.x + c0.w <= sp.x + sp.w + 0.5);
      line2.A.forEach((c) => s2.rowsA.push(makeChip(rowsG2, off2(c), yA2, CH, "quiet")));
      line2.B.forEach((c) => s2.rowsB.push(makeChip(rowsG2, off2(c), yB2, CH, "quiet")));
      line2.A.forEach((c) => s2.ghostsA.push({ ...makeChip(ghostG2, off2(c), yA2, CH, "quiet"), from: yA2, to: yM2, k: spanIdx(c) }));
      line2.B.forEach((c) => s2.ghostsB.push({ ...makeChip(ghostG2, off2(c), yB2, CH, "quiet"), from: yB2, to: yM2, k: spanIdx(c) }));
      [[nameA, yA2], [nameB, yB2]].forEach(([nm, yy], r) => {
        const t = el(g2, "text", { x: G - 14, y: yy + CH / 2, dy: "0.36em", "text-anchor": "end" }, "me-rowname");
        t.textContent = nm.replace(/-[\d.]+B$/, "");
        s2.labels.push({ n: t, r: r * 2 });
      });
    }
    line2.spans.forEach((c, j) => s2.spans.push({ ...makeChip(spanG2, off2(c), yM2, CH, "strong"), k: j }));
    s2.nSpans = line2.spans.length;
    s2.nRules = s2.rules.length;
    Object.assign(s2, { plotG, rG, nmG, pA, pB, dotsA, dotsB, xs, clipRect, fieldL, fieldR, showRows2 });

    // ======================= Step 3 ========================================
    const g3 = el(svg, "g", {}, "me-g3");
    const noteW = narrow ? 70 : 104, leftW = narrow ? 44 : 64;
    const gw = leftW + 5 * cs + noteW;
    const x3 = Math.round((W - gw) / 2) + leftW, y3 = Math.round((H3 - h3) / 2) + 44;
    const s3 = { g: g3, cells: [], rowLines: [], colLines: [], notes: [], rowLabels: [], colLabels: [], axis: [] };
    const tk = ctx.tokens({ lo: ["--viz-rule", "#e5e5e5"], hi: ["--viz-null", "#a1a1a1"] });
    const ramp = d3.interpolateRgb(tk.lo, tk.hi);
    const vmax = d3.max(MAT.flat());
    const ax1 = el(g3, "text", { x: x3 + 2.5 * cs, y: y3 - 32, "text-anchor": "middle" }, "me-axislabel");
    ax1.textContent = "Model B Neurons";
    const ax2 = el(g3, "text", { transform: `translate(${x3 - (narrow ? 40 : 50)},${y3 + 2.5 * cs}) rotate(-90)`, "text-anchor": "middle" }, "me-axislabel");
    ax2.textContent = "Model A Neurons";
    s3.axis.push(ax1, ax2);
    const cellG = el(g3, "g");
    MAT.forEach((row, i) => row.forEach((v, j) => {
      const cx = x3 + j * cs + cs / 2, cy = y3 + i * cs + cs / 2;
      const g = el(cellG, "g", { transform: `translate(${cx},${cy})` });
      const r = el(g, "rect", { x: -cs / 2 + 1.5, y: -cs / 2 + 1.5, width: cs - 3, height: cs - 3, rx: 3, fill: ramp(v / vmax) }, "me-cell");
      const isMut = mutual[i] && rowBest[i] === j;
      const hit = el(g, "rect", { x: -cs / 2 + 1.5, y: -cs / 2 + 1.5, width: cs - 3, height: cs - 3, rx: 3 }, `me-cell-hit${isMut ? " is-ok" : ""}`);
      const tt = el(r, "title"); tt.textContent = `A${i + 1} · B${j + 1}: ${v.toFixed(2)} (illustrative)`;
      s3.cells.push({ g, hit, i, j, cx, cy, mutual: mutual[i] && rowBest[i] === j });
    }));
    const lineG = el(g3, "g");
    MAT.forEach((_, i) => {
      const j = rowBest[i];
      const x0 = x3 - (narrow ? 14 : 18), cy = y3 + i * cs + cs / 2, cx = x3 + j * cs + cs / 2;
      const base = el(lineG, "line", { x1: x0, x2: x0, y1: cy, y2: cy }, "me-mline");
      const over = el(lineG, "line", { x1: x0, x2: cx, y1: cy, y2: cy },
        `me-mline me-mline--${mutual[i] ? "ok" : i === FAIL_ROW ? "fail" : "dim"}`);
      s3.rowLines.push({ base, over, x0, x1: cx, y: cy, i, ok: mutual[i] });
    });
    MAT[0].forEach((_, j) => {
      const i = colBest[j];
      const y0 = y3 - 13, cx = x3 + j * cs + cs / 2, cy = y3 + i * cs + cs / 2;
      const base = el(lineG, "line", { x1: cx, x2: cx, y1: y0, y2: y0 }, "me-mline");
      const ok = rowBest[i] === j;
      const over = el(lineG, "line", { x1: cx, x2: cx, y1: y0, y2: cy }, `me-mline me-mline--${ok ? "ok" : "dim"}`);
      s3.colLines.push({ base, over, y0, y1: cy, x: cx, j, ok });
    });
    // end dots at each best cell
    s3.ends = [];
    s3.cells.forEach((c) => {
      const isRow = rowBest[c.i] === c.j, isCol = colBest[c.j] === c.i;
      if (!isRow && !isCol) return;
      const dot = el(lineG, "circle", { cx: c.cx, cy: c.cy, r: 3.4 }, "me-end");
      s3.ends.push({ n: dot, c, isRow, isCol });
    });
    // fail mark on A3's best cell
    const fc = s3.cells.find((c) => c.i === FAIL_ROW && c.j === rowBest[FAIL_ROW]);
    const failG = el(lineG, "g", { transform: `translate(${fc.cx},${fc.cy})` }, "me-fail");
    el(failG, "circle", { r: 7.5 }, "me-fail-ring");
    el(failG, "path", { d: "M-3,-3L3,3M3,-3L-3,3" }, "me-fail-x");
    s3.fail = failG;
    // labels
    MAT.forEach((_, i) => {
      const t = el(g3, "text", { x: x3 - (narrow ? 18 : 22), y: y3 + i * cs + cs / 2, dy: "0.36em", "text-anchor": "end" },
        `me-mlabel${mutual[i] ? " is-ok" : i === FAIL_ROW ? " is-fail" : ""}`);
      t.textContent = `A${i + 1}`;
      s3.rowLabels.push(t);
    });
    MAT[0].forEach((_, j) => {
      const t = el(g3, "text", { x: x3 + j * cs + cs / 2, y: y3 - 17, "text-anchor": "middle" },
        `me-mlabel${rowBest[colBest[j]] === j ? " is-ok" : ""}`);
      t.textContent = `B${j + 1}`;
      s3.colLabels.push(t);
    });
    MAT.forEach((_, i) => {
      if (!mutual[i] && i !== FAIL_ROW) return;
      const t = el(g3, "text", { x: x3 + 5 * cs + 12, y: y3 + i * cs + cs / 2, dy: "0.36em" },
        `me-mnote ${mutual[i] ? "is-ok" : "is-fail"}`);
      t.textContent = mutual[i] ? `↔ B${rowBest[i] + 1}` : (narrow ? "Not Mutual" : "✕ Not Mutual");
      s3.notes.push({ n: t, i });
    });
    const ill = el(g3, "text", { x: x3 + 5 * cs, y: y3 + 5 * cs + 18, "text-anchor": "end" }, "me-illus-tag");
    ill.textContent = "Illustrative";
    s3.axis.push(ill);

    S = { W, Hs: [H1, H2, H3], narrow, s1, s2, s3 };
    apply(T);
  }

  function measureCw() {
    const c = measureCw.c || (measureCw.c = document.createElement("canvas").getContext("2d"));
    c.font = V.font("chip");
    const w = c.measureText("MMMMMMMMMM").width / 10;
    return w > 3 && w < 14 ? w : 7.2;
  }

  // ==========================================================================
  // Frame at timeline position T in [0, 3]
  // ==========================================================================
  const op = (n, v) => { n.style.opacity = v <= 0.001 ? 0 : v >= 0.999 ? 1 : v.toFixed(3); };
  const show = (n, v) => { n.style.display = v ? "" : "none"; };

  function applyBlock(b, T, t0, kind) {
    // t0 = start of this block's own build on the timeline; kind 1 or 2.
    const sp = kind === 1 ? 1 : 0.5;   // step 2 replays the alignment faster
    const at = (a) => t0 + a * sp;
    const enterA = eo(seg(T, at(-0.1), at(-0.02))), enterB = eo(seg(T, at(-0.08), at(0.0)));
    const dim = 1 - 0.5 * sm(seg(T, at(0.22), at(0.32)));
    b.rowsA.forEach((c) => op(c.g, enterA * dim));
    b.rowsB.forEach((c) => op(c.g, enterB * dim));
    b.labels.forEach((l) => op(l.n, l.r === 1 ? eo(seg(T, at(0.6), at(0.74))) : l.r === 0 ? enterA : enterB));
    b.rules.forEach((r, k) => {
      const d = 0.14 * (k / Math.max(1, b.nRules - 1));
      const p = sm(seg(T, at(0.02 + d), at(0.14 + d)));
      setA(r.n, "y2", fx(lerp(r.top, r.bot, p)));
      op(r.n, p > 0 ? 1 : 0);
    });
    // zipper, left to right: per span, the tokens of both models slide off
    // their rows (opaque cards), meet in the middle, and fuse into one span.
    const win = (k) => at(0.3 + 0.24 * (k / Math.max(1, b.nSpans - 1)));
    const TRAVEL = 0.11 * sp, FUSE = 0.05 * sp;
    const ghost = (gh) => {
      const s0 = win(gh.k);
      const gp = sm(seg(T, s0, s0 + TRAVEL));
      const fuse = seg(T, s0 + TRAVEL - 0.01 * sp, s0 + TRAVEL + FUSE);
      setA(gh.g, "transform", `translate(${fx(gh.x)},${fx(lerp(gh.from, gh.to, gp))})`);
      op(gh.g, gp > 0 && fuse < 1 ? 1 - fuse : 0);
    };
    b.ghostsA.forEach(ghost);
    b.ghostsB.forEach(ghost);
    b.spans.forEach((c) => {
      const s0 = win(c.k);
      const ap = eo(seg(T, s0 + TRAVEL - 0.015 * sp, s0 + TRAVEL + FUSE));
      const sc = ap < 1 ? lerp(0.92, 1, ap) : 1;
      setA(c.g, "transform", `translate(${fx(c.x + (c.w * (1 - sc)) / 2)},${fx(c.y + (c.h * (1 - sc)) / 2)}) scale(${fx(sc)})`);
      op(c.g, ap);
    });
  }

  function apply(t) {
    if (!S) return;
    T = t;
    const { s1, s2, s3 } = S;

    // SVG height follows the step on screen (eased with the step change)
    const [H1, H2, H3] = S.Hs;
    const Hn = T <= 1 ? H1 : T <= 2 ? lerp(H1, H2, sm(seg(T, 1.0, 1.1))) : lerp(H2, H3, sm(seg(T, 2.0, 2.1)));
    const Hr = Math.round(Hn);
    if (Hr !== S.Hcur) {
      S.Hcur = Hr;
      svg.setAttribute("height", Hr);
      svg.setAttribute("viewBox", `0 0 ${S.W} ${Hr}`);
    }

    // ---- Step 1 (T 0..1), exits 1.00..1.14
    const out1 = sm(seg(T, 1.0, 1.14));
    show(s1.g, out1 < 1);
    if (out1 < 1) {
      op(s1.g, 1 - out1);
      setA(s1.g, "transform", `translate(0,${fx(-16 * out1)})`);
      applyBlock(s1, T, 0.1, 1);
    }

    // ---- Step 2 (T 1..2), exits 2.00..2.14
    const in2 = T > 1.0, out2 = sm(seg(T, 2.0, 2.14));
    show(s2.g, in2 && out2 < 1);
    if (in2 && out2 < 1) {
      op(s2.g, 1 - out2);
      setA(s2.g, "transform", `translate(0,${fx(-16 * out2)})`);
      if (s2.showRows2) applyBlock(s2, T, 1.16, 2);
      else s2.spans.forEach((c) => {
        const ap = eo(seg(T, 1.1 + 0.08 * c.k / s2.nSpans, 1.22 + 0.08 * c.k / s2.nSpans));
        setA(c.g, "transform", `translate(${fx(c.x)},${fx(c.y + 8 * (1 - ap))})`);
        op(c.g, ap);
      });
      op(s2.plotG, eo(seg(T, 1.38, 1.5)));
      const pen = eq(seg(T, 1.48, 1.86));
      const xL = s2.fieldL - 10, xR = s2.fieldR + 10;
      const xPen = lerp(xL, xR, pen);
      setA(s2.clipRect, "width", fx(Math.max(0, xPen - xL)));
      op(s2.pA, pen > 0 ? 1 : 0); op(s2.pB, pen > 0 ? 1 : 0);
      s2.xs.forEach((x, i) => {
        const v = clamp01((xPen - x + 4) / 10);
        op(s2.dotsA[i], v); op(s2.dotsB[i], v);
      });
      op(s2.nmG, eo(seg(T, 1.8, 1.92)));
      op(s2.rG, eo(seg(T, 1.84, 1.98)));
    }

    // ---- Step 3 (T 2..3)
    const in3 = T > 2.0;
    show(s3.g, in3);
    if (in3) {
      const lab = eo(seg(T, 2.1, 2.24));
      s3.axis.forEach((n) => op(n, lab));
      s3.cells.forEach((c) => {
        const d = (c.i + c.j) / 8;
        const p = eo(seg(T, 2.08 + 0.14 * d, 2.2 + 0.14 * d));
        setA(c.g, "transform", `translate(${c.cx},${c.cy}) scale(${fx(lerp(0.6, 1, p))})`);
        op(c.g, p);
      });
      const resolve = sm(seg(T, 2.8, 2.94));
      s3.rowLines.forEach((L) => {
        const p = sm(seg(T, 2.32 + 0.035 * L.i, 2.44 + 0.035 * L.i));
        setA(L.base, "x2", fx(lerp(L.x0, L.x1, p)));
        op(L.base, p > 0 ? 1 - resolve : 0);
        op(L.over, p >= 1 ? resolve * (L.ok || L.i === FAIL_ROW ? 1 : 0.55) : 0);
      });
      s3.colLines.forEach((L) => {
        const p = sm(seg(T, 2.56 + 0.035 * L.j, 2.68 + 0.035 * L.j));
        setA(L.base, "y2", fx(lerp(L.y0, L.y1, p)));
        op(L.base, p > 0 ? 1 - resolve : 0);
        op(L.over, p >= 1 ? resolve * (L.ok ? 1 : 0.55) : 0);
      });
      s3.ends.forEach((e) => {
        const rowP = e.isRow ? sm(seg(T, 2.43 + 0.035 * e.c.i, 2.46 + 0.035 * e.c.i)) : 0;
        const colP = e.isCol ? sm(seg(T, 2.67 + 0.035 * e.c.j, 2.70 + 0.035 * e.c.j)) : 0;
        const v = Math.max(rowP, colP);
        const isFail = e.c.i === FAIL_ROW && e.isRow && !e.c.mutual;
        op(e.n, v * (e.c.mutual ? 1 : isFail ? 1 - resolve : 1 - 0.5 * resolve));
      });
      s3.cells.forEach((c) => op(c.hit, c.mutual ? resolve : 0));
      s3.ends.forEach((e) => e.n.classList.toggle("me-end--ok", e.c.mutual && resolve > 0.4));
      op(s3.fail, resolve);
      s3.rowLabels.forEach((n) => op(n, lab));
      s3.colLabels.forEach((n) => op(n, lab));
      s3.rowLabels.forEach((n) => n.classList.toggle("is-on", resolve > 0.5));
      s3.colLabels.forEach((n) => n.classList.toggle("is-on", resolve > 0.5));
      s3.notes.forEach((nn, k) => op(nn.n, eo(seg(T, 2.86 + 0.02 * k, 2.98 + 0.02 * k))));
    }

    syncUI();
  }

  // ==========================================================================
  // Playback
  // ==========================================================================
  const shownStep = () => (T <= 1.0001 ? 1 : T <= 2.0001 ? 2 : 3);

  function syncUI() {
    const k = shownStep();
    stepBtns.forEach((b, i) => b.attr("aria-pressed", String(i + 1 === target)));
    notePanels.forEach((p, i) => p.classed("is-on", i + 1 === k).attr("aria-hidden", i + 1 === k ? null : "true"));
    prevBtn.property("disabled", target <= 1 && T <= 1.0001);
    const atEnd = target >= 3 && T >= 2.999;
    nextBtn.attr("aria-label", atEnd ? "Replay from the start" : "Next step")
      .html(atEnd
        ? `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 8a4.5 4.5 0 1 0 1.4-3.3M3.5 2.5v2.6h2.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`
        : `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
    svgSel.attr("aria-label", [
      `Step 1 of 3, alignment. Model A tokens: ${FIG23.A.join("|")}. Model B tokens: ${FIG23.B.join("|")}. Aligned spans: ${FIG23.spans.join("|")}.`,
      `Step 2 of 3, correlation. Activations of ${nameA} ${idA} and ${nameB} ${idB} on aligned spans of a math text; they peak together on operators and the word Suppose. Recorded Pearson r = ${R.toFixed(2)} over about 10 million tokens.`,
      `Step 3 of 3, mutual nearest neighbors on an illustrative 5 by 5 correlation matrix. A1 and B2, A2 and B4, A4 and B1 are mutual best matches. A3's best is B2, but B2's best is A1, so A3 is not matched.`,
    ][k - 1]);
  }

  function stop() {
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(holdTimer); holdTimer = 0;
  }

  /** Animate T to `to`; resolves when there. */
  function playTo(to, done) {
    cancelAnimationFrame(raf);
    if (ctx.reducedMotion) { apply(to); done && done(); return; }
    const from = T, dist = Math.abs(to - from);
    if (dist < 1e-4) { apply(to); done && done(); return; }
    const ms = dist * (to > from ? MS_PER_UNIT : MS_BACK);
    let t0 = null;
    const tick = (now) => {
      if (t0 === null) t0 = now;
      const p = Math.min(1, (now - t0) / ms);
      apply(lerp(from, to, p));
      if (p < 1) raf = requestAnimationFrame(tick);
      else { raf = 0; done && done(); }
    };
    raf = requestAnimationFrame(tick);
  }

  function goStep(k, { fromStart = false } = {}) {
    stop(); autoplaying = false;
    target = clampStep(k);
    if (fromStart) apply(0);
    playTo(target);
    syncUI();
  }

  function autoplay(from = T) {
    stop(); autoplaying = true;
    apply(from);
    const chain = (k) => {
      target = k; syncUI();
      playTo(k, () => {
        if (!autoplaying || k >= 3) { autoplaying = false; syncUI(); return; }
        holdTimer = setTimeout(() => chain(k + 1), HOLD_MS[k]);
      });
    };
    chain(Math.min(3, Math.floor(T + 1e-6) + 1));
  }

  stepBtns.forEach((b, i) => b.on("click", () => goStep(i + 1)));
  prevBtn.on("click", () => goStep(target - 1));
  nextBtn.on("click", () => {
    if (target >= 3 && T >= 2.999) { stop(); apply(0); autoplay(0); }
    else goStep(target + 1);
  });
  root.on("keydown", (ev) => {
    if (ev.target && ev.target.tagName === "INPUT") return;
    if (ev.key === "ArrowRight") { goStep(target + 1); ev.preventDefault(); }
    else if (ev.key === "ArrowLeft") { goStep(target - 1); ev.preventDefault(); }
  });

  render();
  // the SVG now sizes itself per step; drop the pre-mount height reserve so a
  // compact step 1 is not followed by an empty band
  stage.style.minHeight = "";
  if (!ctx.static && !ctx.reducedMotion) {
    ctx.onVisible(() => { if (T <= T_INTRO + 1e-6) autoplay(T_INTRO); }, { threshold: 0.45 });
  }
  ctx.onMotionPref((reduced) => { if (reduced) { stop(); autoplaying = false; apply(Math.max(1, target)); } });

  // seek(t): jump the timeline (0..3) without animation; for tests and embedding.
  return { render: () => render(), seek: (t) => { stop(); autoplaying = false; target = clampStep(Math.ceil(t) || 1); apply(Math.max(0, Math.min(3, t))); } };
}
