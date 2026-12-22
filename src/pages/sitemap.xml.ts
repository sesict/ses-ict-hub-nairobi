import { setPublicCacheHeaders } from '../lib/http-cache';
import { STOREFRONT_CATEGORIES } from '../lib/productPresentation';
import { getPublicCatalog } from '../lib/catalog';
import type { APIRoute } from 'astro';
import { blogPosts } from '../lib/homepageContent';

import { sitemapLastmod, xmlEscape } from '../lib/seo';

export const GET: APIRoute = async (context) => {
    const products = await getPublicCatalog(context?.locals);

    const categories = STOREFRONT_CATEGORIES.map((category) => category.slug);
    const pages = ['', 'shop', 'contact', 'faq', 'blog'];

    const baseUrl = 'https://sesicthub.co.ke';

    const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  ${pages.map(page => `
    <url>
      <loc>${baseUrl}/${page}</loc>
      <changefreq>daily</changefreq>
      <priority>${page === '' ? '1.0' : '0.8'}</priority>
    </url>
  `).join('')}
  ${categories.map(cat => `
    <url>
      <loc>${baseUrl}/category/${cat}</loc>
      <changefreq>daily</changefreq>
      <priority>0.8</priority>
    </url>
  `).join('')}
  ${products.map(prod => `
    <url>
      <loc>${xmlEscape(`${baseUrl}/product/${encodeURIComponent(prod.slug)}`)}</loc>
      ${sitemapLastmod(prod.updated_at) ? `<lastmod>${sitemapLastmod(prod.updated_at)}</lastmod>` : ''}
      <changefreq>weekly</changefreq>
      <priority>0.6</priority>
    </url>
  `).join('')}
  ${blogPosts.map(post => `
    <url>
      <loc>${xmlEscape(baseUrl + post.href)}</loc>
      <changefreq>monthly</changefreq>
      <priority>0.6</priority>
    </url>
  `).join('')}
</urlset>`;

    const headers = new Headers({
      'Content-Type': 'application/xml'
    });
    setPublicCacheHeaders(headers, new Request('https://sesicthub.co.ke/sitemap.xml'), {
      sMaxAge: 21600,
      staleWhileRevalidate: 86400
    });

    return new Response(sitemap, { headers });
}
