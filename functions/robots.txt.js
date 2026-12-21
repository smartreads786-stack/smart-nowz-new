// SMART NOWZ — Robots policy for search engines.
export async function onRequest({ request }) {
  const origin = new URL(request.url).origin;
  const body = `User-agent: *
Allow: /
Allow: /api/news
Disallow: /admin.html
Disallow: /api/

Sitemap: ${origin}/sitemap.xml
Sitemap: ${origin}/news-sitemap.xml
`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600"
    }
  });
}
