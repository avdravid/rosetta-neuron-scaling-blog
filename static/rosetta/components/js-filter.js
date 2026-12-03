/**
 * js-filter — Section 5.3 / Appendix F: one Rosetta Neuron as a data filter.
 *
 * DATA (no invented values):
 *  - static/rosetta/data/js_filtering.json
 *      table1[]        Base 6.73; Random F1 0.06, PPL 3.59 +- 0.07; Non-Rosetta 0.09, 3.23 +- 0.07;
 *                      Rosetta 0.98, 3.02 +- 0.05; Oracle 1.00, 3.01 +- 0.04   (paper Table 1)
 *      baselines_f1[]  Pythia-6.9B prompting 0.983 -> 0.98; DSIR 0.8316 -> 0.83  (paper Table 6)
 *      early_exit      178.8 vs 89.0 doc/s, 2.01x
 *    The JSON also holds repo-only counts (DSIR seed count, early-exit document count, pool size) that the
 *    camera-ready does not print; they are deliberately NOT displayed.
 *      neurons         Pythia-6.9B L16/U11168 (Rosetta), L16/U12873 (non-Rosetta)
 *    All of these match paper_facts.md (camera-ready Table 1 / Table 6 / App F). Values are read from the
 *    JSON at runtime and rounded to the paper's two decimals.
 *  - Code snippets: verbatim from the camera-ready Appendix F, as printed in paper_facts.md
 *    (Rosetta Neuron-Filtered Function #3, label JavaScript; Non-Rosetta Neuron-Filtered Function #2, label PHP).
 *  - Pythia-6.9B depth (32 blocks, neuron at block 16): paper_facts.md ("Layer 16 of 32"); the json note says
 *    the neuron path runs layers 0-16 only, with no LM head. The block strip is a SCHEMATIC of that fact
 *    (equal time per block is illustrative); only the two throughput numbers are measured.
 */

export const css = true;

const NS = "http://www.w3.org/2000/svg";

const SNIPPETS = {
  rosetta: {
    lang: "js",
    label: "JavaScript",
    fn: "Filtered Function #3",
    code: `function forEach(f, arr) {
  if (NATIVE_ARRAY_FOREACH) {
    if (arr) {
      NATIVE_ARRAY_FOREACH.call(arr, f);
    }

    return;
  }

  for (var i = 0; i < arr.length; i++) {
    f(arr[i], i, arr);
  }
}`,
  },
  nonrosetta: {
    lang: "php",
    label: "PHP",
    fn: "Filtered Function #2",
    code: `private function parsePhpValue($key, $value, array &$result)
{
    $node =& $result;
    $keyBuffer = '';

    for ($i = 0, $t = strlen($key); $i < $t; $i++) {
        switch ($key[$i]) {
            case '[':
                if ($keyBuffer) {
                    $this->prepareNode($node, $keyBuffer);
                    $node =& $node[$keyBuffer];
                    $keyBuffer = '';
                }
                break;
            case ']':
                $k = $this->cleanKey($node, $keyBuffer);
                $this->prepareNode($node, $k);
                $node =& $node[$k];
                $keyBuffer = '';
                break;
            default:
                $keyBuffer .= $key[$i];
                break;
        }
    }

    if (isset($node)) {
        $node = $value;
    } else {
        $node = $value;
    }
}`,
  },
};

const KEYWORDS = {
  js: new Set(["function", "if", "else", "return", "for", "var", "let", "const", "new", "this", "while"]),
  php: new Set(["private", "public", "function", "array", "for", "foreach", "switch", "case", "break",
    "default", "if", "else", "isset", "return"]),
};

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Tiny tokenizer: keywords, function names, constants, strings, numbers, punctuation. */
function highlightLine(line, lang) {
  const re = /(\$\w+)|('(?:[^'\\]|\\.)*')|(\b\d+\b)|([A-Za-z_]\w*)|(\s+)|([^\sA-Za-z_0-9$'])/g;
  let out = "", m;
  while ((m = re.exec(line))) {
    const [tok, v, s, n, id, ws, p] = m;
    if (v) out += `<span class="t-v">${esc(tok)}</span>`;
    else if (s) out += `<span class="t-s">${esc(tok)}</span>`;
    else if (n) out += `<span class="t-n">${esc(tok)}</span>`;
    else if (id) {
      const rest = line.slice(re.lastIndex);
      if (KEYWORDS[lang].has(id)) out += `<span class="t-k">${esc(tok)}</span>`;
      else if (/^\s*\(/.test(rest)) out += `<span class="t-f">${esc(tok)}</span>`;
      else if (/^[A-Z][A-Z0-9_]+$/.test(id)) out += `<span class="t-c">${esc(tok)}</span>`;
      else out += esc(tok);
    } else if (ws) out += tok;
    else if (p) out += `<span class="t-p">${esc(tok)}</span>`;
  }
  return out;
}

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const easeOutQuad = (t) => 1 - Math.pow(1 - clamp01(t), 2);
const smoothstep = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const seg = (ms, a, dur) => clamp01((ms - a) / dur);

