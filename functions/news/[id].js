// SMART NOWZ — server-rendered article pages for search engines and readers.
const SUPABASE_URL = "https://vzccjdrryswxymayjcae.supabase.co";
const SUPABASE_KEY = "sb_publishable_OPx6ZMALQOMr1ST9804-xw_olZbyjDB";
const SITE = "https://smart-nowz-new.pages.dev";

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}
function safeUrl(value = "") {
  try {
    const u = new URL(value);
    return u.protocol === "https:" ? u.href : "";
  } catch (_) { return ""; }
}
function paragraphs(value = "") {
  return String(value).trim().split(/\n\s*\n/).filter(Boolean)
    .map(part => "<p>" + esc(part).replace(/\n/g, "<br>") + "</p>").join("\n");
}
function isUsefulArticle(story) {
  const title = String(story.title_en || "").trim();
  const summary = String(story.summary_en || "").trim();
  const content = String(story.content_en || "").trim();
  const words = content.split(/\s+/).filter(Boolean).length;
  if (!title || /^smart nowz\b/i.test(title)) return false;
  return summary.length >= 60 && content.length >= 500 && words >= 80;
}
function page(title, message, status = 404) {
  return new Response(`<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | SMART NOWZ</title><meta name="robots" content="noindex,follow"></head><body style="font-family:Arial,sans-serif;max-width:760px;margin:40px auto;padding:20px;line-height:2"><h1>SMART NOWZ</h1><p>${esc(message)}</p><a href="/">ہوم پیج پر واپس جائیں</a></body></html>`, {
    status, headers: { "Content-Type": "text/html; charset=utf-8", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" }
  });
}

export async function onRequest({ params }) {
  const id = String(params.id || "");
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) return page("خبر دستیاب نہیں", "یہ خبر دستیاب نہیں۔");
  try {
    const endpoint = SUPABASE_URL + "/rest/v1/news?select=id,title_ur,title_en,category,image_url,summary_ur,summary_en,content_ur,content_en,source_url,published_at,created_at&status=eq.published&title_en=not.is.null&id=eq." + encodeURIComponent(id) + "&limit=1";
    const response = await fetch(endpoint, {
      headers: { apikey: SUPABASE_KEY, Accept: "application/json" },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return page("خبر دستیاب نہیں", "خبر لوڈ نہیں ہو سکی۔ کچھ دیر بعد دوبارہ کوشش کریں.", 503);
    const rows = await response.json();
    const story = rows[0];
    if (!story) return page("خبر دستیاب نہیں", "یہ خبر موجود نہیں یا شائع نہیں کی گئی۔");
    const titleEn = story.title_en || "SMART NOWZ";
    const title = titleEn;
    const indexable = isUsefulArticle(story);
    const description = (story.summary_en || story.content_en || titleEn).slice(0, 300);
    const image = safeUrl(story.image_url || "");
    const source = safeUrl(story.source_url || "");
    const canonical = SITE + "/news/" + encodeURIComponent(id);
    const rawDate = story.published_at || story.created_at || "";
    const parsedDate = rawDate ? new Date(rawDate) : null;
    const datePublished = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : "";
    const displayDate = datePublished
      ? new Intl.DateTimeFormat("en-PK", { dateStyle: "long", timeZone: "UTC" }).format(new Date(datePublished))
      : "";
    const publisher = {
      "@type": "NewsMediaOrganization",
      "@id": SITE + "/#organization",
      name: "SMART NOWZ",
      url: SITE,
      logo: { "@type": "ImageObject", url: SITE + "/smart-nowz-logo.svg" }
    };
    const schema = {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: title,
      description,
      inLanguage: "en",
      mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
      author: { "@type": "Organization", name: "SMART NOWZ", url: SITE },
      publisher,
      isAccessibleForFree: true,
      ...(datePublished ? { datePublished } : {}),
      ...(story.category ? { articleSection: story.category } : {}),
      ...(image ? { image: [image] } : {})
    };
    const html = `<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | SMART NOWZ</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${indexable ? "index,follow,max-image-preview:large" : "noindex,follow"}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="article"><meta property="og:site_name" content="SMART NOWZ">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">${datePublished ? '<meta property="article:published_time" content="' + esc(datePublished) + '">' : ""}${image ? '<meta property="og:image" content="' + esc(image) + '"><meta property="og:image:alt" content="' + esc(title) + '">' : ""}
<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}"><!-- Google Analytics 4 -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-SFKSGV1993"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-SFKSGV1993');
</script>
<!-- End Google Analytics 4 -->
${indexable ? '<script type="application/ld+json">' + JSON.stringify(schema).replace(/</g, "\\u003c") + '</script>' : ""}
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f7fa;color:#172433;font-family:Arial,"Noto Nastaliq Urdu",sans-serif;line-height:2}
header{background:#102b46;color:#fff;padding:18px 5vw}header a{color:#f0b429;text-decoration:none;font-weight:bold}
main{max-width:850px;margin:28px auto;padding:26px;background:#fff;border-radius:14px;box-shadow:0 4px 18px #102b4612}
h1{font-size:clamp(25px,5vw,38px);line-height:1.8;margin:8px 0 12px}
.meta{color:#1769aa;font-size:14px;font-weight:bold}.summary{color:#667789;font-size:18px}
.story{font-size:19px;line-height:2.15}.story p{margin:0 0 18px}
img{width:100%;max-height:440px;object-fit:cover;border-radius:10px;margin:15px 0}
.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:24px}
.actions a{display:inline-block;padding:11px 16px;border-radius:8px;background:#f0b429;color:#172433;text-decoration:none;font-weight:bold}
.actions a.home{background:#e9eef3;color:#102b46}
hr{border:0;border-top:1px solid #e5ebf1;margin:24px 0}
.en{direction:ltr;text-align:left}
@media(max-width:600px){main{margin:14px;padding:18px}.story{font-size:17px}}
</style>
</head>
<body>
<header><a href="/">SMART NOWZ</a> — Latest news from Pakistan and around the world</header>
<main>
<div class="meta">${esc(story.category || "Latest News")} · SMART NOWZ${displayDate ? ' · <time datetime="' + esc(datePublished) + '">' + esc(displayDate) + '</time>' : ""}</div>
<h1>${esc(titleEn)}</h1>
${image ? '<img src="' + esc(image) + '" alt="' + esc(titleEn) + '">' : ""}
${story.summary_en ? '<p class="summary">' + esc(story.summary_en) + '</p>' : ""}
<section class="story">${paragraphs(story.content_en || story.summary_en || "Open the original publisher link for the full report.")}</section>
<div class="actions">${source ? '<a href="' + esc(source) + '" target="_blank" rel="noopener noreferrer">Read the full story on the original website</a>' : ""}
<a class="home" href="/">More news</a></div>
</main>
<script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token":"6eeeb9b1a5494009a6a0b8427a2b3ef1"}'></script>
</body></html>`;
    return new Response(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Content-Security-Policy": "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com https://www.googletagmanager.com; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self' https://cloudflareinsights.com https://www.google-analytics.com https://region1.google-analytics.com; base-uri 'self'; frame-ancestors 'none'"
      }
    });
  } catch (_) {
    return page("عارضی خرابی", "خبر اس وقت لوڈ نہیں ہو سکی۔ براہ کرم کچھ دیر بعد دوبارہ کوشش کریں۔", 503);
  }
}
