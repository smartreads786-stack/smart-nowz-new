// SMART NOWZ — Cloudflare Pages live news endpoint.
const FEEDS = [
  // Keep the homepage fast: use the main publisher feeds plus a small number
  // of reliable category backups instead of waiting on many overlapping feeds.
  ["BBC Pakistan (Asia)", "https://feeds.bbci.co.uk/news/world/asia/rss.xml", "Pakistan"],
  ["BBC Pakistan (Top Stories)", "https://feeds.bbci.co.uk/news/rss.xml", "Pakistan"],
  ["Google News Pakistan", "https://news.google.com/rss/search?q=Pakistan+OR+Islamabad+OR+Karachi+OR+Lahore+OR+Peshawar+OR+Quetta&hl=en-PK&gl=PK&ceid=PK:en", "Pakistan"],
  ["Dawn Pakistan", "https://www.dawn.com/feeds/pakistan/", "Pakistan"],
  ["BBC World", "https://feeds.bbci.co.uk/news/world/rss.xml", "World"],
  ["BBC Business", "https://feeds.bbci.co.uk/news/business/rss.xml", "Business"],
  ["BBC Technology", "https://feeds.bbci.co.uk/news/technology/rss.xml", "Technology"],
  ["BBC Education", "https://feeds.bbci.co.uk/news/education/rss.xml", "Education"],
  ["BBC Sport", "https://feeds.bbci.co.uk/sport/rss.xml", "Sports"],
  ["Google News World", "https://news.google.com/rss/search?q=world+news&hl=en&gl=US&ceid=US:en", "World"]
];


function decodeXml(value = "") {
  return String(value)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .trim();
}

function cleanText(value = "") {\n  return decodeXml(String(value))\n    .replace(/<[^>]*>/g, " ")\n    .replace(/\\u00a0/g, " ")\n    .replace(/[\\t\\r\\n ]+/g, " ")\n    .trim();\n}\n\nfunction readTag(xml, name) {
  const match = xml.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + "\\s*>", "i"));
  return decodeXml(match ? match[1] : "");
}

function safeHttps(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch (_) {
    return "";
  }
}

function parseFeed(xml, source, category) {
  const entries = [
    ...Array.from(xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi), m => ({ xml: m[1], atom: false })),
    ...Array.from(xml.matchAll(/<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi), m => ({ xml: m[1], atom: true }))
  ];

  return entries.map(({ xml: item, atom }) => {
    const title = readTag(item, "title");
    // Atom feeds may list a self link before the user-facing alternate link.
    const linkTags = Array.from(item.matchAll(/<link\b([^>]*)\/?>/gi));
    const alternateTag = linkTags.find(match => {
      const rel = (match[1].match(/\brel=["']([^"']+)["']/i) || [])[1];
      return !rel || rel.toLowerCase() === "alternate";
    });
    const atomHref = alternateTag && alternateTag[1].match(/\bhref=["']([^"']+)["']/i);
    const link = safeHttps(atom ? (atomHref ? atomHref[1] : "") : readTag(item, "link"));
    // Publishers place article photos in media tags or inside RSS description HTML.
    // Decode escaped HTML before checking embedded <img> tags.
    const decodedItem = decodeXml(item);
    const imageMatch =
      item.match(/<(?:media:thumbnail|media:content|enclosure)[^>]+url=["']([^"']+)["']/i) ||
      item.match(/<itunes:image[^>]+href=["']([^"']+)["']/i) ||
      decodedItem.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i) ||
      decodedItem.match(/<img\b[^>]*\bsrcset=["']([^"']+)["']/i);
    const date = readTag(item, "pubDate") || readTag(item, "published") || readTag(item, "updated") || readTag(item, "dc:date");
    const parsedDate = date ? new Date(date) : null;
    const description = readTag(item, "description") || readTag(item, "summary") || readTag(item, "content:encoded");
    return {
      title,
      link,
      image: imageMatch ? safeHttps(decodeXml(imageMatch[1]).split(",")[0].trim().split(/\s+/)[0]) : "",
      source,
      category,
      summary_en: description.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, 500),
      published_at: parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : ""
    };
  }).filter(item => {
    if (!item.title || !item.link) return false;
    if (category !== "Pakistan") return true;
    // These feeds are already scoped to Pakistan by their publisher/query; trust their entries.
    if (source.startsWith("Google News Pakistan") || source === "Dawn Pakistan" || source === "The Express Tribune Pakistan" || source === "The Nation Pakistan") return true;
    // Do not label general Asia stories as Pakistan news.
    const pakistanTerms = /\bpakistan\b|\bpakistani\b|islamabad|karachi|lahore|peshawar|quetta|balochistan|punjab|sindh|khyber|imran khan|shehbaz sharif|پاکستان|اسلام آباد|کراچی|لاہور|پشاور|کوئٹہ|ملتان|راولپنڈی|بلوچستان|پنجاب|سندھ|خیبر/i;
    return pakistanTerms.test(item.title + " " + item.summary_en);
  });
}

