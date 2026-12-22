import type { CatalogProduct } from '../types/catalog';

function plain(value: unknown) {
  return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function shorten(value: string, max: number) {
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return (space > max * 0.7 ? cut.slice(0, space) : cut).trimEnd() + '…';
}

function containsPrice(value: string) {
  return /\b(?:price\s*:|(?:kes|kshs?\.?)\s*\d)/i.test(value);
}

export function getProductSeo(product: CatalogProduct) {
  const name = plain(product.title) || 'Product';
  const customTitle = plain(product.seo_title).replace(/\s*[|–-]\s*SES ICT HUB(?: LTD)?$/i, '');
  const title = shorten(customTitle && !containsPrice(customTitle) ? customTitle : name, 85);
  const customDescription = plain(product.meta_description);
  const condition = product.condition === 'refurbished' ? 'Refurbished' : product.condition === 'brand_new' ? 'Brand new' : '';
  const specs = plain(product.short_specs);
  const parts = [name, condition && !name.toLowerCase().includes(condition.toLowerCase()) ? condition : '', specs && !containsPrice(specs) && !name.toLowerCase().includes(specs.toLowerCase()) ? specs : ''].filter(Boolean);
  const fallback = shorten(parts.join(' · '), 115) + '. Shop at SES ICT HUB in Nairobi, Kenya.';
  return { title, description: shorten(customDescription && !containsPrice(customDescription) ? customDescription : fallback, 160) };
}

export function getListingSeo(path: string, params: URLSearchParams) {
  const page = params.get('page') || '1';
  const filtered = [...params.keys()].some(key => key !== 'page' && !key.startsWith('utm_') && key !== 'gclid');
  const valid = /^[1-9]\d*$/.test(page);
  return {
    canonical: valid && Number(page) > 1 && !filtered ? path + '?page=' + page : path,
    noindex: filtered || !valid
  };
}

export function xmlEscape(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export function sitemapLastmod(value: unknown) {
  if (!value) return '';
  const parsed = new Date(String(value));
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString().split('T')[0] : '';
}
