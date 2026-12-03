/**
 * specialization: Rosetta Neurons drift toward Code and Math as models grow.
 *
 * Every plotted number comes from a data file; nothing is synthesized.
 *  - data/doctype_firing.json
 *      pythia_rosetta / pythia_random (mean, 95% CI) / qwen_rosetta / qwen_random (mean, 95% CI):
 *      NormalizedFire(c) = share of top-20 contexts from category c / category token share.
 *      Digitized from the paper's Fig 7 (= Fig 31a/b Pythia, Fig 32a/b Qwen2.5). Random non-Rosetta = mean and
 *      95% CI over 3 samples of 1000 neurons (provenance block).
 *      corpus_share.paper_table = Table 5 shares (0.1195, 0.0317, 0.4644, 0.3430, 0.0415), shown in tooltips.
 *  - data/depth_pythia.json
 *      fraction[size][bin]: share of Pythia-side Rosetta Neurons (Pythia-OPT, anchor-filtered) per normalized-depth
 *      bin, 12 bins on [0, 1]; n_layers for tooltips. Fig 33 in the camera-ready. The 1.4B row is the
 *      paper's 2-decimal cell labels (no run on disk); the tooltip says so. n_pairs_on_disk_anchor_filtered (formerly n_rosetta) in that file is NOT shown:
 *      those are on-disk anchor-filtered multi-model set sizes, not the paper's Pythia-OPT counts, and the paper
 *      prints no per-row count for this figure. The tooltip shows only the share.
 *  - paper_facts.md: category definitions (Code = GitHub, Math = DM Mathematics) and the claim being shown.
 *
 * Between two model sizes the bars are linearly interpolated only while they move; every resting frame is a
 * measured size.
 */

import { smoothstep } from "../viz-theme.js";

export const css = true;

const CATS = ["Code", "Math", "Formal / Science", "General Prose", "Conversational"];
const SPECIAL = [true, true, false, false, false];   // the specialized pair, drawn in the hue
const X_MAX = 1.8;                                    // fixed so every family / set shares one scale

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const fmt2 = (v) => v.toFixed(2);
const pct = (v, d = 1) => `${(v * 100).toFixed(d)}%`;