async function resolveArticleImage(link) {
  try {
    const response = await fetch(link, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; SMART-NOWZ/1.0)", "Accept": "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(5000),
      cf: { cacheTtl: 3600, cacheEverything: true }
    });
    if (!response.ok) return "";
    const html = (await response.text()).slice(0, 250000);
    const patterns = [
      /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
      /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i
    ];
    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match) {
        const image = safeHttps(new URL(decodeXml(match[1]), link).href);
        if (image) return image;
      }
    }
    return "";
  } catch (_) {
    return "";
  }
}

async function addMissingArticleImages(stories) {
  const candidates = stories.filter(story => !story.image && story.link).slice(0, 16);
  let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < candidates.length) {
      const story = candidates[next++];
      story.image = await resolveArticleImage(story.link);
    }
  }));
  return stories;
}

async function getPublishedStories(env) {
  const supabaseUrl = String(env.SUPABASE_URL || "https://vzccjdrryswxymayjcae.supabase.co").replace(/\/+$/, "");
  const supabaseKey = String(env.SUPABASE_KEY || "sb_publishable_OPx6ZMALQOMr1ST9804-xw_olZbyjDB");
  if (!supabaseUrl || !supabaseKey) return [];
  try {
    const response = await fetch(
      supabaseUrl + "/rest/v1/news?select=id,title_ur,title_en,category,image_url,summary_ur,summary_en,content_ur,content_en,source_url,published_at&status=eq.published&title_en=not.is.null&order=published_at.desc&limit=40",
      { headers: { apikey: supabaseKey }, signal: AbortSignal.timeout(5000) }
    );
    if (!response.ok) return [];
    const rows = await response.json();
    return rows.map(row => ({
      id: row.id,
      title: row.title_en || "SMART NOWZ",
      title_ur: row.title_ur || "",
      title_en: row.title_en || "",
      link: safeHttps(row.source_url || ""),
      image: safeHttps(row.image_url || ""),
      source: "SMART NOWZ",
      category: ({ "پاکستان":"Pakistan", "دنیا":"World", "کاروبار":"Business", "Technology":"Technology", "کھیل":"Sports", "صحت":"Health", "تعلیم":"Education" }[row.category] || row.category || "Pakistan"),
      summary_ur: row.summary_ur || "",
      summary_en: row.summary_en || "",
      content_ur: row.content_ur || "",
      content_en: row.content_en || "",
      published_at: row.published_at || ""
    }));
  } catch (_) {
    return [];
  }
}

