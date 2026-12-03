"""Generate shared HTML fragments for templates, from config."""

import html

from ssg.config import (
    GA_ID, GA_DOMAINS, WHITEPAPER_URL, WEB_FONT_URL,
    KATEX_CSS_URL, KATEX_JS_URL, KATEX_RENDER_URL,
    SITE_TITLE,
    GISCUS_REPO, GISCUS_REPO_ID, GISCUS_CATEGORY_ID,
    GISCUS_CATEGORY_POSTS, GISCUS_CATEGORY_OQ, NEWSLETTER_URL,
)


def ga_script():
    """Google Analytics script block (empty when GA_ID is unset)."""
    if not GA_ID:
        return ''
    domains = ' || \n        '.join(
        f"window.location.hostname === '{d}'" for d in GA_DOMAINS
    )
    return f'''\
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id={GA_ID}"></script>
  <script>
    if ({domains}) {{
      window.dataLayer = window.dataLayer || [];
      function gtag(){{dataLayer.push(arguments);}}
      gtag('js', new Date());
      gtag('config', '{GA_ID}');
    }}
  </script>'''


def katex_includes():
    """KaTeX CSS and JS include tags."""
    return f'''\
  <link rel="stylesheet" href="{KATEX_CSS_URL}">
  <script defer src="{KATEX_JS_URL}"></script>
  <script defer src="{KATEX_RENDER_URL}"></script>'''


def web_font_include():
    """Google Fonts link for the site (body + figure fonts). Empty string if no font configured."""
    if not WEB_FONT_URL:
        return ''
    return (
        '  <link rel="preconnect" href="https://fonts.googleapis.com">\n'
        '  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
        f'  <link rel="stylesheet" href="{html.escape(WEB_FONT_URL, quote=True)}">'
    )


# Inline SVG icons (the site used to load all of Font Awesome, ~258 KB, for
# these three glyphs). They draw in currentColor.
ICON_MOON = ('<svg class="icon icon-moon" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false">'
             '<path d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a8.6 8.6 0 1 0 11.1 11.1z" fill="currentColor"/></svg>')
ICON_SUN = ('<svg class="icon icon-sun" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">'
            '<circle cx="12" cy="12" r="4.6" fill="currentColor"/>'
            '<path d="M12 1.8v2.6M12 19.6v2.6M1.8 12h2.6M19.6 12h2.6M4.8 4.8l1.8 1.8M17.4 17.4l1.8 1.8'
            'M4.8 19.2l1.8-1.8M17.4 6.6l1.8-1.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>')
ICON_ARROW_UP_CIRCLE = ('<svg class="icon icon-up" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false">'
                        '<circle cx="12" cy="12" r="11" fill="currentColor"/>'
                        '<path d="M12 17.5V7M7.2 11.6 12 6.8l4.8 4.8" fill="none" stroke="var(--bg-color, #fff)"'
                        ' stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>')


def theme_init_script():
    """Inline <head> script: apply the stored theme before first paint (default light),
    and keep --sbw = the width of a classic (non-overlay) scrollbar, so the figure
    outsets in static/css/media.css measure the usable viewport (0 without JS)."""
    return (
        "<script>(function(){try{if(localStorage.getItem('theme')==='dark')"
        "document.documentElement.setAttribute('data-theme','dark');}catch(e){}})();"
        "(function(){var d=document.documentElement;function f(){var w=window.innerWidth-d.clientWidth;"
        "d.style.setProperty('--sbw',(w>0?w:0)+'px');}f();"
        "if(window.ResizeObserver)new ResizeObserver(f).observe(d);window.addEventListener('resize',f);})();</script>"
    )


_THEME_JS = '''\
    function rvStoredTheme() {
      try { return localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'; } catch (e) { return 'light'; }
    }
    function rvSyncThemeButton(theme) {
      var btn = document.querySelector('.nav-theme-toggle');
      if (!btn) return;
      var label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    }
    function toggleTheme() {
      var current = document.documentElement.getAttribute('data-theme');
      var next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('theme', next); } catch (e) {}
      rvSyncThemeButton(next);
      var giscus = document.querySelector('iframe.giscus-frame');
      if (giscus) {
        giscus.contentWindow.postMessage(
          { giscus: { setConfig: { theme: next } } },
          'https://giscus.app'
        );
      }
    }'''


def theme_script():
    """Theme toggle and persistence script."""
    return f'''\
  <script>
{_THEME_JS}
    document.addEventListener('DOMContentLoaded', function() {{
      var saved = rvStoredTheme();
      document.documentElement.setAttribute('data-theme', saved);
      rvSyncThemeButton(saved);
    }});
  </script>'''


def post_theme_script():
    """Theme toggle script for post pages, including giscus sync and footnote click."""
    return '''\
  <script>
''' + _THEME_JS + '''

    document.addEventListener('DOMContentLoaded', function() {
      var saved = rvStoredTheme();
      document.documentElement.setAttribute('data-theme', saved);
      rvSyncThemeButton(saved);

      // Footnote click-to-toggle on touch/mobile
      document.querySelectorAll('span.fn').forEach(function(fn) {
        fn.addEventListener('click', function(e) {
          if (e.target.closest('a')) return;
          e.stopPropagation();
          var open = fn.classList.toggle('fn--open');
          // Close all others
          if (open) {
            document.querySelectorAll('span.fn.fn--open').forEach(function(other) {
              if (other !== fn) other.classList.remove('fn--open');
            });
          }
        });
      });
      document.addEventListener('click', function(e) {
        if (e.target.closest('span.fn-tooltip')) return;
        document.querySelectorAll('span.fn.fn--open').forEach(function(fn) {
          fn.classList.remove('fn--open');
        });
      });

      // TOC scroll-spy
      (function() {
        var tocLinks = document.querySelectorAll('nav.post-toc a');
        if (!tocLinks.length) return;
        var headingIds = Array.from(tocLinks).map(function(a) {
          return a.getAttribute('href').slice(1);
        });
        var headings = headingIds.map(function(id) {
          return document.getElementById(id);
        }).filter(Boolean);

        function onScroll() {
          var scrollY = window.scrollY || window.pageYOffset;
          var active = null;
          for (var i = 0; i < headings.length; i++) {
            if (headings[i].getBoundingClientRect().top <= 120) {
              active = headingIds[i];
            }
          }
          tocLinks.forEach(function(a) {
            var isActive = a.getAttribute('href') === '#' + active;
            a.classList.toggle('toc-active', isActive);
          });
        }
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
      })();
    });
  </script>'''


