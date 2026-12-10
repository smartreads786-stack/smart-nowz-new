# SMART NOWZ

English-language news website with an Urdu/English interface toggle. The home page displays English publisher RSS headlines and English stories published through the Supabase-backed admin panel.

## Cloudflare Pages deployment

- Connect the GitHub repository: `smartreads786-stack/smart-nowz-new`.
- Framework preset: **None**.
- Build command: leave blank.
- Build output directory: `.` (repository root).
- Root directory: leave blank.
- Deploy the `main` branch.

The Cloudflare Pages Functions are in `functions/`:
- `/api/news` — publisher RSS headlines plus published SMART NOWZ stories.
- `/sitemap.xml` — dynamic sitemap including every published SMART NOWZ article.
- `/news/<id>` — server-rendered, indexable article pages with canonical metadata and NewsArticle structured data.
- `/robots.txt` — crawler instructions and sitemap location.

## Supabase setup (required for admin publishing)

1. Open the Supabase project used by `admin.html`.
2. Open **SQL Editor**.
3. Run the complete script in `supabase/schema.sql`.
4. In Supabase Authentication, create/confirm the admin user `smartreads786@gmail.com`.
5. Add the deployed Cloudflare Pages URL to Authentication > URL Configuration > Redirect URLs (include `https://YOUR-SITE.pages.dev/admin.html`).

The SQL enables row-level security: visitors can read published stories only; only the authenticated admin email can create, edit, or delete stories. The browser uses the Supabase publishable key, never a service-role key.

## Google Search Console

After the site is deployed, open:
- `https://YOUR-SITE.pages.dev/google5ede152eb2bcf56d.html` to verify the HTML file.
- `https://YOUR-SITE.pages.dev/sitemap.xml` to inspect the sitemap.

Then add and verify the exact deployed Pages URL as a URL-prefix property in Google Search Console, then submit `sitemap.xml`. The existing GSC Wizard connection may point to a different hostname; use the exact production hostname.

## Adsterra

Only the Native Banner placement is configured in `index.html`. The 300x250 banner, Popunder, and Social Bar placements have been removed. Adult ad categories should remain disabled in the Adsterra account. Actual ad delivery still depends on Adsterra site/account approval, campaign availability, visitor region, and browser privacy/ad-block settings.

## Important

A GitHub commit does not itself prove that Cloudflare has deployed the latest version. Confirm the latest deployment in Cloudflare Pages before submitting the sitemap or testing the live URLs.
