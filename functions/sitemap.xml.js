// SMART NOWZ — Dynamic sitemap. Only substantial published articles are listed.
const SUPABASE_URL = "https://vzccjdrryswxymayjcae.supabase.co";
const SUPABASE_KEY = "sb_publishable_OPx6ZMALQOMr1ST9804-xw_olZbyjDB";

function xmlEscape(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function isUsefulArticle(story) {
  const title = String(story.title_en || "").trim();
  const summary = String(story.summary_en || "").trim();
  const content = String(story.content_en || "").trim();
  const words = content.split(/\s+/).filter(Boolean).length;
  // Do not submit placeholder/about-site pages as news articles.
  if (!title || /^smart nowz\b/i.test(title)) return false;
  return summary.length >= 60 && content.length >= 500 && words >= 80;
}

export async function onRequest({ request }) {
  const origin = new URL(request.url).origin;
  const today = new Date().toISOString().slice(0, 10);
  const urls = new Map();
  let diagnostic = "Supabase request not completed";
  urls.set(origin + "/", "<url><loc>" + xmlEscape(origin + "/") + "</loc><lastmod>" + today + "</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>");
  for (const path of ["/about.html", "/contact.html", "/privacy.html"]) {
    const loc = origin + path;
    urls.set(loc, "<url><loc>" + xmlEscape(loc) + "</loc><lastmod>" + today + "</lastmod><changefreq>monthly</changefreq><priority>0.5</priority></url>");
  }
  try {
    const endpoint = SUPABASE_URL + "/rest/v1/news?select=id,status,title_en,summary_en,content_en,published_at&order=published_at.desc&limit=1000";
    const response = await fetch(endpoint, {
      headers: { apikey: SUPABASE_KEY, Accept: "application/json" },
      signal: AbortSignal.timeout(8000)
    });
    diagnostic = "Supabase HTTP " + response.status;
    if (response.ok) {
      const stories = await response.json();
      const statusCounts = {};
      let titledRows = 0;
      let eligibleRows = 0;
      for (const story of stories) {
        const status = String(story.status || "(blank)").toLowerCase();
        statusCounts[status] = (statusCounts[status] || 0) + 1;
        if (story.title_en) titledRows++;
        if (status === "published" && isUsefulArticle(story)) eligibleRows++;
      }
      diagnostic += "; rows " + (Array.isArray(stories) ? stories.length : "invalid response") +
        "; titled " + titledRows + "; indexable " + eligibleRows + "; statuses " + JSON.stringify(statusCounts);
      for (const story of stories) {
        if (String(story.status || "").toLowerCase() !== "published" || !isUsefulArticle(story)) continue;
        if (story.id === null || story.id === undefined || story.id === "") continue;
        const loc = origin + "/news/" + encodeURIComponent(story.id);
        const parsed = story.published_at ? new Date(story.published_at) : null;
        const lastmod = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : today;
        urls.set(loc, "<url><loc>" + xmlEscape(loc) + "</loc><lastmod>" + lastmod + "</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>");
      }
    }
  } catch (error) {
    diagnostic = "Supabase request error: " + String(error && error.name || "unknown").replace(/[^a-zA-Z0-9 _-]/g, "").slice(0, 50);
  }
  const body = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" +
    "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n" +
    "  <!-- " + xmlEscape(diagnostic) + " -->\n" +
    Array.from(urls.values()).map(url => "  " + url).join("\n") +
    "\n</urlset>";
  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