export default async function mount(stage, ctx) {
  const [d3, D, P] = await Promise.all([
    ctx.d3(),
    ctx.data("doctype_firing.json"),
    ctx.data("depth_pythia.json"),
  ]);

  // Guard: category order in the file must be the order we label.
  for (const k of ["pythia_rosetta", "pythia_random", "qwen_rosetta", "qwen_random"]) {
    if (JSON.stringify(D[k].categories) !== JSON.stringify(CATS)) {
      throw new Error(`specialization: unexpected category order in ${k}`);
    }
  }

  const FAM = {
    pythia: { name: "Pythia", sizes: D.pythia_rosetta.sizes, rosetta: D.pythia_rosetta, random: D.pythia_random },
    qwen:   { name: "Qwen2.5", sizes: D.qwen_rosetta.sizes, rosetta: D.qwen_rosetta, random: D.qwen_random },
  };
  const SHARE = D.corpus_share.paper_table;
  const DEPTH_SIZES = P.models.map((m) => m.replace(/^Pythia-/, ""));
  const NBIN = P.fraction[0].length;
  const DEPTH_MAX = d3.max(P.fraction.flat());

  const st = {
    view: ctx.opts.view === "depth" ? "depth" : "doc",
    fam: ctx.opts.family === "qwen" ? "qwen" : "pythia",
    set: ctx.opts.set === "random" ? "random" : "rosetta",
    s: 0,
    playing: false,
    depthP: 1,          // depth-view reveal progress
  };
  const nSizes = () => FAM[st.fam].sizes.length;
  if (ctx.reducedMotion) st.s = nSizes() - 1;

  // ------------------------------------------------------------------ DOM
  const root = d3.select(stage).append("div").attr("class", "spz");

  const controls = root.append("div").attr("class", "viz-controls spz-controls");
  function seg(cls, label, items, get, set) {
    const g = controls.append("div").attr("class", `viz-seg ${cls}`).attr("role", "group").attr("aria-label", label);
    g.selectAll("button").data(items).join("button")
      .attr("type", "button")
      .text((d) => d[1])
      .on("click", (ev, d) => { if (get() !== d[0]) set(d[0]); });
    return () => g.selectAll("button").attr("aria-pressed", (d) => String(d[0] === get()));
  }
  const syncView = seg("spz-seg-view", "View", [["doc", "Document Type"], ["depth", "Depth"]],
    () => st.view, setView);
  const syncFam = seg("spz-seg-fam", "Model family", [["pythia", "Pythia"], ["qwen", "Qwen2.5"]],
    () => st.fam, setFam);
  const syncSet = seg("spz-seg-set", "Neurons", [["rosetta", "Rosetta"], ["random", "Random Non-Rosetta"]],
    () => st.set, setSet);

  const head = root.append("div").attr("class", "spz-head");
  const title = head.append("div").attr("class", "spz-title");
  const titleModel = title.append("span").attr("class", "spz-model");
  const titleSet = title.append("span").attr("class", "spz-setname");
  const key = head.append("div").attr("class", "spz-key").attr("aria-hidden", "true");

  const svg = root.append("svg").attr("class", "spz-svg").attr("role", "img")
    .attr("aria-labelledby", ctx.uid("t"));
  const svgTitle = svg.append("desc").attr("id", ctx.uid("t"));

  const gDoc = svg.append("g").attr("class", "spz-doc spz-layer");
  const docField = gDoc.append("rect").attr("class", "spz-field");
  const docGrid = gDoc.append("g");
  const docGhosts = gDoc.append("g").attr("aria-hidden", "true");   // outline of the smallest model, behind
  const docBars = gDoc.append("g");
  const docGhostEnds = gDoc.append("g").attr("aria-hidden", "true");  // its end edge, on top of the bar
  const docWhisk = gDoc.append("g").attr("aria-hidden", "true");
  const docRule = gDoc.append("line").attr("class", "spz-rule");
  const docSide = gDoc.append("g").attr("class", "spz-side").attr("aria-hidden", "true");
  const docAxis = gDoc.append("g").attr("class", "viz-axis");
  const docSpine = gDoc.append("line");
  const docAxisLabel = gDoc.append("text").attr("class", "viz-axis-label").attr("text-anchor", "middle");
  const docRows = gDoc.append("g");

  const gDepth = svg.append("g").attr("class", "spz-depth spz-layer");
  const depField = gDepth.append("rect").attr("class", "spz-field");
  const depCells = gDepth.append("g");
  const depAxis = gDepth.append("g").attr("class", "viz-axis");
  const depSpine = gDepth.append("line");
  const depAxisLabel = gDepth.append("text").attr("class", "viz-axis-label").attr("text-anchor", "middle");
  const depRowLabels = gDepth.append("g");
  const depEnds = gDepth.append("g").attr("class", "spz-side").attr("aria-hidden", "true");
  const depHit = gDepth.append("rect").attr("fill", "transparent");

  // size scrubber
  const scale = root.append("div").attr("class", "spz-scale");
  // Play/Replay sits at the right end of the top control row, as in Figs 5 and 7.
  const playBtn = controls.append("button").attr("type", "button").attr("class", "viz-btn spz-play");
  const track = scale.append("div").attr("class", "spz-track").attr("role", "slider").attr("tabindex", 0);
  track.append("div").attr("class", "spz-rail");
  const railOn = track.append("div").attr("class", "spz-rail spz-rail-on");
  const stopsG = track.append("div").attr("class", "spz-stops");
  const handle = track.append("div").attr("class", "spz-handle");

  const tip = root.append("div").attr("class", "viz-tooltip spz-tip").attr("role", "status");
  const live = root.append("div").attr("class", "spz-sr").attr("aria-live", "polite");

  // ------------------------------------------------------------------ state -> values
  let T = {};
  function readTokens() {
    T = ctx.tokens({
      field: ["--viz-field", "#fafafa"], grid: ["--viz-grid", "#ffffff"], spine: ["--viz-spine", "#101828"],
      ink: ["--viz-ink", "#111111"], ink2: ["--viz-ink-2", "#525252"],
      ros: ["--viz-rosetta", "#56a2ff"], rosText: ["--viz-rosetta-text", "#155dfc"], rosTint: ["--viz-rosetta-tint", "#d6e6ff"],
      non: ["--viz-nonrosetta", "#ff6568"], nonText: ["--viz-nonrosetta-text", "#e40016"],
      nul: ["--viz-null", "#a1a1a1"],
      heatHi: ["--spz-heat-hi", "#193cb8"],
    });
  }

  function target() {
    const F = FAM[st.fam], S = F[st.set], n = F.sizes.length;
    const s = clamp(st.s, 0, n - 1);
    const i0 = Math.floor(s), i1 = Math.min(n - 1, i0 + 1), f = s - i0;
    const at = (M, c) => M[i0][c] + (M[i1][c] - M[i0][c]) * f;
    const hue = st.set === "rosetta" ? T.ros : T.non;
    return {
      v: CATS.map((_, c) => at(S.values, c)),
      lo: CATS.map((_, c) => (S.ci_low ? at(S.ci_low, c) : at(S.values, c))),
      hi: CATS.map((_, c) => (S.ci_high ? at(S.ci_high, c) : at(S.values, c))),
      ghost: S.values[0].slice(),
      fill: CATS.map((_, c) => (SPECIAL[c] ? hue : T.nul)),
      wOp: S.ci_low ? 1 : 0,
      gOp: clamp(s * 1.6, 0, 1),
    };
  }
  let trans = null;          // { from, k }
  let shown = null;          // last drawn state
  function current() {
    const t = target();
    if (!trans || trans.k >= 1) return t;
    const a = trans.from, k = trans.k;
    const L = (x, y) => x + (y - x) * k;
    return {
      v: t.v.map((y, i) => L(a.v[i], y)),
      lo: t.lo.map((y, i) => L(a.lo[i], y)),
      hi: t.hi.map((y, i) => L(a.hi[i], y)),
      ghost: t.ghost.map((y, i) => L(a.ghost[i], y)),
      fill: t.fill.map((y, i) => d3.interpolateRgb(a.fill[i], y)(k)),
      wOp: L(a.wOp, t.wOp),
      gOp: L(a.gOp, t.gOp),
    };
  }
  let cancelTrans = () => {};
  function startTrans() {
    cancelTrans();
    trans = { from: shown || target(), k: 0 };
    cancelTrans = ctx.animate(650, (k) => { trans.k = k; drawDoc(); }, {
      ease: smoothstep, onDone: () => { trans = null; drawDoc(); announce(); },
    });
  }

  // ------------------------------------------------------------------ layout
  let G = {};   // geometry
  function layout() {
    readTokens();
    const W = Math.max(300, ctx.width());
    const narrow = W < 560;
    const H = narrow ? 300 : 316;
    svg.attr("width", W).attr("height", H).attr("viewBox", `0 0 ${W} ${H}`);
    G = { W, H, narrow };

    // ---------- document-type view
    // left margin = widest category name (measured in the real font) + gap
    const probe = svg.append("text").attr("class", "viz-name spz-cat").style("visibility", "hidden");
    const labW = Math.ceil(d3.max(CATS, (c) => probe.text(c).node().getComputedTextLength())) + 22;
    probe.remove();
    const m = { top: 26, right: narrow ? 10 : 18, bottom: 48, left: labW };
    const x = d3.scaleLinear().domain([0, X_MAX]).range([m.left, W - m.right]);
    const gap = 0.45;
    const rowH = (H - m.top - m.bottom) / (CATS.length + gap);
    const rowY = (c) => m.top + rowH * (c + (c >= 2 ? gap : 0));
    const barH = Math.min(24, rowH * 0.56);
    Object.assign(G, { m, x, rowH, rowY, barH });

    docField.attr("x", m.left).attr("y", m.top).attr("width", W - m.left - m.right).attr("height", H - m.top - m.bottom)
      .attr("fill", T.field);
    const ticks = [0, 0.5, 1, 1.5];
    docGrid.selectAll("line").data(ticks).join("line")
      .attr("x1", (d) => x(d)).attr("x2", (d) => x(d)).attr("y1", m.top).attr("y2", H - m.bottom)
      .attr("stroke", T.grid).attr("stroke-width", 1).attr("shape-rendering", "crispEdges");
    docAxis.attr("transform", `translate(0,${H - m.bottom})`)
      .call(d3.axisBottom(x).tickValues(ticks).tickFormat((d) => (d === 1 ? "1×" : d3.format("~g")(d)))
        .tickSizeOuter(0).tickSize(5));
    docAxis.select(".domain").attr("stroke", T.spine);
    docAxis.selectAll(".tick line").attr("stroke", T.spine);
    docAxis.selectAll(".tick text").attr("fill", T.ink).attr("dy", "0.9em");
    docSpine.attr("x1", m.left).attr("x2", m.left).attr("y1", m.top).attr("y2", H - m.bottom)
      .attr("stroke", T.spine).attr("shape-rendering", "crispEdges");
    docAxisLabel.attr("x", x(X_MAX / 2)).attr("y", H - 8).attr("fill", T.ink)
      .text(narrow ? "Normalized Firing" : "Normalized Firing (Top-Context Share ÷ Corpus Share)");

    docRule.attr("x1", x(1)).attr("x2", x(1)).attr("y1", m.top - 4).attr("y2", H - m.bottom)
      .attr("stroke", T.ink).attr("stroke-width", 1.25).attr("shape-rendering", "crispEdges");
    const sideTxt = narrow ? ["◂ Less", "More ▸"] : ["◂ Less Than Corpus Rate", "More Than Corpus Rate ▸"];
    docSide.selectAll("text").data(sideTxt).join("text")
      .attr("class", "viz-note")
      .attr("x", (d, i) => x(1) + (i ? 7 : -7)).attr("y", m.top - 9)
      .attr("text-anchor", (d, i) => (i ? "start" : "end"))
      .style("fill", T.ink2)
      .text((d) => d);

    // rows: label + hit area (focusable)
    const rows = docRows.selectAll("g.spz-row").data(CATS).join((enter) => {
      const g = enter.append("g").attr("class", "spz-row").attr("tabindex", 0).attr("role", "listitem");
      g.append("rect").attr("class", "spz-hit").attr("fill", "transparent");
      g.append("rect").attr("class", "spz-focus").attr("fill", "none").attr("rx", 3);
      g.append("text").attr("class", "viz-name spz-cat").attr("text-anchor", "end").attr("dy", "0.35em");
      return g;
    });
    rows.select(".spz-hit").attr("x", 0).attr("y", (d, c) => rowY(c)).attr("width", W).attr("height", rowH);
    rows.select(".spz-focus").attr("x", 2).attr("y", (d, c) => rowY(c) + 2)
      .attr("width", W - 4).attr("height", rowH - 4);
    rows.select(".spz-cat").attr("x", m.left - 10).attr("y", (d, c) => rowY(c) + rowH / 2).text((d) => d);
    rows.on("pointerenter pointermove", (ev, d) => showDocTip(ev, CATS.indexOf(d)))
      .on("pointerleave", hideTip)
      .on("focus", (ev, d) => showDocTip(ev, CATS.indexOf(d), true))
      .on("blur", hideTip);
    docRows.attr("role", "list").attr("aria-label", "Categories");

    docBars.selectAll("rect").data(CATS).join("rect").attr("rx", 2);
    docGhosts.selectAll("rect").data(CATS).join("rect").attr("rx", 2).attr("fill", "none")
      .attr("stroke-dasharray", "3 2.5").attr("stroke-width", 1.25);
    docGhostEnds.selectAll("path").data(CATS).join("path").attr("stroke-width", 1.5).attr("fill", "none");
    docWhisk.selectAll("line").data(CATS).join("line").attr("stroke-width", 1.5).attr("stroke-linecap", "butt");

    // ---------- depth view
    const dLab = narrow ? 56 : 76;
    const dm = { top: 14, right: narrow ? 10 : 18, bottom: 48, left: dLab };
    const cw = (W - dm.left - dm.right) / NBIN;
    const ch = (H - dm.top - dm.bottom) / P.models.length;
    const dx = d3.scaleLinear().domain([0, 1]).range([dm.left, W - dm.right]);
    Object.assign(G, { dm, cw, ch, dx });
    depField.attr("x", dm.left).attr("y", dm.top).attr("width", W - dm.left - dm.right)
      .attr("height", H - dm.top - dm.bottom).attr("fill", T.field);
    depAxis.attr("transform", `translate(0,${H - dm.bottom})`)
      .call(d3.axisBottom(dx).tickValues(narrow ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1])
        .tickFormat(d3.format("~g")).tickSizeOuter(0).tickSize(5));
    depAxis.select(".domain").attr("stroke", T.spine);
    depAxis.selectAll(".tick line").attr("stroke", T.spine);
    depAxis.selectAll(".tick text").attr("fill", T.ink).attr("dy", "0.9em");
    depSpine.attr("x1", dm.left).attr("x2", dm.left).attr("y1", dm.top).attr("y2", H - dm.bottom)
      .attr("stroke", T.spine).attr("shape-rendering", "crispEdges");
    depAxisLabel.attr("x", dx(0.5)).attr("y", H - 8).attr("fill", T.ink).text("Normalized Depth");
    depEnds.selectAll("text").data(["First Layer", "Last Layer"]).join("text")
      .attr("class", "viz-note").style("fill", T.ink2)
      .attr("x", (d, i) => (i ? dx(1) : dx(0))).attr("y", H - 8)
      .attr("text-anchor", (d, i) => (i ? "end" : "start"))
      .style("display", narrow ? "none" : null)
      .text((d) => d);
    depRowLabels.selectAll("text").data(DEPTH_SIZES).join("text")
      .attr("class", "viz-name").attr("text-anchor", "end").attr("dy", "0.35em")
      .attr("x", dm.left - 10).attr("y", (d, i) => dm.top + ch * (i + 0.5)).style("fill", T.ink)
      .text((d) => d);

    const heat = d3.scaleSequential()
      .domain([0, Math.ceil(DEPTH_MAX * 20) / 20])
      .interpolator(d3.interpolateRgbBasis([T.rosTint, T.ros, T.heatHi]));
    G.heat = heat;
    const cells = [];
    P.fraction.forEach((row, r) => row.forEach((v, b) => cells.push({ r, b, v })));
    depCells.selectAll("rect").data(cells).join("rect")
      .attr("x", (d) => dm.left + d.b * cw + 1).attr("y", (d) => dm.top + d.r * ch + 1)
      .attr("width", Math.max(1, cw - 2)).attr("height", Math.max(1, ch - 2))
      .attr("fill", (d) => heat(d.v));
    depHit.attr("x", dm.left).attr("y", dm.top).attr("width", W - dm.left - dm.right).attr("height", H - dm.top - dm.bottom)
      .on("pointermove", (ev) => {
        const [px, py] = d3.pointer(ev, svg.node());
        const b = clamp(Math.floor((px - dm.left) / cw), 0, NBIN - 1);
        const r = clamp(Math.floor((py - dm.top) / ch), 0, P.models.length - 1);
        showDepthTip(ev, r, b);
      })
      .on("pointerleave", () => { hideTip(); depCells.selectAll("rect").attr("stroke", null); });

    buildTrack();
  }

  // ------------------------------------------------------------------ draw
  function drawDoc() {
    const S = current();
    shown = S;
    const { x, rowY, rowH, barH } = G;
    const y0 = (c) => rowY(c) + (rowH - barH) / 2;
    docBars.selectAll("rect")
      .attr("x", (d, c) => x(Math.min(1, S.v[c])))
      .attr("width", (d, c) => Math.max(1, Math.abs(x(S.v[c]) - x(1))))
      .attr("y", (d, c) => y0(c)).attr("height", barH)
      .attr("fill", (d, c) => S.fill[c]);
    docGhosts.selectAll("rect")
      .attr("x", (d, c) => x(Math.min(1, S.ghost[c])))
      .attr("width", (d, c) => Math.max(1, Math.abs(x(S.ghost[c]) - x(1))))
      .attr("y", (d, c) => y0(c) - 0.5).attr("height", barH + 1)
      .attr("stroke", T.ink).attr("opacity", 0.55 * S.gOp);
    // caliper notches just outside the bar, so they never cross the CI whisker
    docGhostEnds.selectAll("path")
      .attr("d", (d, c) => {
        const gx = x(S.ghost[c]), t = y0(c), bt = y0(c) + barH;
        return `M${gx},${t - 5}V${t + 1}M${gx},${bt - 1}V${bt + 5}`;
      })
      .attr("stroke", T.ink).attr("opacity", 0.75 * S.gOp);
    docWhisk.selectAll("line")
      .attr("x1", (d, c) => x(S.lo[c])).attr("x2", (d, c) => x(S.hi[c]))
      .attr("y1", (d, c) => rowY(c) + rowH / 2).attr("y2", (d, c) => rowY(c) + rowH / 2)
      .attr("stroke", T.ink).attr("opacity", 0.6 * S.wOp);
    const txt = st.set === "rosetta" ? T.rosText : T.nonText;
    docRows.selectAll(".spz-cat").style("fill", (d, c) => (SPECIAL[c] ? txt : T.ink));
    docRows.selectAll(".spz-focus").attr("stroke", T.ink2);
    drawHead();
    drawTrack();
  }

  function drawDepth() {
    const p = st.depthP;
    depCells.selectAll("rect").attr("opacity", (d) => clamp(p * (NBIN + 5) - d.b - d.r * 0.35, 0, 1) ** 1.5);
  }

  function drawHead() {
    const F = FAM[st.fam];
    key.selectAll("*").remove();
    if (st.view === "doc") {
      const i = Math.round(clamp(st.s, 0, F.sizes.length - 1));
      titleModel.text(`${F.name}-${F.sizes[i]}`);
      titleSet.attr("class", `spz-setname ${st.set === "rosetta" ? "viz-t-rosetta" : "viz-t-nonrosetta"}`)
        .text(st.set === "rosetta" ? "Rosetta Neurons" : "Random Non-Rosetta Neurons");
      const k = key.append("span").attr("class", "spz-keyitem");
      const ks = k.append("svg").attr("width", 22).attr("height", 14).attr("viewBox", "0 0 22 14");
      ks.append("rect").attr("x", 1).attr("y", 2).attr("width", 19).attr("height", 10).attr("rx", 2)
        .attr("fill", "none").attr("stroke", T.ink).attr("stroke-opacity", 0.55)
        .attr("stroke-dasharray", "3 2.5").attr("stroke-width", 1.25);
      ks.append("path").attr("d", "M20,-1V3M20,11V15").attr("fill", "none")
        .attr("stroke", T.ink).attr("stroke-opacity", 0.7).attr("stroke-width", 1.5);
      k.append("span").text(`${F.name}-${F.sizes[0]}`);
      if (st.set === "random") {
        const w = key.append("span").attr("class", "spz-keyitem");
        w.append("svg").attr("width", 22).attr("height", 12).attr("viewBox", "0 0 22 12")
          .append("line").attr("x1", 1).attr("x2", 21).attr("y1", 6).attr("y2", 6)
          .attr("stroke", T.ink).attr("stroke-opacity", 0.6).attr("stroke-width", 1.5);
        w.append("span").text("95% CI");
      }
    } else {
      titleModel.text("Pythia");
      titleSet.attr("class", "spz-setname viz-t-rosetta").text("Where Rosetta Neurons Sit");
      const k = key.append("span").attr("class", "spz-keyitem spz-ramp");
      const [d0, d1] = G.heat.domain();
      k.append("span").text("0%");
      const gid = ctx.uid("ramp");
      const s = k.append("svg").attr("width", 84).attr("height", 10).attr("viewBox", "0 0 84 10");
      const lg = s.append("defs").append("linearGradient").attr("id", gid);
      d3.range(0, 1.0001, 0.125).forEach((t) => lg.append("stop").attr("offset", t)
        .attr("stop-color", G.heat(d0 + (d1 - d0) * t)));
      s.append("rect").attr("width", 84).attr("height", 10).attr("rx", 2).attr("fill", `url(#${gid})`);
      k.append("span").text(`${Math.round(d1 * 100)}%`);
    }
  }

  // ------------------------------------------------------------------ scrubber
  function buildTrack() {
    const F = FAM[st.fam];
    const n = F.sizes.length;
    track.attr("aria-label", `${F.name} model size`).attr("aria-valuemin", 0).attr("aria-valuemax", n - 1);
    // stops are decorative; the track (role=slider) owns every pointer and key event
    stopsG.attr("aria-hidden", "true");
    stopsG.selectAll("span.spz-stop").data(F.sizes, (d) => `${st.fam}-${d}`).join((e) => {
      const b = e.append("span").attr("class", "spz-stop");
      b.append("span").attr("class", "spz-dot");
      b.append("span").attr("class", "spz-lab");
      return b;
    })
      .style("left", (d, i) => `calc(var(--spz-pad) + (100% - 2 * var(--spz-pad)) * ${i / (n - 1)})`)
      .select(".spz-lab").text((d) => d);
  }

  function drawTrack() {
    const F = FAM[st.fam], n = F.sizes.length;
    const f = clamp(st.s, 0, n - 1) / (n - 1);
    const pos = `calc(var(--spz-pad) + (100% - 2 * var(--spz-pad)) * ${f})`;
    handle.style("left", pos);
    railOn.style("width", `calc((100% - 2 * var(--spz-pad)) * ${f})`);
    const i = Math.round(clamp(st.s, 0, n - 1));
    stopsG.selectAll("span.spz-stop").classed("is-on", (d, j) => j === i).classed("is-past", (d, j) => j <= st.s + 1e-6);
    track.attr("aria-valuenow", i).attr("aria-valuetext", `${F.name}-${F.sizes[i]}`);
    const atEnd = st.s >= n - 1 - 1e-6;
    playBtn.html(st.playing
      ? `<svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true"><rect x="1" y="1" width="3" height="10" fill="currentColor"/><rect x="6" y="1" width="3" height="10" fill="currentColor"/></svg><span>Pause</span>`
      : atEnd
        ? `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M12.6 1.6v3.1H9.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Replay</span>`
        : `<svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true"><path d="M1.5 1v10l8-5z" fill="currentColor"/></svg><span>Play</span>`)
      .attr("aria-label", st.playing ? "Pause" : atEnd ? "Replay growth from the smallest model" : "Play growth across model sizes");
  }

  function sFromPointer(ev) {
    const r = track.node().getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(track.node()).getPropertyValue("--spz-pad")) || 20;
    const f = clamp((ev.clientX - r.left - pad) / (r.width - 2 * pad), 0, 1);
    return f * (nSizes() - 1);
  }
  // click = glide to the nearest size; drag (> 3px) = scrub continuously, snap on release
  let press = null;
  track.on("pointerdown", (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    stop();
    press = { x: ev.clientX, drag: false };
    track.node().setPointerCapture(ev.pointerId);
  }).on("pointermove", (ev) => {
    if (!press) return;
    if (!press.drag && Math.abs(ev.clientX - press.x) > 3) { press.drag = true; cancelS(); }
    if (press.drag) { st.s = sFromPointer(ev); drawDoc(); }
  }).on("pointerup", (ev) => {
    if (!press) return;
    const p = press; press = null;
    tweenS(Math.round(p.drag ? st.s : sFromPointer(ev)), p.drag ? 260 : 520);
  }).on("pointercancel", () => {
    if (!press) return;
    press = null; tweenS(Math.round(st.s), 260);
}).on("keydown", (ev) => {
    const n = nSizes(), i = Math.round(st.s);
    let to = null;
    if (ev.key === "ArrowRight" || ev.key === "ArrowUp") to = Math.min(n - 1, i + 1);
    else if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") to = Math.max(0, i - 1);
    else if (ev.key === "Home") to = 0;
    else if (ev.key === "End") to = n - 1;
    else if (ev.key === " " || ev.key === "Enter") { ev.preventDefault(); togglePlay(); return; }
    if (to === null) return;
    ev.preventDefault(); stop(); tweenS(to, 420);
  });

  let cancelS = () => {};
  function tweenS(to, ms = 520) {
    cancelS();
    const from = st.s;
    if (Math.abs(from - to) < 1e-6) { st.s = to; drawDoc(); announce(); return; }
    cancelS = ctx.animate(ms, (k) => { st.s = from + (to - from) * k; drawDoc(); },
      { ease: smoothstep, onDone: () => { st.s = to; drawDoc(); announce(); } });
  }

  // ------------------------------------------------------------------ play
  let raf = 0;
  const MOVE = 760, HOLD = 420;
  function play() {
    const n = nSizes();
    cancelS();
    if (ctx.reducedMotion) { st.s = n - 1; drawDoc(); announce(); return; }
    if (st.s >= n - 1 - 1e-6) st.s = 0;
    st.playing = true;
    let a = st.s, b = Math.min(n - 1, Math.floor(st.s + 1e-6) + 1), t0 = null;
    const tick = (now) => {
      if (!st.playing) return;
      if (t0 === null) t0 = now;
      const t = now - t0;
      if (t < MOVE) st.s = a + (b - a) * smoothstep(t / MOVE);
      else {
        st.s = b;
        if (b >= n - 1) { st.playing = false; drawDoc(); announce(); return; }
        if (t >= MOVE + HOLD) { a = b; b = b + 1; t0 = now; }
      }
      drawDoc();
      raf = requestAnimationFrame(tick);
    };
    drawDoc();
    raf = requestAnimationFrame(tick);
  }
  function stop() {
    if (!st.playing) return;
    st.playing = false; cancelAnimationFrame(raf);
    tweenS(Math.round(st.s), 260);
  }
  function togglePlay() { if (st.playing) stop(); else play(); }
  playBtn.on("click", togglePlay);

  // ------------------------------------------------------------------ toggles
  function setFam(f) {
    const n0 = nSizes(), frac = clamp(st.s, 0, n0 - 1) / (n0 - 1);
    const wasPlaying = st.playing;
    st.playing = false; cancelAnimationFrame(raf); cancelS();
    st.fam = f;
    st.s = Math.round(frac * (nSizes() - 1));
    buildTrack(); syncFam(); startTrans();
    if (wasPlaying) play();
  }
  function setSet(s) {
    st.set = s; syncSet(); startTrans();
  }
  let cancelDepth = () => {};
  function setView(v) {
    st.view = v; syncView(); applyView(true);
  }
  function applyView(animate) {
    const doc = st.view === "doc";
    hideTip();
    root.classed("is-depth", !doc);
    gDoc.style("opacity", doc ? 1 : 0).style("pointer-events", doc ? null : "none").attr("aria-hidden", doc ? null : "true");
    gDepth.style("opacity", doc ? 0 : 1).style("pointer-events", doc ? "none" : null).attr("aria-hidden", doc ? "true" : null);
    controls.selectAll(".spz-seg-fam, .spz-seg-set, .spz-play").style("display", doc ? null : "none");
    scale.style("display", doc ? null : "none");
    svgTitle.text(doc
      ? "Horizontal bars: normalized firing of each document category relative to its corpus share, for the selected model size."
      : "Heatmap: share of Pythia Rosetta Neurons in each of 12 normalized-depth bins, one row per model size.");
    if (!doc) {
      cancelDepth();
      if (animate && !ctx.reducedMotion) {
        st.depthP = 0; drawDepth();
        cancelDepth = ctx.animate(1100, (k) => { st.depthP = k; drawDepth(); }, { ease: (t) => t });
      } else { st.depthP = 1; drawDepth(); }
    }
    drawHead();
    if (doc) drawDoc();
  }

  // ------------------------------------------------------------------ tooltips + live text
  function placeTip(ev, anchorEl) {
    const sr = stage.getBoundingClientRect();
    let px, py;
    if (ev && ev.clientX != null && ev.type !== "focus") { px = ev.clientX - sr.left; py = ev.clientY - sr.top; }
    else {
      const r = anchorEl.getBoundingClientRect();
      px = r.left - sr.left + G.x(1.25); py = r.top - sr.top + r.height / 2;
    }
    const tw = tip.node().offsetWidth, th = tip.node().offsetHeight;
    let lx = px + 14, ly = py - th - 10;
    if (lx + tw > sr.width - 4) lx = Math.max(4, px - tw - 14);
    if (ly < 4) ly = py + 16;
    tip.style("left", `${lx}px`).style("top", `${ly}px`).classed("is-on", true);
  }
  function hideTip() { tip.classed("is-on", false); }
  function showDocTip(ev, c, isFocus) {
    const F = FAM[st.fam], S = F[st.set], n = F.sizes.length;
    const i = Math.round(clamp(st.s, 0, n - 1));
    const v = S.values[i][c];
    const hueCls = st.set === "rosetta" ? "viz-t-rosetta" : "viz-t-nonrosetta";
    const who = st.set === "rosetta" ? "Rosetta" : "Random non-Rosetta";
    let html = `<b>${CATS[c]}</b> · ${F.name}-${F.sizes[i]}<br>`
      + `<span class="${hueCls}">${who}</span>: <span class="viz-num">${fmt2(v)}×</span> corpus rate`;
    if (S.ci_low) html += `<br>95% CI ${fmt2(S.ci_low[i][c])}–${fmt2(S.ci_high[i][c])}`;
    if (i > 0) html += `<br>${F.name}-${F.sizes[0]}: ${fmt2(S.values[0][c])}×`;
    html += `<br><span class="spz-dim">${pct(SHARE[c])} of corpus tokens</span>`;
    tip.html(html);
    placeTip(isFocus ? null : ev, ev.currentTarget);
  }
  function layersIn(L, b) {
    const lo = b / NBIN, hi = (b + 1) / NBIN, out = [];
    for (let l = 0; l < L; l++) {
      const d = l / (L - 1);
      if (d >= lo - 1e-9 && (d < hi - 1e-9 || (b === NBIN - 1 && d <= 1 + 1e-9))) out.push(l + 1);
    }
    return out;
  }
  function showDepthTip(ev, r, b) {
    const v = P.fraction[r][b], L = P.n_layers[r], ls = layersIn(L, b), fromLabels = P.row_matches_paper_2dp?.[r] == null;
    const lay = ls.length === 0 ? "no layer" : ls.length === 1 ? `Layer ${ls[0]}` : `Layers ${ls[0]}–${ls[ls.length - 1]}`;
    let html = `<b>${P.models[r]}</b> · ${lay} of ${L}<br>`
      + `<span class="viz-num">${pct(v)}</span> of its <span class="viz-t-rosetta">Rosetta Neurons</span>`;
    if (fromLabels) html += `<br><span class="spz-dim">Paper cell label (2 dp)</span>`;
    tip.html(html);
    depCells.selectAll("rect").attr("stroke", (d) => (d.r === r && d.b === b ? T.ink : null)).attr("stroke-width", 1.5);
    placeTip(ev);
  }
  let liveTimer = 0;
  function announce() {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      if (st.view !== "doc") return;
      const F = FAM[st.fam], S = F[st.set], i = Math.round(clamp(st.s, 0, F.sizes.length - 1));
      const who = st.set === "rosetta" ? "Rosetta neurons" : "Random non-Rosetta neurons";
      live.text(`${F.name}-${F.sizes[i]}, ${who}: ` + CATS.map((c, j) => `${c} ${fmt2(S.values[i][j])}`).join(", ") + ".");
    }, 250);
  }

  // ------------------------------------------------------------------ go
  function render() {
    layout();
    syncView(); syncFam(); syncSet();
    applyView(false);
  }
  render();

  // Autoplay once on first view: hold the smallest model, then grow.
  ctx.onVisible(() => {
    if (ctx.reducedMotion || st.view !== "doc" || st.s > 0) return;
    setTimeout(() => { if (!st.playing && st.s === 0 && st.view === "doc") play(); }, 700);
  }, { threshold: 0.5 });

  ctx.onMotionPref((reduced) => { if (reduced && st.playing) { st.playing = false; cancelAnimationFrame(raf); st.s = nSizes() - 1; drawDoc(); } });

  return { render };
}
