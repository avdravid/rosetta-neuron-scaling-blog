# Site-wide configuration constants

SITE_URL         = "https://avdravid.github.io/rosetta-neuron-scaling-blog"  # deployed base URL (used in feeds, sitemap, citations)
SITE_TITLE       = "Rosetta Neurons"
SITE_DESCRIPTION = "Shared neurons across independently trained models, and how they scale"
AUTHOR           = "Amil Dravid"
WHITEPAPER_URL   = "https://arxiv.org/abs/2606.03990"

# Slug of the post served as the site's home page (build/index.html) instead of a
# post listing. Its old /<slug>/ URL redirects to the root. Empty = normal homepage.
HOME_POST        = "rosetta-scaling"

# File/directory paths
POSTS_DIR            = "posts"
BUILD_DIR            = "build"
OPEN_QUESTIONS_DIR   = "openquestions"
QUESTIONS_FILE       = "openquestions/questions.json"
CONTRIBUTORS_FILE    = "contributors.json"
TEMPLATES_DIR      = "templates"

# External assets
# One typographic system for prose and figures: Helvetica Neue (text, headings, figure
# labels; a system font, so nothing to load: static/css/variables.css) and IBM Plex Mono
# (code, token chips; round parentheses, unlike B612 Mono whose parentheses read as
# square brackets), loaded here. static/rosetta/viz-theme.css relies on this link.
# Browsers download only the weights a page actually uses.
WEB_FONT_URL     = ("https://fonts.googleapis.com/css2?"
                    "family=IBM+Plex+Mono:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400"
                    "&display=swap")
KATEX_CSS_URL    = "https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css"
KATEX_JS_URL     = "https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js"
KATEX_RENDER_URL = "https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js"

# Analytics -- set GA_ID to your own Google Analytics ID to enable; empty = no tracking
GA_ID      = ""
GA_DOMAINS = []

# Giscus comments -- set GISCUS_REPO etc. to YOUR repo to enable; empty = no comments
GISCUS_REPO            = ""
GISCUS_REPO_ID         = ""
GISCUS_CATEGORY_ID     = ""
GISCUS_CATEGORY_POSTS  = "Comments"
GISCUS_CATEGORY_OQ     = "Comments"

# Newsletter -- MailerLite form action URL for YOUR account; empty = no signup form
NEWSLETTER_URL = ""

# Misc
RSS_POST_LIMIT = 20
TEAM_NAME      = "Amil Dravid"
