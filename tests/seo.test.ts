import assert from 'node:assert/strict';
import test from 'node:test';
import { getProductSeo, getListingSeo, xmlEscape, sitemapLastmod } from '../src/lib/seo';
import type { CatalogProduct } from '../src/types/catalog';
const product: CatalogProduct = { slug: 'hp-1030-g7', title: 'HP 1030 G7', category: 'laptops', price_kes: 52000, condition: 'refurbished', meta_description: 'HP 1030 G7 available in Nairobi. Price: KES 59,000.', short_specs: 'Core i7, 16GB RAM, 512GB SSD' };
test('stale price text is excluded without modifying product data', () => {
  const seo = getProductSeo(product);
  assert.doesNotMatch(seo.description, /59,000/);
  assert.match(seo.description, /Nairobi, Kenya/);
  assert.equal(product.price_kes, 52000);
});
test('preserve editorial descriptions and avoid double brand suffix', () => {
  const seo = getProductSeo({...product, seo_title: 'HP EliteBook | SES ICT HUB', meta_description: 'Business laptop with 16GB RAM.'});
  assert.equal(seo.title, 'HP EliteBook');
  assert.equal(seo.description, 'Business laptop with 16GB RAM.');
});
test('clean pagination is self-canonical; filters are noindex', () => {
  assert.deepEqual(getListingSeo('/category/laptops', new URLSearchParams('page=2')), {canonical:'/category/laptops?page=2', noindex:false});
  assert.deepEqual(getListingSeo('/shop', new URLSearchParams('sort=price_asc')), {canonical:'/shop', noindex:true});
  assert.deepEqual(getListingSeo('/shop', new URLSearchParams('utm_source=google')), {canonical:'/shop', noindex:false});
});
test('sitemap escapes XML and omits unknown dates', () => {
  assert.equal(xmlEscape('a&b<c'), 'a&amp;b&lt;c');
  assert.equal(sitemapLastmod('bad date'), '');
  assert.equal(sitemapLastmod('2026-12-19T13:00:00Z'), '2026-12-19');
});