export default async function mount(stage, ctx) {
  const [d3, J] = await Promise.all([ctx.d3(), ctx.data("js_filtering.json")]);

  // ---- data ------------------------------------------------------------------
  const r2 = (v) => Math.round(v * 100) / 100;
  const t1 = Object.fromEntries(J.table1.map((d) => [d.method, d]));
  const bl = (re) => J.baselines_f1.find((d) => re.test(d.method));
  const nR = J.neurons.rosetta, nN = J.neurons.non_rosetta;
  const idR = `L${nR.layer}/U${nR.unit}`, idN = `L${nN.layer}/U${nN.unit}`;
  const dsir = bl(/^DSIR/), prompt = bl(/prompting/i);
  const BASE = t1["Base model"].ppl;
  const EX = J.early_exit;

  const ROWS = [
    { key: "oracle", name: "Oracle", short: "Oracle", cls: "is-ref",
      f1: r2(t1.Oracle.f1), ppl: t1.Oracle.ppl, ci: t1.Oracle.ppl_ci95,
      desc: "Ground-truth language labels" },
    { key: "rosetta", name: "Rosetta Neuron", short: "Rosetta", cls: "is-rosetta",
      f1: r2(t1.Rosetta.f1), ppl: t1.Rosetta.ppl, ci: t1.Rosetta.ppl_ci95,
      desc: `${nR.model} ${idR}, mean activation over the function` },
    { key: "prompting", name: "Prompting", short: "Prompting", cls: "is-base",
      f1: r2(prompt.f1), ppl: null,
      desc: `${nR.model} zero-shot, label log-probability` },
    { key: "dsir", name: "DSIR", short: "DSIR", cls: "is-base",
      f1: r2(dsir.f1), ppl: null,
      desc: "Importance resampling toward JavaScript examples" },
    { key: "nonrosetta", name: "Non-Rosetta Neuron", short: "Non-Rosetta", cls: "is-nonrosetta",
      f1: r2(t1["Non-Rosetta"].f1), ppl: t1["Non-Rosetta"].ppl, ci: t1["Non-Rosetta"].ppl_ci95,
      desc: `${nN.model} ${idN}, same layer, not a Rosetta Neuron` },
    { key: "random", name: "Random", short: "Random", cls: "is-base",
      f1: r2(t1.Random.f1), ppl: t1.Random.ppl, ci: t1.Random.ppl_ci95,
      desc: `Uniform sample at the same ${(J.setup.budget_tokens / 1e6).toFixed(0)}M-token budget` },
  ];
  const PPL_ROWS = ROWS.filter((r) => r.ppl != null);

  const DOM_FULL = [2.75, 7.0];   // [2.5, 7] below 720px so the 3.01 label clears the spine
  const DOM_ZOOM = [2.9, 3.7];

  // ---- static DOM ----------------------------------------------------------------
  const root = document.createElement("div");
  root.className = "jsf";
  stage.appendChild(root);

  const results = document.createElement("div");
  results.className = "jsf-results";
  root.appendChild(results);

  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "jsf-svg");
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label",
    `Filtering results. Selection F1: ${ROWS.map((r) => `${r.name} ${r.f1.toFixed(2)}`).join(", ")}. ` +
    `JavaScript test perplexity after continued pretraining (base model ${BASE.toFixed(2)}): ` +
    PPL_ROWS.map((r) => `${r.name} ${r.ppl.toFixed(2)} plus or minus ${r.ci.toFixed(2)}`).join(", ") + ".");
  results.appendChild(svg);

  // zoom toggle (positioned over the perplexity panel's title row)
  const zoomSeg = document.createElement("div");
  zoomSeg.className = "viz-seg jsf-zoom";
  zoomSeg.setAttribute("role", "group");
  zoomSeg.setAttribute("aria-label", "Perplexity axis range");
  const zoomBtns = [["Full Range", false], ["Zoom In", true]].map(([txt, z]) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = txt;
    b.setAttribute("aria-pressed", String(!z));
    b.addEventListener("click", () => setZoom(z));
    zoomSeg.appendChild(b);
    return b;
  });
  results.appendChild(zoomSeg);

  const tip = document.createElement("div");
  tip.className = "viz-tooltip jsf-tip";
  tip.setAttribute("role", "status");
  results.appendChild(tip);

  const costSvg = document.createElementNS(NS, "svg");
  costSvg.setAttribute("class", "jsf-cost");
  costSvg.setAttribute("role", "img");
  costSvg.setAttribute("aria-label",
    `Scoring throughput: prompting runs all 32 blocks of ` +
    `${nR.model} plus the LM head, ${EX.prompt_docs_per_s.toFixed(1)} documents per second; the Rosetta Neuron ` +
    `sits in block 16, so scoring stops there, ${EX.neuron_docs_per_s.toFixed(1)} documents per second ` +
    `(${EX.speedup.toFixed(2)} times faster).`);
  root.appendChild(costSvg);

  // code panel
  const code = document.createElement("div");
  code.className = "jsf-code";
  code.innerHTML = `
    <div class="jsf-code-top">
      <div class="jsf-code-title">Retrieved Code</div>
      <div class="viz-seg jsf-codeseg" role="group" aria-label="Which neuron's retrieved function to show"></div>
    </div>
    <div class="jsf-code-head"></div>
    <div class="jsf-code-box" tabindex="0"><pre class="jsf-pre"></pre></div>`;
  root.appendChild(code);
  const codeSeg = code.querySelector(".jsf-codeseg");
  const codeHead = code.querySelector(".jsf-code-head");
  const codeBox = code.querySelector(".jsf-code-box");
  const pre = code.querySelector(".jsf-pre");
  const codeBtns = [["rosetta", "Rosetta Neuron"], ["nonrosetta", "Non-Rosetta Neuron"]].map(([k, txt]) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = txt; b.dataset.k = k;
    b.addEventListener("click", () => showCode(k, true));
    codeSeg.appendChild(b);
    return b;
  });
  codeSeg.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const next = codeKey === "rosetta" ? "nonrosetta" : "rosetta";
    showCode(next, true);
    codeBtns.find((b) => b.dataset.k === next).focus();
    e.preventDefault();
  });

  let codeKey = "rosetta";
  let codeSwap = null;
  function fillCode(k) {
    const S = SNIPPETS[k];
    const isR = k === "rosetta";
    code.dataset.k = k;
    codeHead.innerHTML = `
      <span class="viz-chip ${isR ? "viz-chip--rosetta" : "viz-chip--nonrosetta"}">${isR ? idR : idN}</span>
      <span class="jsf-code-who">${nR.model}, ${isR ? "Rosetta Neuron" : "Non-Rosetta Neuron"} &middot; ${S.fn}</span>
      <span class="jsf-code-label"><span class="jsf-code-label-k">Label</span>
        <span class="viz-chip ${isR ? "viz-chip--rosetta" : "viz-chip--nonrosetta"}">${S.label}</span></span>`;
    pre.innerHTML = S.code.split("\n").map((ln, i) =>
      `<span class="jsf-ln"><span class="jsf-no" aria-hidden="true">${i + 1}</span>${highlightLine(ln, S.lang) || " "}</span>`
    ).join("");
    codeBox.setAttribute("aria-label", `${S.label} function retrieved by the ${isR ? "Rosetta" : "non-Rosetta"} neuron ${isR ? idR : idN}`);
    codeBox.scrollTop = 0;
    updateFade();
  }
  function showCode(k, animate) {
    if (k === codeKey && pre.innerHTML) return;
    codeKey = k;
    codeBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === k)));
    if (codeSwap) { clearTimeout(codeSwap); codeSwap = null; }
    if (!animate || ctx.reducedMotion) { fillCode(k); return; }
    code.classList.add("is-swapping");
    codeSwap = setTimeout(() => {
      fillCode(k);
      code.classList.remove("is-swapping");
      codeSwap = null;
    }, 170);
  }
  function updateFade() {
    const more = codeBox.scrollHeight - codeBox.clientHeight - codeBox.scrollTop > 4;
    codeBox.classList.toggle("has-more", more);
  }
  codeBox.addEventListener("scroll", updateFade, { passive: true });
  codeBtns[0].setAttribute("aria-pressed", "true");
  codeBtns[1].setAttribute("aria-pressed", "false");
  fillCode("rosetta");

  // ---- state ------------------------------------------------------------------
  const anim = !(ctx.reducedMotion || ctx.static);
  let mainMs = anim ? 0 : Infinity;     // timeline of the results build
  let costMs = anim ? 0 : Infinity;     // timeline of the block strip
  let zoomT = 0, zoomed = false, cancelZoom = null;
  let G = null;                          // geometry + selections from the last render

  // ---- render -----------------------------------------------------------------
  function render() {
    const W = Math.max(300, ctx.width());
    const wide = W >= 720;
    const lab = (r) => (wide ? r.name : r.short);
    const labelW = wide ? 148 : 92;
    const rowH = wide ? 32 : 30;
    const barH = 14;
    const titleY = 18;
    const top = 58;                    // first row's top
    const axisH = 34;
    const rightPad = 10;

    const s = d3.select(svg);
    s.selectAll("*").remove();
    const defs = s.append("defs");

    let f1x0, f1x1, px0, px1, f1Top, pTop, f1Rows, pRows, H, pTitleX;
    if (wide) {
      const gap = 44;
      const avail = W - labelW - gap - rightPad;
      const fW = Math.round(avail * 0.37);
      f1x0 = labelW; f1x1 = labelW + fW - 34;              // 34px of room for "1.00"
      px0 = labelW + fW + gap; px1 = W - rightPad;
      f1Top = pTop = top;
      f1Rows = ROWS; pRows = ROWS;
      H = top + ROWS.length * rowH + axisH;
      pTitleX = px0;
    } else {
      f1x0 = labelW; f1x1 = W - 40;
      px0 = labelW; px1 = W - rightPad;
      f1Top = top; f1Rows = ROWS;
      pTop = f1Top + ROWS.length * rowH + axisH + top + 8;
      pRows = PPL_ROWS;
      H = pTop + PPL_ROWS.length * rowH + axisH;
      pTitleX = 0;
    }
    s.attr("width", W).attr("height", H).attr("viewBox", `0 0 ${W} ${H}`);

    // -- F1 panel
    const xF = d3.scaleLinear().domain([0, 1]).range([f1x0, f1x1]);
    const f1Bottom = f1Top + f1Rows.length * rowH;
    const gF = s.append("g").attr("class", "jsf-f1");
    gF.append("text").attr("class", "jsf-title").attr("x", wide ? f1x0 : 0).attr("y", f1Top - top + titleY).text("Selection F1");
    gF.append("rect").attr("class", "viz-field jsf-field").attr("x", f1x0).attr("y", f1Top - 4)
      .attr("width", f1x1 - f1x0).attr("height", f1Bottom - f1Top + 8);
    const fTicks = wide && f1x1 - f1x0 > 200 ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1];
    gF.append("g").attr("class", "viz-grid").selectAll("line").data(fTicks.slice(1)).join("line")
      .attr("x1", xF).attr("x2", xF).attr("y1", f1Top - 4).attr("y2", f1Bottom + 4);
    gF.append("g").attr("class", "viz-axis").attr("transform", `translate(0,${f1Bottom + 4})`)
      .call(d3.axisBottom(xF).tickValues(fTicks).tickFormat(d3.format("~g")).tickSizeOuter(0)
        .tickSize(5).tickPadding(6));
    gF.append("line").attr("class", "jsf-spine").attr("x1", f1x0).attr("x2", f1x0)
      .attr("y1", f1Top - 4).attr("y2", f1Bottom + 4);

    // row labels (F1 block, and PPL block when stacked)
    const labelRows = (g, rows, y0) => {
      g.selectAll("text.jsf-rowlab").data(rows).join("text")
        .attr("class", (r) => `jsf-rowlab ${r.cls}`)
        .attr("x", labelW - 12).attr("y", (r, i) => y0 + i * rowH + rowH / 2)
        .attr("dy", "0.35em").attr("text-anchor", "end").text(lab);
    };
    labelRows(gF, f1Rows, f1Top);

    const bars = gF.append("g").selectAll("rect.jsf-bar").data(f1Rows).join("rect")
      .attr("class", (r) => `jsf-bar ${r.cls}`)
      .attr("x", xF(0)).attr("y", (r, i) => f1Top + i * rowH + (rowH - barH) / 2)
      .attr("height", barH).attr("rx", 1.5);
    const barVals = gF.append("g").selectAll("text").data(f1Rows).join("text")
      .attr("class", (r) => `jsf-val ${r.cls}`)
      .attr("y", (r, i) => f1Top + i * rowH + rowH / 2).attr("dy", "0.35em")
      .text((r) => r.f1.toFixed(2));

    // -- PPL panel
    const pBottom = pTop + pRows.length * rowH;
    const gP = s.append("g").attr("class", "jsf-ppl");
    gP.append("text").attr("class", "jsf-title").attr("x", pTitleX).attr("y", pTop - top + titleY)
      .text("JavaScript Perplexity");
    if (!wide) labelRows(gP, pRows, pTop);
    gP.append("rect").attr("class", "viz-field jsf-field").attr("x", px0).attr("y", pTop - 4)
      .attr("width", px1 - px0).attr("height", pBottom - pTop + 8);
    const clipId = ctx.uid("clip");
    defs.append("clipPath").attr("id", clipId).append("rect")
      .attr("x", px0).attr("y", pTop - 30).attr("width", px1 - px0).attr("height", pBottom - pTop + 34);
    const pGrid = gP.append("g").attr("class", "viz-grid");
    const pAxis = gP.append("g").attr("class", "viz-axis").attr("transform", `translate(0,${pBottom + 4})`);
    gP.append("line").attr("class", "jsf-spine").attr("x1", px0).attr("x2", px0)
      .attr("y1", pTop - 4).attr("y2", pBottom + 4);
    const pMarks = gP.append("g").attr("clip-path", `url(#${clipId})`);
    const baseRule = pMarks.append("line").attr("class", "jsf-base")
      .attr("y1", pTop - 4).attr("y2", pBottom + 4);
    const baseLab = gP.append("text").attr("class", "jsf-baselab").attr("y", pTop - 12);
    const rowY = (r) => pTop + pRows.indexOf(r) * rowH + rowH / 2;
    const live = pRows.filter((r) => r.ppl != null);
    const stems = pMarks.selectAll("line.jsf-stem").data(live).join("line")
      .attr("class", (r) => `jsf-stem ${r.cls}`).attr("y1", rowY).attr("y2", rowY);
    const cis = pMarks.selectAll("line.jsf-ci").data(live).join("line")
      .attr("class", (r) => `jsf-ci ${r.cls}`).attr("y1", rowY).attr("y2", rowY);
    const dots = pMarks.selectAll("circle.jsf-dot").data(live).join("circle")
      .attr("class", (r) => `jsf-dot ${r.cls}`).attr("cy", rowY).attr("r", 5);
    const pVals = gP.append("g").selectAll("text").data(live).join("text")
      .attr("class", (r) => `jsf-pval ${r.cls}`).attr("text-anchor", "middle")
      .attr("y", (r) => rowY(r) - 10).text((r) => r.ppl.toFixed(2));
    gP.append("g").selectAll("text").data(pRows.filter((r) => r.ppl == null)).join("text")
      .attr("class", "jsf-na").attr("x", px0 + 10).attr("y", rowY).attr("dy", "0.35em").text("F1 Only");

    // hit targets (hover + keyboard focus -> tooltip), one per row and panel
    const hits = s.append("g").attr("class", "jsf-hits");
    const addHits = (rows, y0, x0, x1) => {
      hits.selectAll(null).data(rows).join("rect")
        .attr("x", x0).attr("width", x1 - x0).attr("y", (r, i) => y0 + i * rowH)
        .attr("height", rowH).attr("fill", "transparent")
        .attr("tabindex", 0).attr("role", "img")
        .attr("aria-label", (r) => tipText(r))
        .on("mouseenter focus", (e, r) => showTip(r, e.currentTarget))
        .on("mouseleave blur", hideTip);
    };
    if (wide) addHits(ROWS, top, 0, W);
    else { addHits(f1Rows, f1Top, 0, W); addHits(pRows, pTop, 0, W); }

    // zoom control position
    zoomSeg.style.top = `${pTop - top + titleY - 21}px`;
    zoomSeg.style.right = `${rightPad}px`;
    zoomSeg.style.left = "auto";

    G = { W, wide, xF, f1x0, f1x1, px0, px1, pTop, pBottom, bars, barVals, stems, cis, dots, pVals,
      baseRule, baseLab, pGrid, pAxis, rowY, f1Rows };
    drawPPL();
    frameMain();
    renderCost(W, wide, labelW);
  }

  function tipText(r) {
    let t = `${r.name}. ${r.desc}. F1 ${r.f1.toFixed(2)}`;
    if (r.ppl != null) t += `; JavaScript test perplexity ${r.ppl.toFixed(2)} ± ${r.ci.toFixed(2)}`;
    else t += "; no continued-pretraining run";
    return t + ".";
  }
  function showTip(r, node) {
    const cls = r.key === "rosetta" ? "viz-t-rosetta" : r.key === "nonrosetta" ? "viz-t-nonrosetta" : "";
    tip.innerHTML = `<b class="${cls}">${r.name}</b><br>${r.desc}<br>` +
      `F1 <span class="viz-num">${r.f1.toFixed(2)}</span>` +
      (r.ppl != null ? ` &middot; Perplexity <span class="viz-num">${r.ppl.toFixed(2)} ± ${r.ci.toFixed(2)}</span>` : "");
    const box = node.getBoundingClientRect(), host = results.getBoundingClientRect();
    tip.classList.add("is-on");
    const tw = tip.offsetWidth;
    let x = (G.wide ? G.px0 : G.f1x0) - tw / 2;
    x = Math.max(0, Math.min(host.width - tw, x));
    let y = box.top - host.top + box.height + 4;
    if (y + tip.offsetHeight > host.height + 40) y = box.top - host.top - tip.offsetHeight - 4;
    tip.style.left = `${x}px`; tip.style.top = `${y}px`;
  }
  function hideTip() {
    tip.classList.remove("is-on");
  }

  function pScale() {
    const z = smoothstep(zoomT);
    const f0 = G.wide ? DOM_FULL[0] : 2.5;
    const dom = [f0 + (DOM_ZOOM[0] - f0) * z, DOM_FULL[1] + (DOM_ZOOM[1] - DOM_FULL[1]) * z];
    return d3.scaleLinear().domain(dom).range([G.px0, G.px1]);
  }

  function drawPPL() {
    const x = pScale();
    const [d0, d1] = x.domain();
    const span = d1 - d0;
    const step = span > 2.5 ? 1 : span > 1.2 ? 0.5 : 0.2;
    const ticks = d3.range(Math.ceil(d0 / step - 1e-9) * step, d1 + 1e-9, step).map((v) => Math.round(v * 100) / 100);
    const fmt = step >= 1 ? d3.format("d") : d3.format(".1f");
    G.pGrid.selectAll("line").data(ticks.filter((t) => t > d0 + 1e-6)).join("line")
      .attr("x1", x).attr("x2", x).attr("y1", G.pTop - 4).attr("y2", G.pBottom + 4);
    G.pAxis.call(d3.axisBottom(x).tickValues(ticks).tickFormat(fmt).tickSizeOuter(0).tickSize(5).tickPadding(6));
    G.pAxis.select(".domain").attr("d", `M${G.px0},0H${G.px1}`);
    const bx = x(BASE);
    const off = bx > G.px1 + 0.5;
    G.baseRule.attr("x1", bx).attr("x2", bx);
    G.baseLab.text(off ? `Base ${BASE.toFixed(2)} →` : `Base ${BASE.toFixed(2)}`);
    let half = 30;
    try { half = G.baseLab.node().getComputedTextLength() / 2; } catch (e) { /* not laid out */ }
    G.baseLab.attr("text-anchor", "middle").attr("x", Math.min(off ? G.px1 - half : bx, G.W - half - 1));
    frameMain();
  }

  // Apply the build timeline (ms since the figure became visible; Infinity = end state).
  function frameMain() {
    if (!G) return;
    const ms = mainMs;
    const xF = G.xF;
    G.bars.each(function (r, i) {
      const p = easeOutCubic(seg(ms, 100 + i * 80, 900));
      const w = (xF(r.f1) - xF(0)) * p;
      this.setAttribute("width", Math.max(0, w));
      this.style.opacity = p > 0 ? 1 : 0;
    });
    G.barVals.each(function (r, i) {
      const p = easeOutCubic(seg(ms, 100 + i * 80, 900));
      this.setAttribute("x", xF(0) + (xF(r.f1) - xF(0)) * p + 7);
      this.style.opacity = seg(ms, 100 + i * 80 + 500, 400);
    });

    const x = pScale();
    const bx = x(BASE);
    const baseP = seg(ms, 500, 400);
    G.baseRule.style("opacity", baseP);
    G.baseLab.style("opacity", baseP);
    const order = ["random", "nonrosetta", "rosetta", "oracle"];
    const startOf = (r) => 900 + order.indexOf(r.key) * 140;
    const z = smoothstep(zoomT);
    G.stems.each(function (r) {
      const p = easeOutQuad(seg(ms, startOf(r), 1100));
      // zoomed: the stem ends at the CI's far end, so the interval is drawn alone
      const end = x(r.ppl) + (x(r.ppl + r.ci) - x(r.ppl)) * z;
      const xv = bx + (end - bx) * p;
      this.setAttribute("x1", bx); this.setAttribute("x2", xv);
      this.style.opacity = p > 0 ? 1 : 0;
    });
    G.dots.each(function (r) {
      const p = easeOutQuad(seg(ms, startOf(r), 1100));
      this.setAttribute("cx", bx + (x(r.ppl) - bx) * p);
      this.style.opacity = seg(ms, startOf(r), 150);
    });
    G.cis.each(function (r) {
      this.setAttribute("x1", x(r.ppl - r.ci)); this.setAttribute("x2", x(r.ppl + r.ci));
      this.style.opacity = seg(ms, startOf(r) + 1000, 300);
    });
    G.pVals.each(function (r) {
      const xv = x(r.ppl);
      this.setAttribute("x", xv);
      const inside = xv >= G.px0 + 8 && xv <= G.px1 - 8;
      this.style.opacity = inside ? seg(ms, startOf(r) + 1000, 300) : 0;
    });
  }

  function setZoom(z) {
    if (z === zoomed) return;
    zoomed = z;
    zoomBtns.forEach((b, i) => b.setAttribute("aria-pressed", String((i === 1) === z)));
    results.classList.toggle("is-zoomed", z);
    if (cancelZoom) cancelZoom();
    const from = zoomT, to = z ? 1 : 0;
    cancelZoom = ctx.animate(1100, (t) => { zoomT = from + (to - from) * t; drawPPL(); },
      { ease: (t) => t, onDone: () => { cancelZoom = null; } });
  }

  // ---- early-exit strip --------------------------------------------------------
  let C = null;
  function renderCost(W, wide, labelW) {
    const s = d3.select(costSvg);
    s.selectAll("*").remove();
    const nL = 32, stopAt = nR.layer;      // blocks 0..16 run for the neuron score
    const rateW = wide ? 150 : 0;
    const x0 = labelW, x1 = W - rateW - 10;
    const gap = W < 480 ? 1.5 : 2;
    const headW = wide ? 36 : 18;
    const cw = (x1 - x0 - headW - gap * (nL + 1)) / nL;
    const cellH = 14;
    const titleH = 44;
    const rowGap = wide ? 34 : 50;
    const yP = titleH + (wide ? 0 : 16), yR = yP + rowGap;
    const H = yR + cellH + 30;
    s.attr("width", W).attr("height", H).attr("viewBox", `0 0 ${W} ${H}`);
    s.append("text").attr("class", "jsf-title").attr("x", 0).attr("y", 18).text("Scoring Throughput");
    s.append("text").attr("class", "jsf-sub").attr("x", 0).attr("y", 36)
      .text(wide ? `${nR.model} (block strip is schematic)`
        : "Block strip is schematic");
    const cx = (i) => x0 + i * (cw + gap);

    const rows = [
      { key: "prompt", y: yP, name: wide ? "Prompting" : "Prompting", n: nL, head: true, rate: EX.prompt_docs_per_s },
      { key: "rosetta", y: yR, name: wide ? "Rosetta Neuron" : "Rosetta", n: stopAt + 1, head: false, rate: EX.neuron_docs_per_s },
    ];
    const g = s.append("g");
    const cells = [];
    rows.forEach((r) => {
      const isR = r.key === "rosetta";
      g.append("text").attr("class", `jsf-rowlab ${isR ? "is-rosetta" : "is-base"}`)
        .attr("x", labelW - 12).attr("y", r.y + cellH / 2).attr("dy", "0.35em").attr("text-anchor", "end").text(r.name);
      for (let i = 0; i < nL; i++) {
        const on = i < r.n;
        g.append("rect").attr("class", "jsf-ghost").attr("x", cx(i)).attr("y", r.y).attr("width", cw).attr("height", cellH).attr("rx", 1);
        if (on) cells.push({ el: g.append("rect").attr("class", `jsf-cell ${isR ? "is-rosetta" : "is-base"}`)
          .attr("x", cx(i)).attr("y", r.y).attr("width", cw).attr("height", cellH).attr("rx", 1).node(), i, row: r.key });
      }
      const hx = cx(nL) + gap;
      g.append("rect").attr("class", "jsf-ghost").attr("x", hx).attr("y", r.y).attr("width", headW).attr("height", cellH).attr("rx", 1);
      if (r.head) cells.push({ el: g.append("rect").attr("class", "jsf-cell is-head").attr("x", hx).attr("y", r.y)
        .attr("width", headW).attr("height", cellH).attr("rx", 1).node(), i: nL, row: r.key });
      r.done = (r.head ? nL : r.n - 1);
      // rate readout
      const rt = wide
        ? g.append("text").attr("x", W - rateW + 6).attr("y", r.y + cellH / 2).attr("dy", "0.35em")
        : g.append("text").attr("x", W - 2).attr("y", r.y - 8).attr("text-anchor", "end");
      rt.attr("class", `jsf-rate ${isR ? "is-rosetta" : ""}`);
      rt.append("tspan").attr("class", "jsf-rate-n").text(r.rate.toFixed(1));
      rt.append("tspan").text(" doc/s");
      if (isR) rt.append("tspan").attr("class", "jsf-rate-x").text(`  ${EX.speedup.toFixed(2)}×`);
      r.rateEl = rt.node();
    });
    if (!wide) {
      // mobile: row names sit above the strip, left
      g.selectAll("text.jsf-rowlab").attr("x", 0).attr("text-anchor", "start")
        .attr("y", (d, i) => rows[i].y - 8).attr("dy", null);
    }
    // stop marker at block 16 and ticks under the bottom row
    const ty = yR + cellH + 16;
    const stopX = cx(stopAt) + cw / 2;
    g.append("line").attr("class", "jsf-stop").attr("x1", stopX).attr("x2", stopX).attr("y1", yP - 4).attr("y2", yR + cellH + 4);
    const tk = [[cx(0) + cw / 2, "Block 0", "start", cx(0)], [stopX, `${stopAt}`, "middle"],
      ...(wide && cw / 2 + gap + headW / 2 >= 26 ? [[cx(nL - 1) + cw / 2, `${nL - 1}`, "middle"]] : []),
      [cx(nL) + gap + headW / 2, "Head", wide ? "middle" : "end", wide ? null : cx(nL) + gap + headW]];
    tk.forEach(([x, t, a, xa]) => g.append("text").attr("class", "jsf-tick").attr("x", xa != null ? xa : x).attr("y", ty)
      .attr("text-anchor", a).text(t));
    C = { cells, rows };
    frameCost();
  }

  const CELL_MS = 42;
  function frameCost() {
    if (!C) return;
    const ms = costMs;
    C.cells.forEach((c) => { c.el.style.opacity = seg(ms, c.i * CELL_MS, 140); });
    C.rows.forEach((r) => { r.rateEl.style.opacity = seg(ms, r.done * CELL_MS + 200, 350); });
  }

  // ---- go ------------------------------------------------------------------------
  render();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => render()).catch(() => {});

  if (anim) {
    // The strip plays once it is fully in view AND the results build is nearly done,
    // so the two motions never compete for the reader's eye.
    let stripSeen = false, mainNear = false, stripStarted = false;
    const maybeStrip = () => {
      if (stripStarted || !stripSeen || !mainNear) return;
      stripStarted = true;
      const total = 33 * CELL_MS + 700;
      ctx.animate(total, (t) => { costMs = t * total; frameCost(); },
        { ease: (t) => t, onDone: () => { costMs = Infinity; frameCost(); } });
    };
    ctx.onVisible(() => {
      ctx.animate(2600, (t) => {
        mainMs = t * 2600; frameMain();
        if (!mainNear && mainMs > 2200) { mainNear = true; maybeStrip(); }
      }, { ease: (t) => t, onDone: () => { mainMs = Infinity; frameMain(); mainNear = true; maybeStrip(); } });
    }, { threshold: 0.35 });
    const io = new IntersectionObserver((ents) => {
      if (!ents.some((e) => e.isIntersecting)) return;
      io.disconnect();
      stripSeen = true; maybeStrip();
    }, { threshold: 0.9 });
    io.observe(costSvg);
  }
  ctx.onMotionPref((reduced) => {
    if (reduced) { mainMs = Infinity; costMs = Infinity; frameMain(); frameCost(); }
  });

  return { render };
}
