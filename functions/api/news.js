// SMART NOWZ — Cloudflare Pages Function for live RSS headlines.
// This file serves GET /api/news on Cloudflare Pages.
const FEEDS = [
  ["BBC Urdu", "https://feeds.bbci.co.uk/urdu/rss.xml", "پاکستان / دنیا"],
  ["BBC World", "https://feeds.bbci.co.uk/news/world/rss.xml", "دنیا"],
  ["BBC Business", "https://feeds.bbci.co.uk/news/business/rss.xml", "کاروبار"],
  ["BBC Technology", "https://feeds.bbci.co.uk/news/technology/rss.xml", "ٹیکنالوجی"],
  ["TechCrunch", "https://techcrunch.com/feed/", "ٹیکنالوجی"],
  ["Google News Technology", "https://news.google.com/rss/search?q=technology+OR+artificial+intelligence&hl=en-PK&gl=PK&ceid=PK:en", "ٹیکنالوجی"]
];

function decodeXml(value = "") {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").trim();
}
function readTag(xml, name) {
  const match = xml.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i"));
  return decodeXml(match ? match[1] : "");
}
function parseFeed(xml, source, category) {
  return Array.from(xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)).map(match => {
    const item = match[1];
    const imageMatch = item.match(/<(?:media:thumbnail|media:content|enclosure)[^>]+url=["']([^"']+)["']/i);
    const link = readTag(item, "link");
    return {
      title: readTag(item, "title"),
      link,
      image: imageMatch ? decodeXml(imageMatch[1]) : "",
      source,
      category
    };
  }).filter(item => item.title && /^https:\/\//i.test(item.link));
}

export async function onRequest(context) {
  if (context.request.method !== "GET") {
    return Response.json({ success: false, error: "Method not allowed" }, { status: 405 });
  }
  const results = await Promise.allSettled(FEEDS.map(async ([source, url, category]) => {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; SMART-NOWZ/1.0)",
        "Accept": "application/rss+xml, application/xml, text/xml, */*"
      },
      cf: { cacheTtl: 300, cacheEverything: true }
    });
    if (!response.ok) throw new Error(source + " RSS returned HTTP " + response.status);
    return parseFeed(await response.text(), source, category);
  }));
  const items = results.flatMap(result => result.status === "fulfilled" ? result.value : []);
  if (!items.length) {
    return Response.json({
      success: false,
      error: "News feeds are temporarily unavailable",
      feedsFailed: results.filter(result => result.status === "rejected").length
    }, {
      status: 502,
      headers: { "Cache-Control": "no-store" }
    });
  }
  return Response.json({ success: true, count: items.length, items: items.slice(0, 100), ownNewsCount: 0 }, {
    headers: {
      "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600"
    }
  });
}
