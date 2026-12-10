// SMART NOWZ live news API — RSS + original stories published in the admin panel.
const FEEDS = [
  ["BBC Urdu","https://feeds.bbci.co.uk/urdu/rss.xml","پاکستان / دنیا"],
  ["BBC World","https://feeds.bbci.co.uk/news/world/rss.xml","دنیا"],
  ["BBC Business","https://feeds.bbci.co.uk/news/business/rss.xml","کاروبار"],
  ["BBC Technology","https://feeds.bbci.co.uk/news/technology/rss.xml","ٹیکنالوجی"],
  ["TechCrunch","https://techcrunch.com/feed/","ٹیکنالوجی"],
  ["Google News Technology","https://news.google.com/rss/search?q=technology+OR+artificial+intelligence&hl=en-PK&gl=PK&ceid=PK:en","ٹیکنالوجی"]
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

function decode(s=""){return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").trim()}
function tag(xml,name){const re=new RegExp("<"+name+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+name+">","i");return decode((xml.match(re)||[, ""])[1])}
function parse(xml,source,category){return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].map(m=>{const x=m[1];const image=(x.match(/<media:thumbnail[^>]+url=["']([^"']+)/i)||x.match(/<media:content[^>]+url=["']([^"']+)/i)||x.match(/<enclosure[^>]+url=["']([^"']+)/i)||[, ""])[1];return {title:tag(x,"title"),link:tag(x,"link"),image,source,category}}).filter(x=>x.title&&/^https:\/\//i.test(x.link))}
module.exports = async function handler(req,res){
  res.setHeader("Cache-Control","s-maxage=300, stale-while-revalidate=600");
  if(req.method!=="GET")return res.status(405).json({success:false,error:"Method not allowed"});
  const [feeds,ownStories]=await Promise.all([
    Promise.allSettled(FEEDS.map(async([source,feedUrl,category])=>{const response=await fetch(feedUrl,{headers:{"user-agent":"SmartNowzNews/1.0","accept":"application/rss+xml, application/xml, text/xml, */*"}});if(!response.ok)throw new Error(source+" RSS returned "+response.status);return parse(await response.text(),source,category)})),
    getPublishedStories()
  ]);
  const headlines=feeds.flatMap(x=>x.status==="fulfilled"?x.value:[]);
  const items=[...ownStories,...headlines].slice(0,100);
  if(!items.length)return res.status(502).json({success:false,error:"News feeds are temporarily unavailable"});
  return res.status(200).json({success:true,count:items.length,items,ownNewsCount:ownStories.length});
};
