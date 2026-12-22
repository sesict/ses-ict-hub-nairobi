import { setPublicCacheHeaders } from '../lib/http-cache';
import { getPublicCatalog } from '../lib/catalog';
import { isEmergencyCatalogMode } from '../lib/emergency-mode';
import type { APIContext } from 'astro';
import { buildProductsItemCollectionJsonLd } from '../lib/structuredData';

const publicSupabaseUrl = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.PUBLIC_SUPABASE_URL;

export async function GET(context?: Pick<APIContext, 'locals'>) {
  if (isEmergencyCatalogMode()) return new Response('Live product offers temporarily unavailable', { status: 503, headers: { 'Retry-After': '3600', 'Cache-Control': 'no-store' } });
  const headers = new Headers({
    'Content-Type': 'application/ld+json; charset=utf-8'
  });
  setPublicCacheHeaders(headers, new Request('https://sesicthub.co.ke/products-jsonld-schema.json'), {
    sMaxAge: 21600,
    staleWhileRevalidate: 86400
  });

  return new Response(
    JSON.stringify(
      buildProductsItemCollectionJsonLd(await getPublicCatalog(context?.locals), {
        siteBase: 'https://sesicthub.co.ke',
        publicSupabaseUrl,
        fallbackImage: '/product-placeholder.svg'
      })
    ),
    { headers }
  );
}
