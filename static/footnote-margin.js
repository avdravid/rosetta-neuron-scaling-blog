/*
 * Margin footnotes: hovering (or keyboard-focusing) a footnote marker shows the
 * note in the empty right margin, level with the marker. The full list stays at
 * the bottom of the post (pandoc's <section class="footnotes">); clicking a
 * marker still jumps there, which is what touch devices get.
 *
 * Where the right margin is too narrow (< 180px), the note opens as a small
 * popover under the marker instead.
 */
(function () {
  "use strict";

  function init() {
    var article = document.querySelector("article.post-body");
    if (!article) return;
    var refs = article.querySelectorAll("a.footnote-ref");
    if (!refs.length) return;

    var note = document.createElement("aside");
    note.className = "fn-margin";
    note.setAttribute("role", "note");
    note.hidden = true;
    document.body.appendChild(note);

    var hideTimer = 0;
    var current = null;
    var far = false;   // note opened away from its marker (below a figure): give the pointer longer to reach it

    function contentFor(ref) {
      var id = (ref.getAttribute("href") || "").replace(/^#/, "");
      var li = id && document.getElementById(id);
      if (!li) return null;
      var frag = document.createDocumentFragment();
      var num = document.createElement("span");
      num.className = "fn-margin-num";
      num.textContent = (ref.textContent || "").trim() + ".";
      frag.appendChild(num);
      var body = li.cloneNode(true);
      body.removeAttribute("id");
      body.querySelectorAll("a.footnote-back").forEach(function (a) { a.remove(); });
      while (body.firstChild) frag.appendChild(body.firstChild);
      return frag;
    }

    function place(ref) {
      // Work in page coordinates in CSS px. The page may be scaled with CSS
      // `zoom` (static/css/media.css), where getBoundingClientRect() returns
      // on-screen px, so divide by the scale z (1 when the page is not zoomed).
      var html = document.documentElement;
      var root = html.getBoundingClientRect();
      var z = (root.width / html.offsetWidth) || 1;
      function box(el) {
        var b = el.getBoundingClientRect();
        return { left: (b.left - root.left) / z, right: (b.right - root.left) / z,
                 top: (b.top - root.top) / z, bottom: (b.bottom - root.top) / z,
                 width: b.width / z };
      }
      var text = box(article);
      var r = box(ref);
      var vw = html.clientWidth / z;
      // A marker inside a wide figure (e.g. in its caption) has that figure
      // beside it in the margin, so the note starts past the figure's right edge.
      var host = ref.closest(".l-body-outset, .l-page, .l-screen");
      var hostBox = host && box(host);
      var noteL = text.right + 32;
      if (hostBox && hostBox.right + 16 > noteL) noteL = hostBox.right + 16;
      var room = vw - noteL - 16;
      far = false;
      note.classList.remove("fn-margin--pop");
      if (room >= 148) {
        var w = Math.min(300, room);
        note.style.width = w + "px";
        note.style.left = noteL + "px";
        var top = r.top - 3;
        note.style.top = top + "px";
        // A wide figure (l-body-outset / l-page) can reach into the margin: if the
        // note would run into one, lift it so it ends just above the figure.
        var h = note.offsetHeight;
        var noteR = noteL + w;
        article.querySelectorAll(".l-body-outset, .l-page, .l-screen").forEach(function (fig) {
          if (fig === host) return;
          var f = box(fig);
          if (f.right <= noteL || f.left >= noteR) return;      // not in the margin column
          if (f.bottom <= top || f.top >= top + h) return;      // no vertical overlap
          if (f.top >= r.top) top = Math.min(top, f.top - h - 12);   // figure below: lift
        });
        note.style.top = top + "px";
      } else {
        note.classList.add("fn-margin--pop");
        var pw = Math.min(420, text.width);
        var left = Math.max(text.left, Math.min(r.left - 24, text.right - pw));
        note.style.width = pw + "px";
        note.style.left = left + "px";
        var ptop = r.bottom + 8, ph = note.offsetHeight;
        if (host) {
          // no room beside the figure: open just below it, not over its caption
          note.style.top = (hostBox.bottom + 8) + "px";
          far = true;
          return;
        }
        // flip above the marker if the popover would cover a figure below it
        var hit = Array.prototype.some.call(article.querySelectorAll(".rv-figure, .l-body-outset, .l-page, .l-screen"), function (fig) {
          var f = box(fig);
          return f.top >= r.bottom && f.top < ptop + ph && f.right > left && f.left < left + pw;
        });
        if (hit) ptop = r.top - ph - 8;
        note.style.top = ptop + "px";
      }
    }

    function show(ref) {
      clearTimeout(hideTimer);
      if (current !== ref) {
        var c = contentFor(ref);
        if (!c) return;
        note.replaceChildren(c);
        current = ref;
      }
      note.hidden = false;
      place(ref);
    }
    function hideSoon() {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(function () { note.hidden = true; current = null; }, far ? 600 : 250);
    }

    refs.forEach(function (ref) {
      ref.addEventListener("mouseenter", function () { show(ref); });
      ref.addEventListener("mouseleave", hideSoon);
      ref.addEventListener("focus", function () { show(ref); });
      ref.addEventListener("blur", hideSoon);
    });
    // keep the note open while the pointer is on it (it can hold links)
    note.addEventListener("mouseenter", function () { clearTimeout(hideTimer); });
    note.addEventListener("mouseleave", hideSoon);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { note.hidden = true; current = null; }
    });
    window.addEventListener("resize", function () { if (!note.hidden && current) place(current); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
