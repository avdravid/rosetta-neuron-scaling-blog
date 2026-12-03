/**
 * training-emergence: when does the sublinear law appear during training?
 *
 * DATA SOURCE: paper Table 4 (camera-ready), copied from
 *   /global/scratch/users/amildravid/rosetta_blog_work/paper_facts.md, section "Table 4".
 *   Rosetta Neuron counts between two Pythia seeds (seed1 vs seed2) at matched
 *   training-token exposure, for Pythia-14M/31M/70M/160M/410M at steps
 *   0, 1K, 10K, 25K, 50K, 100K, 143K (tokens seen in parentheses in the table).
 * NOT used: static/rosetta/data/pythia_checkpoints.json. That file holds a later
 *   re-run whose counts do not match the published table.
 *
 * Fits: R = c * N^alpha by OLS on (ln N, ln R), computed here in the browser.
 *   Checked on load against the table's alpha and R^2 rows at 2 decimals (all
 *   7 steps agree: 0.14/0.26, 1.11/0.90, 0.83/0.92, 0.69/0.99, 0.69/0.99,
 *   0.69/0.99, 0.68/0.99). Numbers shown to the reader are the table's; if a
 *   check ever fails, a console warning names the step.
 *
 * Hue: one series of Rosetta Neuron counts, so the Rosetta hue (--viz-rosetta for
 * marks, --viz-rosetta-text for the alpha/R^2 words). The matched-set ramp
 * (--viz-set-N) belongs to Figure 4, where it ranks the five matched sets; seed
 * pairs are not one of those sets. Greys: earlier checkpoints, final-fit reference.
 */
import * as V from "../viz-theme.js";

export const css = true;

// ---- Paper Table 4 ----------------------------------------------------------
const SIZES   = ["14M", "31M", "70M", "160M", "410M"];
const NEURONS = [3072, 6144, 12288, 36864, 98304];
const STEPS   = ["0", "1K", "10K", "25K", "50K", "100K", "143K"];
const TOKENS  = ["0", "2B", "21B", "52B", "105B", "210B", "300B"];
// COUNTS[size][step]
const COUNTS = [
  [51, 254, 194, 513, 491, 505, 517],
  [101, 630, 704, 784, 790, 770, 778],
  [143, 417, 1072, 1394, 1498, 1512, 1535],
  [97, 5192, 2905, 3186, 3226, 3173, 3156],
  [106, 9770, 3787, 5154, 5125, 5195, 5178],
];
const TABLE_ALPHA = [0.14, 1.11, 0.83, 0.69, 0.69, 0.69, 0.68];
const TABLE_R2    = [0.26, 0.90, 0.92, 0.99, 0.99, 0.99, 0.99];
const LAST = STEPS.length - 1;
const SETTLED_FROM = 3;   // 25K steps: alpha 0.68-0.69, R^2 0.99 from here on

// ---- OLS in log-log ---------------------------------------------------------
function olsLogLog(xs, ys) {
  const lx = xs.map(Math.log), ly = ys.map(Math.log);
  const n = lx.length;
  const mx = lx.reduce((a, b) => a + b, 0) / n;
  const my = ly.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (lx[i] - mx) * (ly[i] - my); sxx += (lx[i] - mx) ** 2; }
  const alpha = sxy / sxx, b = my - alpha * mx;
  let ssr = 0, sst = 0;
  for (let i = 0; i < n; i++) { ssr += (ly[i] - (alpha * lx[i] + b)) ** 2; sst += (ly[i] - my) ** 2; }
  return { alpha, lnc: b, r2: 1 - ssr / sst };
}

const FITS = STEPS.map((_, j) => {
  const f = olsLogLog(NEURONS, COUNTS.map((row) => row[j]));
  const okA = f.alpha.toFixed(2) === TABLE_ALPHA[j].toFixed(2);
  const okR = f.r2.toFixed(2) === TABLE_R2[j].toFixed(2);
  if (!okA || !okR) {
    console.warn(`[training-emergence] step ${STEPS[j]}: OLS gives alpha ${f.alpha.toFixed(3)}, R2 ${f.r2.toFixed(3)}; ` +
      `Table 4 says ${TABLE_ALPHA[j]}, ${TABLE_R2[j]}. Showing the table values.`);
  }
  return { ...f, alphaShown: TABLE_ALPHA[j], r2Shown: TABLE_R2[j] };
});

