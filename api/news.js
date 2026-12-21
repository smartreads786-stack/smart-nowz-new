// SMART NOWZ live English news API — trusted RSS feeds + original stories from the admin panel.
const FEEDS = [
  ["Google News Pakistan","https://news.google.com/rss/search?q=Pakistan+OR+Islamabad+OR+Karachi&hl=en-PK&gl=PK&ceid=PK:en","Pakistan"],
  ["BBC World","https://feeds.bbci.co.uk/news/world/rss.xml","World"],
  ["Google News World","https://news.google.com/rss/search?q=world+news&hl=en-PK&gl=PK&ceid=PK:en","World"],
  ["BBC Business","https://feeds.bbci.co.uk/news/business/rss.xml","Business"],
  ["Google News Business","https://news.google.com/rss/search?q=business+economy+markets&hl=en-PK&gl=PK&ceid=PK:en","Business"],
  ["BBC Technology","https://feeds.bbci.co.uk/news/technology/rss.xml","Technology"],
  ["TechCrunch","https://techcrunch.com/feed/","Technology"],
  ["Google News Technology","https://news.google.com/rss/search?q=technology+OR+artificial+intelligence+OR+cybersecurity&hl=en-PK&gl=PK&ceid=PK:en","Technology"],
  ["Google News Sports","https://news.google.com/rss/search?q=sports+OR+cricket+OR+football&hl=en-PK&gl=PK&ceid=PK:en","Sports"],
  ["Google News Education","https://news.google.com/rss/search?q=education+OR+universities+OR+schools&hl=en-PK&gl=PK&ceid=PK:en","Education"]
];
const SUPABASE_URL = "https://vzccjdrryswxymayjcae.supabase.co";
const SUPABASE_KEY = "sb_publishable_OPx6ZMALQOMr1ST9804-xw_olZbyjDB";
async function getPublishedStories() {
  try {
    const response = await fetch(SUPABASE_URL + "/rest/v1/news?select=id,title_ur,title_en,category,image_url,summary_ur,summary_en,content_ur,content_en,source_url,published_at&status=eq.published&order=published_at.desc&limit=40", {
      headers: { apikey: SUPABASE_KEY }
    });
    if (!response.ok) return [];
    const rows = await response.json();
    return rows.map(row => ({
      id: row.id,
      title: row.title_en || "",
      title_ur: "",
      title_en: row.title_en || "",
      link: row.source_url || "",
      image: row.image_url || "",
      source: "SMART NOWZ",
      category: row.category || "Pakistan",
      summary_en: row.summary_en || "",
      content_en: row.content_en || "",
      published_at: row.published_at || ""
    })).filter(row => row.title_en);
  } catch (_) { return []; }
}
function decode(s=""){return s.replace(/<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>/g,"$1").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").trim()}
function tag(xml,name){const re=new RegExp("<"+name+"(?:\\\\s[^>]*)?>([\\s\\S]*?)</"+name+">","i");return decode((xml.match(re)||[, ""])[1])}
function parse(xml,source,category){return [...xml.matchAll(/<item(?:\\s[^>]*)?>([\\s\\S]*?)<\\/item>/gi)].map(m=>{const x=m[1];const image=(x.match(/<media:thumbnail[^>]+url=["']([^"']+)/i)||x.match(/<media:content[^>]+url=["']([^"']+)/i)||x.match(/<enclosure[^>]+url=["']([^"']+)/i)||[, ""])[1];return {title:tag(x,"title"),link:tag(x,"link"),image,source,category}}).filter(x=>x.title&&/^https:\\/\\//i.test(x.link)&&!/[\\u0600-\\u06FF]/.test(x.title))}
module.exports = async function handler(req,res){
  res.setHeader("Cache-Control","s-maxage=300, stale-while-revalidate=600");
  if(req.method!=="GET")return res.status(405).json({success:false,error:"Method not allowed"});
  const [feeds,ownStories]=await Promise.all([
    Promise.allSettled(FEEDS.map(async([source,feedUrl,category])=>{const response=await fetch(feedUrl,{headers:{"user-agent":"SmartNowzNews/1.0","accept":"application/rss+xml, application/xml, text/xml, */*"}});if(!response.ok)throw new Error(source+" RSS returned "+response.status);return parse(await response.text(),source,category)})),
    getPublishedStories()
  ]);
  const headlines=feeds.flatMap(x=>x.status==="fulfilled"?x.value:[]);
  const seen=new Set();
  const items=[...ownStories,...headlines].filter(item=>{const key=item.link||item.title;if(!key||seen.has(key))return false;seen.add(key);return true}).slice(0,100);
  if(!items.length)return res.status(502).json({success:false,error:"News feeds are temporarily unavailable"});
  return res.status(200).json({success:true,count:items.length,items,ownNewsCount:ownStories.length});
};