export async function onRequest(context) {
  if (context.request.method !== "GET") {
    return Response.json({ success: false, error: "Method not allowed" }, { status: 405, headers: { Allow: "GET" } });
  }

  const [feedResults, ownStories] = await Promise.all([
    Promise.allSettled(FEEDS.map(async ([source, feedUrl, category]) => {
      const response = await fetch(feedUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; SMART-NOWZ/1.0)",
          "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, */*"
        },
        cf: { cacheTtl: 300, cacheEverything: true },
        signal: AbortSignal.timeout(3000)
      });
      if (!response.ok) throw new Error(source + " RSS HTTP " + response.status);
      return parseFeed(await response.text(), source, category);
    })),
    getPublishedStories(context.env || {})
  ]);

  const successfulFeeds = feedResults.filter(result => result.status === "fulfilled").length;
  const failedFeeds = feedResults.length - successfulFeeds;
  const feedDiagnostics = feedResults.map((result, index) => ({
    source: FEEDS[index][0],
    category: FEEDS[index][2],
    success: result.status === "fulfilled",
    itemCount: result.status === "fulfilled" ? result.value.length : 0,
    error: result.status === "rejected" ? String(result.reason && result.reason.message || result.reason).slice(0, 180) : ""
  }));

  const editorialStories = [{
    title: "Microsoft Clipchamp Limits Free Video Exports to 1080p, 4K Requires Paid Plan",
    title_en: "Microsoft Clipchamp Limits Free Video Exports to 1080p, 4K Requires Paid Plan",
    link: "https://www.windowslatest.com/2026/12/16/microsoft-used-to-make-great-free-apps-like-windows-movie-maker-but-now-windows-11s-clipchamp-wont-export-my-own-4k-iphone-video-unless-i-pay-for-microsoft-365/",
    image: "",
    source: "Windows Latest",
    category: "Technology",
    summary_en: "A Windows Latest test reports that Clipchamp's free Windows app exports edited videos up to 1080p, while 4K export requires an eligible Microsoft 365 subscription. The report also describes premium restrictions on some stock footage, sound effects and Brand Kit features. Free alternatives include DaVinci Resolve and Shotcut.",
    published_at: "2026-12-17T15:45:00.000Z"
  }, {
    title: "Pakistan Cuts Petrol Price to Rs306, Diesel to Rs315 per Litre",
    title_en: "Pakistan Cuts Petrol Price to Rs306, Diesel to Rs315 per Litre",
    link: "https://www.ogra.org.pk/index.php/download/19311?lang=en",
    image: "",
    source: "OGRA",
    category: "Pakistan",
    summary_en: "Pakistan's Oil and Gas Regulatory Authority announced revised petroleum prices effective 17 December 2026. The official notification sets petrol at Rs306 per litre, down Rs5, and high-speed diesel at Rs315 per litre, down Rs4. The changes are based on the federal government's approved petroleum pricing mechanism.",
    published_at: "2026-12-17T14:00:00.000Z"
  }, {
    title: "Rs200 Prize Bond Draw 108: Check December 15 Winning Numbers",
    title_en: "Rs200 Prize Bond Draw 108: Check December 15 Winning Numbers",
    link: "https://propakistani.pk/2026/12/15/rs-200-prize-bond-full-list-15-december-2026-winner-takes-home-rs-750000/",
    image: "",
    source: "ProPakistani",
    category: "Pakistan",
    summary_en: "The Rs200 prize bond draw No. 108 was held in Peshawar on 15 December 2026. Bond number 408692 won the first prize of Rs750,000. The five second-prize numbers are 549957, 597624, 184071, 613715 and 507394, each worth Rs250,000. A total of 2,394 third-prize bonds will receive Rs1,250 each. Bondholders should verify the complete list with National Savings before making a claim.",
    published_at: "2026-12-17T13:30:00.000Z"
  }, {
    id: "smart-nowz-pak-wi-1st-odi-2026-12-15",
    title: "Pakistan Women Beat West Indies by Five Wickets in First ODI",
    title_en: "Pakistan Women Beat West Indies by Five Wickets in First ODI",
    link: "https://m.cricbuzz.com/live-cricket-scorecard/179444/wiw-vs-pakw-1st-odi-pakistan-women-tour-of-west-indies-2026",
    image: "",
    source: "SMART NOWZ Sports Desk",
    category: "Sports",
    summary_en: "Pakistan Women began their ICC Women’s Championship ODI series in the West Indies with a five-wicket win at Windsor Park, Roseau. West Indies made 241 for 9, led by Shemaine Campbelle’s 71 and Chinelle Henry’s 43. Fatima Sana took 3 for 47. Pakistan chased the target in 45.1 overs, finishing on 244 for 5. Fatima Sana led the reply with an unbeaten 77 from 74 balls, while Najiha Alvi remained not out on 62. The victory gives Pakistan a 1–0 lead in the three-match series.",
    content_en: "Pakistan Women opened their three-match ODI series against West Indies with a five-wicket victory at Windsor Park in Roseau. West Indies posted 241 for 9 in 50 overs, with Shemaine Campbelle scoring 71 and Chinelle Henry adding 43. Pakistan captain Fatima Sana claimed three wickets for 47 runs.\n\nPakistan reached 244 for 5 in 45.1 overs. Fatima Sana anchored the chase with an unbeaten 77 from 74 deliveries, and Najiha Alvi supported her with an unbeaten 62. Muneeba Ali also contributed 37.\n\nThe result puts Pakistan 1–0 ahead in the three-match ODI series, with the second match scheduled for 17 December. The series forms part of the ICC Women’s Championship 2025–29.",
    published_at: "2026-12-15T18:00:00.000Z"
  }];
  const combined = [...editorialStories, ...ownStories, ...feedResults.flatMap(result => result.status === "fulfilled" ? result.value : [])]\n    .map(item => ({ ...item, summary_en: cleanText(item.summary_en), summary_ur: cleanText(item.summary_ur) }));
  const seen = new Set();
  const uniqueItems = combined.filter(item => {
    const key = item.link || item.title.toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => {
    const at = Date.parse(a.published_at || "") || 0;
    const bt = Date.parse(b.published_at || "") || 0;
    return bt - at;
  });

  // Keep category feeds visible instead of letting high-volume feeds crowd
  // Pakistan and Sports out of the 100-story homepage response.
  const selected = [];
  const selectedKeys = new Set();
  const categoryCounts = new Map();
  for (const item of uniqueItems) {
    const category = String(item.category || "Other");
    const count = categoryCounts.get(category) || 0;
    if (count < 25) {
      selected.push(item);
      selectedKeys.add(item.link || item.title.toLocaleLowerCase());
      categoryCounts.set(category, count + 1);
    }
  }
  if (selected.length < 100) {
    for (const item of uniqueItems) {
      const key = item.link || item.title.toLocaleLowerCase();
      if (!selectedKeys.has(key)) {
        selected.push(item);
        selectedKeys.add(key);
        if (selected.length === 100) break;
      }
    }
  }
  // Do not fetch each publisher article page during the homepage API request.
  // RSS-provided images are used immediately; this avoids up to 16 extra network waits.
  const items = selected.slice(0, 100);
  if (!items.length) {
    return Response.json({
      success: false,
      error: "News feeds are temporarily unavailable",
      feedsFailed: failedFeeds,
      feedsChecked: FEEDS.length,
      feedDiagnostics
    }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }

  return Response.json({
    success: true,
    count: items.length,
    items,
    ownNewsCount: ownStories.length,
    feedsChecked: FEEDS.length,
    feedsSucceeded: successfulFeeds,
    feedsFailed: failedFeeds,
    feedDiagnostics
  }, {
    headers: {
      "Cache-Control": "public, max-age=30, s-maxage=600, stale-while-revalidate=3600",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
