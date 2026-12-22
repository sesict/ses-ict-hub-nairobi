import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withPublicCatalogCache } from '../src/lib/catalog-cache';

function mockCache() {
  const values = new Map<string, Response>();
  return {
    values,
    async match(request: Request) { return values.get(request.url)?.clone(); },
    async put(request: Request, response: Response) { values.set(request.url, response.clone()); }
  };
}

test('fresh anonymous cache avoids repeat origin reads and retains exact prices', async () => {
  const cache = mockCache();
  let reads = 0;
  const load = async () => { reads++; return [{ slug: 'hp', price_kes: 54000, in_stock: true }]; };
  const url = 'https://test.supabase.co';
  assert.deepEqual(await withPublicCatalogCache(url, load, cache, () => 1000), await withPublicCatalogCache(url, load, cache, () => 2000));
  assert.equal(reads, 1);
});

test('expired cache refreshes prices and never serves stale data after a failure', async () => {
  const cache = mockCache();
  const url = 'https://test.supabase.co';
  await withPublicCatalogCache(url, async () => [{ price_kes: 54000 }], cache, () => 1000);
  assert.deepEqual(await withPublicCatalogCache(url, async () => [{ price_kes: 57500 }], cache, () => 122000), [{ price_kes: 57500 }]);
  await assert.rejects(() => withPublicCatalogCache(url, async () => { throw new Error('402'); }, cache, () => 243000), /402/);
});

test('separate projects do not share results', async () => {
  const cache = mockCache();
  await withPublicCatalogCache('https://one.supabase.co', async () => [1], cache, () => 1000);
  assert.deepEqual(await withPublicCatalogCache('https://two.supabase.co', async () => [2], cache, () => 2000), [2]);
});

test('cache access failures do not block a successful origin read', async () => {
  const cache = { async match() { throw new Error('offline'); }, async put() { throw new Error('offline'); } };
  assert.deepEqual(await withPublicCatalogCache('https://test.supabase.co', async () => [42], cache), [42]);
});

test('failed origin retrieval is not cached', async () => {
  const cache = mockCache();
  await assert.rejects(() => withPublicCatalogCache('https://test.supabase.co', async () => { throw new Error('402'); }, cache));
  assert.equal(cache.values.size, 0);
});
