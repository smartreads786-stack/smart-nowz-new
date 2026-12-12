// SMART NOWZ — Dynamic sitemap for the homepage and published SMART NOWZ articles.
const SUPABASE_URL = "https://vzccjdrryswxymayjcae.supabase.co";
const SUPABASE_KEY = "sb_publishable_OPx6ZMALQOMr1ST9804-xw_olZbyjDB";

function xmlEscape(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export async function onRequest({ request }) {
  const origin = new URL(request.url).origin;
  const today = new Date().toISOString().slice(0, 10);
  const urls = new Map();
  urls.set(origin + "/", "<url><loc>" + xmlEscape(origin + "/") + "</loc><lastmod>" + today + "</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>");

  try {
    // Query the same published-news table and credentials used by /news/:id.
    // This avoids depending on optional Cloudflare environment variables in /api/news.
    const endpoint = SUPABASE_URL + "/rest/v1/news?select=id,published_at&status=eq.published&title_en=not.is.null&order=published_at.desc&limit=1000";
    const response = await fetch(endpoint, {
      headers: { apikey: SUPABASE_KEY, Accept: "application/json" },
      signal: AbortSignal.timeout(8000)
    });
    if (response.ok) {
      const stories = await response.json();
      for (const story of stories) {
        if (story.id === null || story.id === undefined || story.id === "") continue;
        const loc = origin + "/news/" + encodeURIComponent(story.id);
        const parsed = story.published_at ? new Date(story.published_at) : null;
        const lastmod = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : today;
        urls.set(loc, "<url><loc>" + xmlEscape(loc) + "</loc><lastmod>" + lastmod + "</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>");
      }
    }
  } catch (_) {
    // Keep the homepage available if Supabase is temporarily unavailable.
  }

  const body = "<?xml version=\\"1.0\\" encoding=\\"UTF-8\\"?>\\n" +
    "<urlset xmlns=\\"http://www.sitemaps.org/schemas/sitemap/0.9\\">\\n" +
    Array.from(urls.values()).map(url => "  " + url).join("\\n") +
    "\\n</urlset>";
  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=120, stale-while-revalidate=300",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
