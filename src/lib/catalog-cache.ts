// Only the anonymous, public catalog is cached. Checkout's targeted lookups bypass this.
export const PUBLIC_CATALOG_TTL_SECONDS = 120;

type EdgeCache = {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
};

export function getPublicCatalogEdgeCache(): EdgeCache | undefined {
  const available = (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches;
  return available?.default;
}

export async function withPublicCatalogCache<T>(
  projectUrl: string,
  load: () => Promise<T[]>,
  cache: EdgeCache | undefined = getPublicCatalogEdgeCache(),
  now: () => number = Date.now
): Promise<T[]> {
  if (!cache) return load();
  // This synthetic key is never fetched from the network. Isolate different
  // Supabase projects and schema versions without embedding credentials.
  const project = new URL(projectUrl).hostname;
  const key = new Request('https://sesicthub.co.ke/__internal/catalog-cache/v1/' + encodeURIComponent(project));
  try {
    const hit = await cache.match(key);
    if (hit?.ok) {
      const saved = await hit.json() as { expiresAt?: number; products?: T[] };
      if (typeof saved?.expiresAt === 'number' && saved.expiresAt > now() && Array.isArray(saved.products)) {
        return saved.products;
      }
    }
  } catch {
    // A cache error must not prevent a healthy live catalog from working.
  }

  const products = await load();
  // Never cache an upstream error, stale data, or incomplete responses.
  try {
    const response = new Response(JSON.stringify({
      expiresAt: now() + PUBLIC_CATALOG_TTL_SECONDS * 1000,
      products
    }), { headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=' + PUBLIC_CATALOG_TTL_SECONDS
    } });
    await cache.put(key, response);
  } catch {
    // Oversize items, local previews and cache failures remain live-first.
  }
  return products;
}
