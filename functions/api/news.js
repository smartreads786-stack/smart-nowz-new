// SMART NOWZ — Cloudflare Pages live news endpoint.
const FEEDS = [
  ["BBC Urdu", "https://feeds.bbci.co.uk/urdu/rss.xml", "پاکستان / دنیا"],
  ["BBC World", "https://feeds.bbci.co.uk/news/world/rss.xml", "دنیا"],
  ["BBC Business", "https://feeds.bbci.co.uk/news/business/rss.xml", "کاروبار"],
  ["BBC Technology", "https://feeds.bbci.co.uk/news/technology/rss.xml", "ٹیکنالوجی"],
  ["TechCrunch", "https://techcrunch.com/feed/", "ٹیکنالوجی"],
  ["Google News Technology", "https://news.google.com/rss/search?q=technology+OR+artificial+intelligence&hl=en-PK&gl=PK&ceid=PK:en", "ٹیکنالوجی"]
];
const SUPABASE_URL = "https://vzccjdrryswxymayjcae.supabase.co";
const SUPABASE_KEY = "sb_publishable_OPx6ZMALQOMr1ST9804-xw_olZbyjDB";
async function getPublishedStories() {
  try {
    const response = await fetch(SUPABASE_URL + "/rest/v1/news?select=id,title_ur,title_en,category,image_url,summary_ur,summary_en,content_ur,content_en,source_url,published_at&status=eq.published&order=published_at.desc&limit=40", {
      headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY }
    });
    if (!response.ok) return [];
    const rows = await response.json();
    return rows.map(row => ({
      title: row.title_ur || row.title_en || "SMART NOWZ",
      title_ur: row.title_ur || "",
      title_en: row.title_en || "",
      link: row.source_url || "",
      image: row.image_url || "",
      source: "SMART NOWZ",
      category: row.category || "پاکستان",
      summary_ur: row.summary_ur || "",
      summary_en: row.summary_en || "",
      content_ur: row.content_ur || "",
      content_en: row.content_en || "",
      published_at: row.published_at || ""
    }));
  } catch (_) { return []; }
}

function decodeXml(value = "") {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();
}
function readTag(xml, name) {
  const match = xml.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i"));
  return decodeXml(match ? match[1] : "");
}
function parseFeed(xml, source, category) {
  return Array.from(xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)).map(match => {
    const item = match[1];
    const imageMatch = item.match(/<(?:media:thumbnail|media:content|enclosure)[^>]+url=["']([^"']+)["']/i);
    return { title: readTag(item, "title"), link: readTag(item, "link"),
      image: imageMatch ? decodeXml(imageMatch[1]) : "", source, category };
  }).filter(item => item.title && /^https:\/\//i.test(item.link));
}
export async function onRequest(context) {
  if (context.request.method !== "GET") return Response.json({success:false,error:"Method not allowed"},{status:405});
  const [feedResults, ownStories] = await Promise.all([
    Promise.allSettled(FEEDS.map(async ([source, feedUrl, category]) => {
      const response = await fetch(feedUrl, {headers:{"User-Agent":"Mozilla/5.0 (compatible; SMART-NOWZ/1.0)","Accept":"application/rss+xml, application/xml, text/xml, */*"},cf:{cacheTtl:300,cacheEverything:true}});
      if (!response.ok) throw new Error(source + " RSS HTTP " + response.status);
      return parseFeed(await response.text(), source, category);
    })),
    getPublishedStories()
  ]);
  const headlines = feedResults.flatMap(result => result.status === "fulfilled" ? result.value : []);
  const items = [...ownStories, ...headlines].slice(0,100);
  if (!items.length) return Response.json({success:false,error:"News feeds are temporarily unavailable",feedsFailed:feedResults.filter(x=>x.status==="rejected").length},{status:502,headers:{"Cache-Control":"no-store"}});
  return Response.json({success:true,count:items.length,items,ownNewsCount:ownStories.length},{headers:{"Cache-Control":"public, max-age=60, s-maxage=300, stale-while-revalidate=600"}});
}
