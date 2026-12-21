// SMART NOWZ — Google News sitemap for recent, published editorial articles.
const SITE = "https://smart-nowz-new.pages.dev";
const DEFAULT_SUPABASE_URL = "https://vzccjdrryswxymayjcae.supabase.co";
const DEFAULT_SUPABASE_KEY = "sb_publishable_OPx6ZMALQOMr1ST9804-xw_olZbyjDB";

function xmlEscape(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"
  }[ch]));
}

export async function onRequest({ env = {} }) {
  const supabaseUrl = String(env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, "");
  const supabaseKey = String(env.SUPABASE_KEY || DEFAULT_SUPABASE_KEY);
  const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  const urls = [];

  try {
    const endpoint = supabaseUrl +
      "/rest/v1/news?select=id,title_en,summary_en,content_en,published_at" +
      "&status=eq.published&title_en=not.is.null&published_at=gte." +
      encodeURIComponent(cutoff) + "&order=published_at.desc&limit=1000";
    const response = await fetch(endpoint, {
      headers: {
        apikey: supabaseKey,
        Authorization: "Bearer " + supabaseKey,
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error("Published article lookup failed");
    const stories = await response.json();

    for (const story of stories) {
      const title = String(story.title_en || "").trim();
      const summary = String(story.summary_en || "").trim();
      const content = String(story.content_en || "").trim();
      const published = story.published_at ? new Date(story.published_at) : null;
      const words = content.split(/\s+/).filter(Boolean).length;
      if (!story.id || !title || /^smart nowz\b/i.test(title) ||
          summary.length < 60 || content.length < 500 || words < 80 ||
          !published || Number.isNaN(published.getTime())) continue;

      const url = SITE + "/news/" + encodeURIComponent(story.id);
      urls.push(
        "  <url>\n" +
        "    <loc>" + xmlEscape(url) + "</loc>\n" +
        "    <news:news>\n" +
        "      <news:publication>\n" +
        "        <news:name>SMART NOWZ</news:name>\n" +
        "        <news:language>en</news:language>\n" +
        "      </news:publication>\n" +
        "      <news:publication_date>" + published.toISOString() + "</news:publication_date>\n" +
        "      <news:title>" + xmlEscape(title) + "</news:title>\n" +
        "    </news:news>\n" +
        "  </url>"
      );
    }
  } catch (_) {
    // Return a valid empty sitemap instead of a broken XML response.
  }

  const body = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" ' +
    'xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n' +
    urls.join("\n") + "\n</urlset>";

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
