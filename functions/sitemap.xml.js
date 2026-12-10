// SMART NOWZ — Dynamic XML sitemap with the homepage and every published article.
const SUPABASE_URL = "https://vzccjdrryswxymayjcae.supabase.co";
const SUPABASE_KEY = "sb_publishable_OPx6ZMALQOMr1ST9804-xw_olZbyjDB";

function xmlEscape(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export async function onRequest({ request }) {
  const origin = new URL(request.url).origin;
  const today = new Date().toISOString().slice(0, 10);
  let urls = [`<url><loc>${xmlEscape(origin + "/")}</loc><lastmod>${today}</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>`];

  try {
    const endpoint = SUPABASE_URL + "/rest/v1/news?select=id,published_at,created_at&status=eq.published&title_en=not.is.null&order=published_at.desc&limit=5000";
    const response = await fetch(endpoint, {
      headers: { apikey: SUPABASE_KEY, Accept: "application/json" },
      signal: AbortSignal.timeout(8000)
    });
    if (response.ok) {
      const stories = await response.json();
      urls.push(...stories.map(story => {
        const loc = origin + "/news/" + encodeURIComponent(story.id);
        const rawDate = story.published_at || story.created_at;
        const parsed = rawDate ? new Date(rawDate) : null;
        const lastmod = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : today;
        return `<url><loc>${xmlEscape(loc)}</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`;
      }));
    }
  } catch (_) {
    // Keep the homepage sitemap available even if Supabase is temporarily unreachable.
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(url => "  " + url).join("\n")}\n</urlset>`;
  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=900, stale-while-revalidate=1800",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
