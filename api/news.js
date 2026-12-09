// SMART NOWZ live news API — RSS headlines from publisher feeds.
const FEEDS = [
  ["BBC Urdu", "https://feeds.bbci.co.uk/urdu/rss.xml", "پاکستان / دنیا"],
  ["BBC World", "https://feeds.bbci.co.uk/news/world/rss.xml", "دنیا"],
  ["BBC Business", "https://feeds.bbci.co.uk/news/business/rss.xml", "کاروبار"],
  ["BBC Technology", "https://feeds.bbci.co.uk/news/technology/rss.xml", "ٹیکنالوجی"]
];
function decode(s = "") {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();
}
function tag(xml, name) {
  const re = new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i");
  return decode((xml.match(re) || [,""])[1]);
}
function parse(xml, source, category) {
  return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].map(m => {
    const x = m[1];
    const image = (x.match(/<media:thumbnail[^>]+url=["']([^"']+)/i) ||
      x.match(/<media:content[^>]+url=["']([^"']+)/i) ||
      x.match(/<enclosure[^>]+url=["']([^"']+)/i) || [,""])[1];
    return { title: tag(x,"title"), link: tag(x,"link"), image, source, category };
  }).filter(x => x.title && /^https:\/\//i.test(x.link));
}
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
  if (req.method !== "GET") return res.status(405).json({success:false,error:"Method not allowed"});
  try {
    const results = await Promise.all(FEEDS.map(async ([source,url,category]) => {
      const response = await fetch(url, {headers:{"user-agent":"SmartNowzNews/1.0"}});
      if (!response.ok) throw new Error(source + " RSS returned " + response.status);
      return parse(await response.text(), source, category);
    }));
    const items = results.flat().slice(0,100);
    return res.status(200).json({success:true,count:items.length,items,ownNewsCount:0});
  } catch (error) {
    return res.status(502).json({success:false,error:"News feeds are temporarily unavailable",detail:String(error.message || error)});
  }
};
