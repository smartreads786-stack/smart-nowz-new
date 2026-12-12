// SMART NOWZ — Dynamic sitemap. Reuse the public news API so sitemap
// and homepage share the same configured database credentials.
function xmlEscape(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export async function onRequest({ request }) {
  const origin = new URL(request.url).origin;
  const today = new Date().toISOString().slice(0, 10);
  const urls = new Map();
  urls.set(origin + "/", "<url><loc>" + xmlEscape(origin + "/") + "</loc><lastmod>" + today + "</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>");

  try {
    const response = await fetch(new URL("/api/news", origin), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000)
    });
    if (response.ok) {
      const data = await response.json();
      const stories = Array.isArray(data.items) ? data.items : [];
      for (const story of stories) {
        // Only SMART NOWZ database articles have an id and a local /news/:id page.
        if (story.id === null || story.id === undefined || story.id === "") continue;
        const loc = origin + "/news/" + encodeURIComponent(story.id);
        const parsed = story.published_at ? new Date(story.published_at) : null;
        const lastmod = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : today;
        urls.set(loc, "<url><loc>" + xmlEscape(loc) + "</loc><lastmod>" + lastmod + "</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>");
      }
    }
  } catch (_) {
    // Keep the homepage sitemap available if the news API is temporarily unavailable.
  }

  const body = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\\n" +
    "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\\n" +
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
