// SMART NOWZ — Dynamic XML sitemap for Google and other search engines.
const SUPABASE_URL = "https://vzccjdrryswxymayjcae.supabase.co";
const SUPABASE_KEY = "sb_publishable_OPx6ZMALQOMr1ST9804-xw_olZbyjDB";

function xmlEscape(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function onRequest({ request }) {
  const origin = new URL(request.url).origin;
  const today = new Date().toISOString().slice(0, 10);
  const urls = new Map();
  let dbStatus = "not-requested";
  let storyCount = 0;

  function addUrl(path, lastmod, priority, changefreq) {
    const loc = origin + path;
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(lastmod || "") ? lastmod : today;
    urls.set(loc,
      "<url><loc>" + xmlEscape(loc) + "</loc><lastmod>" + safeDate +
      "</lastmod><changefreq>" + changefreq + "</changefreq><priority>" +
      priority + "</priority></url>");
  }

  addUrl("/", today, "1.0", "hourly");
  for (const path of ["/about", "/contact", "/privacy"]) {
    addUrl(path, today, "0.5", "monthly");
  }

  // Match the exact published-story query used by the site's live news API.
  try {
    const endpoint = SUPABASE_URL +
      "/rest/v1/news?select=id,title_en,summary_en,content_en,published_at&status=eq.published&title_en=not.is.null&order=published_at.desc&limit=1000";
    const response = await fetch(endpoint, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: "Bearer " + SUPABASE_KEY,
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(10000)
    });
    dbStatus = "HTTP-" + response.status;
    if (response.ok) {
      const stories = await response.json();
      if (Array.isArray(stories)) {
        for (const story of stories) {
          const title = String(story.title_en || "").trim();
          const summary = String(story.summary_en || "").trim();
          const content = String(story.content_en || "").trim();
          const words = content.split(/\s+/).filter(Boolean).length;
          if (!title || /^smart nowz\b/i.test(title) ||
              story.id === null || story.id === undefined || story.id === "" ||
              summary.length < 60 || content.length < 500 || words < 80) continue;
          const parsed = story.published_at ? new Date(story.published_at) : null;
          const lastmod = parsed && !Number.isNaN(parsed.getTime())
            ? parsed.toISOString().slice(0, 10)
            : today;
          addUrl("/news/" + encodeURIComponent(story.id), lastmod, "0.8", "weekly");
          storyCount++;
        }
      } else {
        dbStatus = "invalid-json-shape";
      }
    }
  } catch (_) {
    dbStatus = "fetch-error";
  }

  const diagnostic = "<!-- SMART NOWZ sitemap: database " + dbStatus +
    "; published articles included " + storyCount + " -->";
  const body = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" +
    "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n" +
    diagnostic + "\n" +
    Array.from(urls.values()).map(url => "  " + url).join("\n") +
    "\n</urlset>";

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=60",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