const fmtInt = (v) => Math.round(v).toLocaleString("en-US");
const fmt2 = (v) => v.toFixed(2);
const clamp01 = V.clamp01;
const lerp = (a, b, t) => a + (b - a) * t;

export default async function mount(stage, ctx) {
  const d3 = await ctx.d3();
  await V.fontsReady();

  const root = d3.select(stage).classed("te-root", true);

  // ---- Controls -------------------------------------------------------------
  const controls = root.append("div").attr("class", "viz-controls te-controls");
  const readout = controls.append("div").attr("class", "te-readout").attr("aria-live", "polite");
  // Play / Pause / Replay sits at the right end of the control row, as Replay does in Figure 7.
  const playBtn = controls.append("button").attr("type", "button").attr("class", "viz-btn te-play");
  const playIcon = playBtn.append("svg").attr("class", "te-play-icon").attr("width", 13).attr("height", 13)
    .attr("viewBox", "0 0 16 16").attr("aria-hidden", "true").append("path");
  const playText = playBtn.append("span");

  // ---- Main log-log panel -----------------------------------------------------
  const svg = root.append("svg").attr("class", "te-main").attr("role", "img");
  const clipId = ctx.uid("clip");
  const defs = svg.append("defs");
  const clipRect = defs.append("clipPath").attr("id", clipId).append("rect");
  const gField = svg.append("rect").attr("class", "viz-field");
  const gGridX = svg.append("g").attr("class", "viz-grid");
  const gGridY = svg.append("g").attr("class", "viz-grid");
  const gX = svg.append("g").attr("class", "viz-axis te-xaxis");
  const gY = svg.append("g").attr("class", "viz-axis");
  const xTitle = svg.append("text").attr("class", "viz-axis-label").attr("text-anchor", "middle");
  const yTitle = svg.append("text").attr("class", "viz-axis-label").attr("text-anchor", "middle");
  const gPlot = svg.append("g").attr("clip-path", `url(#${clipId})`);
  const ghost = gPlot.append("path").attr("class", "te-ghost");
  const fitPath = gPlot.append("path").attr("class", "te-fit");
  const gTrail = svg.append("g").attr("class", "te-trail");
  const gPts = svg.append("g").attr("class", "te-pts");
  const gHit = svg.append("g").attr("class", "te-hit");
  const fitName = svg.append("text").attr("class", "viz-name te-fitname");
  const fitSub = svg.append("text").attr("class", "viz-note te-fitsub");
  const ghostName = svg.append("text").attr("class", "viz-note te-ghostname");

  // ---- Time panel: alpha and R^2 history + the step scrubber ----------------
  const time = root.append("div").attr("class", "te-time")
    .attr("role", "slider").attr("tabindex", 0)
    .attr("aria-label", "Training step")
    .attr("aria-valuemin", 0).attr("aria-valuemax", LAST);
  const tsvg = time.append("svg").attr("class", "te-tsvg").attr("aria-hidden", "true");
  const tClipId = ctx.uid("tclip");
  const tClip = tsvg.append("defs").append("clipPath").attr("id", tClipId).append("rect");
  const rows = [
    { key: "alpha", title: "α", values: FITS.map((f) => f.alphaShown), domain: [0, 1.32], ticks: [0.5, 1] },
    { key: "r2", title: "R²", values: FITS.map((f) => f.r2Shown), domain: [0, 1.15], ticks: [0.5, 1] },
  ].map((r) => {
    const g = tsvg.append("g").attr("class", "te-row");
    r.g = g;
    r.field = g.append("rect").attr("class", "viz-field");
    r.grid = g.append("g").attr("class", "viz-grid");
    r.axis = g.append("g").attr("class", "viz-axis te-rowaxis");
    r.titleEl = g.append("text").attr("class", "viz-name te-rowtitle");
    r.lineBack = g.append("path").attr("class", "te-spark-back");
    r.lineFront = g.append("path").attr("class", "te-spark").attr("clip-path", `url(#${tClipId})`);
    r.dots = g.append("g");
    r.valueLabel = g.append("text").attr("class", "te-spark-value").attr("text-anchor", "middle");
    return r;
  });
  const settled = tsvg.append("g").attr("class", "te-settled");
  const settledRule = settled.append("path");
  const settledText = settled.append("text").attr("class", "viz-note").attr("text-anchor", "middle");
  const cursor = tsvg.append("line").attr("class", "te-cursor");
  const gTAxis = tsvg.append("g").attr("class", "te-taxis");
  const tHit = tsvg.append("rect").attr("class", "te-thit");

  const tip = root.append("div").attr("class", "viz-tooltip").attr("role", "presentation");

  // ---- State ----------------------------------------------------------------
  const start = ctx.reducedMotion ? LAST : 0;
  const state = { pos: start, target: start, playing: false, userTouched: false };
  let cancelTween = () => {};
  let playToken = 0;
  let L = null;   // current layout (scales etc.)

  // ---- Layout + static parts (called on mount, theme, resize) ----------------
  function render() {
    const cs = getComputedStyle(stage);
    const W = Math.max(300, ctx.width() - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0));
    const narrow = W < 560;
    const m = { top: 14, right: narrow ? 14 : 104, bottom: 64, left: 60 };
    const H = narrow ? 300 : Math.round(Math.max(320, Math.min(390, W * 0.4)));
    const x = d3.scaleLog().domain([2300, 132000]).range([m.left, W - m.right]);
    const y = d3.scaleLog().domain([30, 16000]).range([H - m.bottom, m.top]);
    L = { W, H, m, x, y, narrow };

    svg.attr("width", W).attr("height", H).attr("viewBox", `0 0 ${W} ${H}`);
    clipRect.attr("x", m.left).attr("y", m.top).attr("width", W - m.left - m.right).attr("height", H - m.top - m.bottom);
    gField.attr("x", m.left).attr("y", m.top).attr("width", W - m.left - m.right).attr("height", H - m.top - m.bottom);

    const yTicks = [100, 1000, 10000];
    const yMinor = [50, 200, 300, 400, 500, 600, 700, 800, 900, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000];
    gGridY.selectAll("line").data(yTicks).join("line")
      .attr("x1", m.left).attr("x2", W - m.right).attr("y1", (d) => y(d)).attr("y2", (d) => y(d));
    gGridX.selectAll("line").data(NEURONS).join("line")
      .attr("y1", m.top).attr("y2", H - m.bottom).attr("x1", (d) => x(d)).attr("x2", (d) => x(d));

    gY.attr("transform", `translate(${m.left},0)`)
      .call(d3.axisLeft(y).tickValues(yTicks.concat(yMinor)).tickSize(V.STROKE.tickLen).tickSizeOuter(0)
        .tickFormat((d) => (yTicks.includes(d) ? d3.format("~s")(d).replace("k", "K") : "")));
    gY.selectAll(".tick").filter((d) => !yTicks.includes(d)).select("line").attr("x2", -3).attr("stroke-width", 0.6);

    gX.attr("transform", `translate(0,${H - m.bottom})`)
      .call(d3.axisBottom(x).tickValues(NEURONS).tickSize(V.STROKE.tickLen).tickSizeOuter(0).tickFormat(() => ""));
    gX.selectAll(".tick").each(function (d, i) {
      const t = d3.select(this).select("text").attr("y", 0).attr("dy", null);
      t.selectAll("tspan").remove();
      t.append("tspan").attr("x", 0).attr("dy", "1.45em").attr("class", "te-tick-n").text(SIZES[i]);
      t.append("tspan").attr("x", 0).attr("dy", "1.25em").attr("class", "te-tick-size").text(`${Math.round(d / 1000)}K`);
    });
    xTitle.attr("x", (m.left + W - m.right) / 2).attr("y", H - 6).text("Pythia Model Size (MLP Neurons)");
    yTitle.attr("transform", `translate(15,${(m.top + H - m.bottom) / 2}) rotate(-90)`).text("# Rosetta Neurons");

    // points + hit targets (positions set in draw)
    gPts.selectAll("circle").data(SIZES).join("circle").attr("class", "te-pt viz-point").attr("r", 5.5)
      .attr("cx", (_, s) => x(NEURONS[s]));
    gTrail.selectAll("g").data(SIZES).join("g").each(function (_, s) {
      d3.select(this).selectAll("circle").data(STEPS).join("circle")
        .attr("r", 2.6).attr("cx", x(NEURONS[s]));
    });
    gHit.selectAll("circle").data(SIZES).join("circle").attr("r", 16).attr("cx", (_, s) => x(NEURONS[s]))
      .attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, d) => showPointTip(ev, SIZES.indexOf(d)))
      .on("pointerleave", hideTip);

    // ghost = the fit at the final checkpoint
    const fl = FITS[LAST];
    const gx0 = x.domain()[0], gx1 = x.domain()[1];
    ghost.attr("d", `M${x(gx0)},${y(Math.exp(fl.lnc) * gx0 ** fl.alpha)}L${x(gx1)},${y(Math.exp(fl.lnc) * gx1 ** fl.alpha)}`);

    // ---- time panel layout
    const tm = { left: m.left, right: m.right };
    const rowH = [narrow ? 66 : 70, narrow ? 46 : 48];
    const top0 = 22, gap = 12;
    const axisH = 44;
    const TH = top0 + rowH[0] + gap + rowH[1] + axisH;
    const xs = d3.scaleLinear().domain([0, LAST]).range([tm.left + 18, W - tm.right - 18]);
    L.xs = xs; L.TH = TH;
    tsvg.attr("width", W).attr("height", TH).attr("viewBox", `0 0 ${W} ${TH}`);
    let yTop = top0;
    rows.forEach((r, i) => {
      const h = rowH[i];
      r.y = d3.scaleLinear().domain(r.domain).range([yTop + h, yTop]);
      r.top = yTop; r.h = h;
      r.field.attr("x", tm.left).attr("y", yTop).attr("width", W - tm.left - tm.right).attr("height", h);
      r.grid.selectAll("line").data(r.ticks).join("line")
        .attr("x1", tm.left).attr("x2", W - tm.right).attr("y1", (d) => r.y(d)).attr("y2", (d) => r.y(d));
      r.axis.attr("transform", `translate(${tm.left},0)`)
        .call(d3.axisLeft(r.y).tickValues([0].concat(r.ticks)).tickSize(V.STROKE.tickLen).tickSizeOuter(0)
          .tickFormat((d) => (d === 0 ? "" : String(d))));
      r.titleEl.attr("x", 2).attr("y", yTop + h / 2).attr("dy", "0.35em").text(r.title);
      const line = d3.line().x((_, j) => xs(j)).y((v) => r.y(v)).curve(d3.curveLinear);
      r.lineBack.attr("d", line(r.values));
      r.lineFront.attr("d", line(r.values));
      r.dots.selectAll("circle").data(r.values).join("circle").attr("class", "te-sdot")
        .attr("cx", (_, j) => xs(j)).attr("cy", (v) => r.y(v)).attr("r", 3.4);
      yTop += h + gap;
    });
    // bottom spine of the R^2 row doubles as the timeline
    const axisY = rows[1].top + rows[1].h;
    L.axisY = axisY;
    gTAxis.selectAll("*").remove();
    gTAxis.append("line").attr("class", "te-tspine").attr("x1", tm.left).attr("x2", W - tm.right)
      .attr("y1", axisY).attr("y2", axisY);
    const tickG = gTAxis.selectAll("g.te-ttick").data(STEPS).join("g").attr("class", "te-ttick")
      .attr("transform", (_, j) => `translate(${xs(j)},${axisY})`);
    tickG.append("line").attr("y2", V.STROKE.tickLen);
    tickG.append("text").attr("class", "te-tstep").attr("y", 19).attr("text-anchor", "middle").text((d) => d);
    tickG.append("text").attr("class", "te-ttok").attr("y", 35).attr("text-anchor", "middle").text((_, j) => TOKENS[j]);
    gTAxis.append("text").attr("class", "te-tlabel").attr("x", tm.left - 8).attr("y", axisY + 19).attr("text-anchor", "end").text("Step");
    gTAxis.append("text").attr("class", "te-tlabel te-tlabel2").attr("x", tm.left - 8).attr("y", axisY + 35).attr("text-anchor", "end").text("Tokens");
    gTAxis.append("circle").attr("class", "te-handle").attr("r", 5.5).attr("cy", axisY);

    tClip.attr("x", 0).attr("y", 0).attr("height", TH);
    tHit.attr("x", tm.left).attr("y", 0).attr("width", W - tm.left - tm.right).attr("height", TH).attr("fill", "transparent");

    // "settled" bracket over the alpha row
    const ra = rows[0];
    const by = ra.y(1.27);
    settledRule.attr("d", `M${xs(SETTLED_FROM)},${by + 5}V${by}H${xs(LAST)}V${by + 5}`);
    settledText.attr("x", (xs(SETTLED_FROM) + xs(LAST)) / 2).attr("y", by - 5)
      .text(narrow ? "Settles: α 0.68–0.69" : "Settles: α 0.68–0.69, R² 0.99");

    draw();
  }

  // ---- Per-frame drawing (pos may be fractional mid-tween) -------------------
  function draw() {
    if (!L) return;
    const { x, y, W, m, narrow, xs } = L;
    const p = state.pos;
    const i0 = Math.min(Math.floor(p), LAST - 1), f = p - i0;
    const k = Math.round(p);
    const countAt = (s) => Math.exp(lerp(Math.log(COUNTS[s][i0]), Math.log(COUNTS[s][i0 + 1]), f));

    gPts.selectAll("circle").attr("cy", (_, s) => y(countAt(s)));
    gHit.selectAll("circle").attr("cy", (_, s) => y(countAt(s)));
    gTrail.selectAll("g").each(function (_, s) {
      d3.select(this).selectAll("circle")
        .attr("cy", (_, j) => y(COUNTS[s][j]))
        .attr("opacity", (_, j) => (j < p ? clamp01((p - j) * 1.6) : 0));
    });

    const a = lerp(FITS[i0].alpha, FITS[i0 + 1].alpha, f);
    const lnc = lerp(FITS[i0].lnc, FITS[i0 + 1].lnc, f);
    const [d0, d1] = x.domain();
    const fy = (v) => y(Math.exp(lnc) * v ** a);
    fitPath.attr("d", `M${x(d0)},${fy(d0)}L${x(d1)},${fy(d1)}`);

    const ghostOn = clamp01(LAST - p);
    ghost.attr("opacity", ghostOn);

    const shownA = fmt2(FITS[k].alphaShown), shownR = fmt2(FITS[k].r2Shown);
    // while the line is between checkpoints its numbers belong to neither: dim them
    const settledNow = 0.3 + 0.7 * (1 - clamp01(Math.abs(p - k) * 2.5));
    fitName.attr("opacity", settledNow); fitSub.attr("opacity", settledNow);
    if (narrow) {
      fitName.attr("x", m.left + 10).attr("y", m.top + 18).attr("text-anchor", "start").text(`Fit α = ${shownA}`);
      fitSub.attr("x", m.left + 10).attr("y", m.top + 35).attr("text-anchor", "start").text(`R² = ${shownR}`);
      ghostName.attr("opacity", 0);
    } else {
      const yEnd = Math.max(m.top + 8, Math.min(L.H - m.bottom, fy(d1)));
      const gEnd = y(Math.exp(FITS[LAST].lnc) * d1 ** FITS[LAST].alpha);
      // The alpha/R^2 block (two lines) always sits at the current fit's end. "Fit at 143K" has a fixed
      // slot under R^2 whenever the two line ends are near each other (from 1K steps on), so the labels
      // never trade places from step to step; only when the final fit ends well above the current one
      // (at initialization) does it name the grey line at its own end.
      const fitY = yEnd;
      const ghostY = gEnd < fitY - 48 ? gEnd : Math.max(gEnd, fitY + 36);
      const lx = W - m.right + V.LAYOUT.nameGap + 2;
      fitName.attr("x", lx).attr("y", fitY).attr("dy", "0.32em").attr("text-anchor", "start").text(`α = ${shownA}`);
      fitSub.attr("x", lx).attr("y", fitY + 17).attr("dy", "0.32em").attr("text-anchor", "start").text(`R² = ${shownR}`);
      ghostName.attr("x", lx).attr("y", ghostY).attr("dy", "0.32em").attr("opacity", ghostOn)
        .text("Fit at 143K");
    }

    // time panel
    const cx = xs(0) + (xs(LAST) - xs(0)) * (p / LAST);
    tClip.attr("width", cx + 0.5);
    rows.forEach((r) => {
      r.dots.selectAll("circle").classed("is-on", (_, j) => j <= p + 1e-6).classed("is-cur", (_, j) => j === k)
        .attr("r", (_, j) => (j === k && j <= p + 1e-6 ? 4.6 : 3.4));
      const v = r.values[k];
      const near = 1 - clamp01(Math.abs(p - k) * 3);
      // label above its point unless the point is near the top of its row (then below)
      const above = r.y(v) - r.top > r.h * 0.45 || (r.key === "alpha" && r.y(v) - 9 > r.top - 12);
      r.valueLabel.attr("x", xs(k)).attr("y", above ? r.y(v) - 9 : r.y(v) + 18).attr("opacity", near).text(fmt2(v));
    });
    cursor.attr("x1", cx).attr("x2", cx).attr("y1", rows[0].top).attr("y2", L.axisY);
    gTAxis.select(".te-handle").attr("cx", cx);
    gTAxis.selectAll("g.te-ttick").classed("is-cur", (_, j) => j === k);
    settled.attr("opacity", clamp01((p - (SETTLED_FROM - 0.5)) / 0.5));

    readout.html(`Step <b>${STEPS[k]}</b><span class="te-sep" aria-hidden="true">·</span>${k === 0 ? "At Initialization" : `<b>${TOKENS[k]}</b> Tokens Seen`}`);
    time.attr("aria-valuenow", k).attr("aria-valuetext",
      `Step ${STEPS[k]}, ${TOKENS[k]} tokens: alpha ${shownA}, R squared ${shownR}`);
    svg.attr("aria-label",
      `Rosetta Neurons between two Pythia seeds at step ${STEPS[k]} (${TOKENS[k]} tokens): ` +
      SIZES.map((s, i) => `${s} ${fmtInt(COUNTS[i][k])}`).join(", ") +
      `. Power-law fit alpha ${shownA}, R squared ${shownR}.`);
  }

  // ---- Tooltip ------------------------------------------------------------------
  function placeTip(ev) {
    const r = stage.getBoundingClientRect();
    const tw = tip.node().offsetWidth, th = tip.node().offsetHeight;
    let lx = ev.clientX - r.left + 14, ly = ev.clientY - r.top - th - 10;
    if (lx + tw > r.width) lx = ev.clientX - r.left - tw - 14;
    if (ly < 0) ly = ev.clientY - r.top + 16;
    tip.style("left", `${Math.max(0, lx)}px`).style("top", `${ly}px`);
  }
  function showPointTip(ev, s) {
    const k = Math.round(state.pos);
    const c = COUNTS[s][k];
    tip.html(`<b>Pythia-${SIZES[s]}</b>, step ${STEPS[k]}<br>` +
      `<span class="viz-num">${fmtInt(c)}</span> Rosetta Neurons of ${fmtInt(NEURONS[s])}` +
      ` (${(100 * c / NEURONS[s]).toFixed(1)}%)`).classed("is-on", true);
    placeTip(ev);
  }
  function showStepTip(ev, j) {
    tip.html(`<b>Step ${STEPS[j]}</b>${j ? ` (${TOKENS[j]} tokens)` : ""}<br>` +
      `α = <span class="viz-num">${fmt2(FITS[j].alphaShown)}</span>, R² = <span class="viz-num">${fmt2(FITS[j].r2Shown)}</span>`)
      .classed("is-on", true);
    placeTip(ev);
  }
  function hideTip() { tip.classed("is-on", false); }

  // ---- Motion -------------------------------------------------------------------
  function goTo(k, { dur } = {}) {
    k = Math.max(0, Math.min(LAST, k));
    cancelTween();
    state.target = k;
    const from = state.pos;
    if (from === k) { draw(); return Promise.resolve(); }
    const ms = dur != null ? dur : Math.min(1400, 650 + 220 * Math.abs(k - from));
    return new Promise((resolve) => {
      cancelTween = ctx.animate(ms, (t) => { state.pos = from + (k - from) * t; draw(); },
        { ease: V.smoothstep, onDone: () => { state.pos = k; draw(); resolve(); } });
    });
  }
  // with reduced motion, Play still steps through the checkpoints (no tweens, just holds)
  const wait = (ms) => new Promise((r) => setTimeout(r, ctx.reducedMotion ? Math.max(ms, 1100) : ms));

  function setPlayUI() {
    const atEnd = state.target === LAST && !state.playing;
    playText.text(state.playing ? "Pause" : atEnd ? "Replay" : "Play");
    playBtn.attr("aria-label", state.playing ? "Pause training playback" : atEnd ? "Replay training from step 0" : "Play training");
    // Replay glyph = Figure 7's (circular arrow, 16-unit box)
    playIcon.attr("d", state.playing ? "M3.5,2.5H6.5V13.5H3.5ZM9.5,2.5H12.5V13.5H9.5Z" : atEnd
      ? "M13.5 8a5.5 5.5 0 1 1-1.6-3.9M12.6 1.6v3.1H9.5" : "M4,2.3L13.2,8L4,13.7Z");
    playIcon.attr("fill", atEnd && !state.playing ? "none" : "currentColor")
      .attr("stroke", atEnd && !state.playing ? "currentColor" : "none").attr("stroke-width", 1.6)
      .attr("stroke-linecap", "round").attr("stroke-linejoin", "round");
  }

  async function play() {
    const token = ++playToken;
    state.playing = true; setPlayUI();
    if (state.target === LAST) { await goTo(0, { dur: 900 }); if (token !== playToken) return; await wait(V.DUR.pause * 1.4); }
    while (token === playToken && state.target < LAST) {
      await goTo(state.target + 1, { dur: 1000 });
      if (token !== playToken) return;
      await wait(state.target === SETTLED_FROM ? 1300 : 750);
    }
    if (token === playToken) { state.playing = false; setPlayUI(); }
  }
  function stop() { playToken++; state.playing = false; setPlayUI(); }

  playBtn.on("click", () => { state.userTouched = true; if (state.playing) { stop(); cancelTween(); state.pos = Math.round(state.pos); state.target = state.pos; draw(); setPlayUI(); } else play(); });

  // scrub: pointer on the time panel snaps to the nearest step
  const stepFromEvent = (ev) => {
    const r = tsvg.node().getBoundingClientRect();
    return Math.max(0, Math.min(LAST, Math.round(L.xs.invert(ev.clientX - r.left))));
  };
  let dragging = false;
  tHit.on("pointerdown", (ev) => {
    dragging = true; state.userTouched = true; stop();
    tHit.node().setPointerCapture && tHit.node().setPointerCapture(ev.pointerId);
    const j = stepFromEvent(ev); goTo(j).then(setPlayUI); hideTip();
  }).on("pointermove", (ev) => {
    const j = stepFromEvent(ev);
    if (dragging) { if (j !== state.target) goTo(j, { dur: 450 }).then(setPlayUI); }
    else if (ev.pointerType === "mouse") showStepTip(ev, j);
  }).on("pointerup pointercancel", () => { dragging = false; })
    .on("pointerleave", () => { if (!dragging) hideTip(); });

  time.on("keydown", (ev) => {
    let j = null;
    if (ev.key === "ArrowRight" || ev.key === "ArrowUp") j = state.target + 1;
    else if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") j = state.target - 1;
    else if (ev.key === "Home") j = 0;
    else if (ev.key === "End") j = LAST;
    if (j == null) return;
    ev.preventDefault(); state.userTouched = true; stop();
    goTo(j).then(setPlayUI);
  });

  ctx.onMotionPref((reduced) => { if (reduced) { stop(); cancelTween(); state.pos = state.target = LAST; draw(); setPlayUI(); } });

  render();
  setPlayUI();

  // autoplay once on first view (start frame is step 0, a complete frame)
  if (!ctx.reducedMotion) {
    ctx.onVisible(() => {
      if (state.userTouched) return;
      setTimeout(() => { if (!state.userTouched) play(); }, V.DUR.hold);
    }, { threshold: 0.45 });
  }

  return { render };
}