def mailerlite_includes():
    """MailerLite CSS (goes in <head>)."""
    if not NEWSLETTER_URL:
        return ''
    return '  <link rel="stylesheet" href="/static/css/mailerlite.css">'


def footer_html():
    """Sitewide footer: optional newsletter signup (only if NEWSLETTER_URL is set) and links."""
    # The About / Paper / Code / RSS links were removed from the footer; without a newsletter there is
    # nothing left to show, so no footer is rendered at all.
    links = ''
    if not NEWSLETTER_URL:
        return ''
    return f'''\
  <footer class="site-footer">
    <div class="site-footer-inner">
      <div class="footer-subscribe-wrap">
        <form class="footer-subscribe-row" id="footer-ml-form">
          <span class="footer-subscribe-label">Get new articles by email:</span>
          <input type="email" name="email" placeholder="you@email.com" autocomplete="email" required>
          <button type="submit">Subscribe</button>
        </form>
        <p class="footer-subscribe-success" id="footer-ml-success" style="display:none;">Thanks, you\'re subscribed.</p>
        <p class="footer-subscribe-error" id="footer-ml-error" style="display:none;">Something went wrong, please try again.</p>
      </div>{links}
    </div>
  </footer>
  <script>
    document.getElementById('footer-ml-form').addEventListener('submit', function(e) {{
      e.preventDefault();
      var email = this.querySelector('input[type="email"]').value;
      var body = new URLSearchParams({{'fields[email]': email, 'ml-submit': '1', 'anticsrf': 'true'}});
      fetch('{NEWSLETTER_URL}', {{method: 'POST',
        headers: {{'Content-Type': 'application/x-www-form-urlencoded'}}, body: body.toString()}})
      .then(function(r) {{ return r.json(); }}).then(function(data) {{
        document.getElementById(data.success ? 'footer-ml-success' : 'footer-ml-error').style.display = '';
        if (data.success) document.getElementById('footer-ml-form').style.display = 'none';
      }}).catch(function() {{ document.getElementById('footer-ml-error').style.display = ''; }});
    }});
  </script>'''


def giscus_script(category):
    """Giscus comments embed script (empty when GISCUS_REPO is unset)."""
    if not GISCUS_REPO:
        return ''
    return f'''\
    <script>
      (function() {{
        var theme = localStorage.getItem('theme') || 'light';
        var s = document.createElement('script');
        s.src = 'https://giscus.app/client.js';
        s.setAttribute('data-repo', '{GISCUS_REPO}');
        s.setAttribute('data-repo-id', '{GISCUS_REPO_ID}');
        s.setAttribute('data-category', '{category}');
        s.setAttribute('data-category-id', '{GISCUS_CATEGORY_ID}');
        s.setAttribute('data-mapping', 'pathname');
        s.setAttribute('data-strict', '0');
        s.setAttribute('data-reactions-enabled', '0');
        s.setAttribute('data-emit-metadata', '0');
        s.setAttribute('data-input-position', 'bottom');
        s.setAttribute('data-theme', theme);
        s.setAttribute('data-lang', 'en');
        s.setAttribute('crossorigin', 'anonymous');
        s.async = true;
        document.currentScript.parentNode.appendChild(s);
      }})();
    </script>'''


def apply_fragments(template, katex=False, giscus_category=None, **extra):
    """Replace all standard <!-- PLACEHOLDER --> fragments in a template string.

    Always injects: GA_SCRIPT, MAILERLITE, NAV, FOOTER, THEME_SCRIPT.
    Pass katex=True to also inject KATEX.
    Pass giscus_category=<category string> to also inject GISCUS.
    Pass extra keyword args as additional {placeholder: html} replacements.
    """
    replacements = {
        '<!-- GA_SCRIPT -->':    ga_script(),
        '<!-- WEB_FONT -->':     web_font_include(),
        '<!-- MAILERLITE -->':   mailerlite_includes(),
        '<!-- NAV -->':          nav_html(),
        '<!-- FOOTER -->':       footer_html(),
        '<!-- THEME_SCRIPT -->': theme_script(),
        '<!-- THEME_INIT -->':   theme_init_script(),
    }
    if katex:
        replacements['<!-- KATEX -->'] = katex_includes()
    if giscus_category:
        replacements['<!-- GISCUS -->'] = giscus_script(giscus_category)
    for placeholder, html in extra.items():
        replacements[placeholder] = html

    for placeholder, html in replacements.items():
        template = template.replace(placeholder, html)
    return template


def nav_html(path_prefix=''):
    """Site navigation bar HTML."""
    return f'''\
  <nav class="site-nav">
    <div class="nav-content">
      <a href="https://avdravid.github.io/" class="nav-logo">
        <img src="{path_prefix}static/avdravid-logo.png" alt="">
        avdravid.github.io
      </a>
    </div>
  </nav>'''
