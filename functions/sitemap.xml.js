// SMART NOWZ — Dynamic XML sitemap with the homepage and every published article.

function xmlEscape(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export async function onRequest({ request, env = {} }) {
  const origin = new URL(request.url).origin;
  const today = new Date().toISOString().slice(0, 10);
  const urls = [\`<url><loc>\${xmlEscape(origin + "/")}</loc><lastmod>\${today}</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>\`];

  // Use the same Cloudflare environment credentials as /api/news.
  // This keeps the sitemap connected to the exact published-news database.
  const supabaseUrl = String(env.SUPABASE_URL || "").replace(/\/+$/, "");
  const supabaseKey = String(env.SUPABASE_KEY || "");

  if (supabaseUrl && supabaseKey) {
    try {
      const endpoint = supabaseUrl + "/rest/v1/news?select=id,published_at&status=eq.published&title_en=not.is.null&order=published_at.desc&limit=5000";
      const response = await fetch(endpoint, {
        headers: { apikey: supabaseKey, Accept: "application/json" },
        signal: AbortSignal.timeout(8000)
      });
      if (response.ok) {
        const stories = await response.json();
        for (const story of stories) {
          if (story.id === null || story.id === undefined || story.id === "") continue;
          const loc = origin + "/news/" + encodeURIComponent(story.id);
          const parsed = story.published_at ? new Date(story.published_at) : null;
          const lastmod = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : today;
          urls.push(\`<url><loc>\${xmlEscape(loc)}</loc><lastmod>\${lastmod}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>\`);
        }
      }
    } catch (_) {
      // Keep the homepage sitemap available if Supabase is temporarily unreachable.
    }
  }

  const body = \`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n\${urls.map(url => "  " + url).join("\n")}\n</urlset>\`;
  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=900, stale-while-revalidate=1800",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
