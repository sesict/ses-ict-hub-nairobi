import { createClient } from '@supabase/supabase-js';
import { getRuntimeEnv } from './runtime';
import { withPublicCatalogCache } from './catalog-cache';
import { isEmergencyCatalogMode } from './emergency-mode';
import type { SessionLocals } from './app-types';
import type { CatalogProduct, HomepageBrandCount, HomepageCategoryCount } from '../types/catalog';
import { buildBrandFilterHref } from './filters';
import { hasResolvableProductImage } from './images';
import { getCompareAtPrice } from './pricing';
import { getCategorySlug, normalizeText, parsePositiveNumber } from './productPresentation';

const LOW_STOCK_THRESHOLD = 3;
const IMAGE_OVERRIDES_COLUMN = 'image_overrides';
const HOMEPAGE_PRODUCT_COLUMN_NAMES = [
  'id',
  'slug',
  'title',
  'category',
  'categories',
  'brand',
  'price_kes',
  'compare_at_kes',
  'in_stock',
  'stock_qty',
  'condition',
  'refurb_grade',
  'short_specs',
  'description',
  'warranty_months',
  'images',
  'image_overrides',
  'featured_home',
  'featured_rank',
  'sku',
  'status',
  'cpu',
  'ram_gb',
  'storage_gb',
  'storage_type',
  'screen_in',
  'collections',
  'tags',
  'seo_title',
  'meta_description',
  'created_at',
  'updated_at'
];

type HomepageCatalogQueryError = {
  code?: string | null;
  details?: string | null;
  hint?: string | null;
  message?: string | null;
};

const HOME_CATEGORY_META: Array<Omit<HomepageCategoryCount, 'count'>> = [
  {
    key: 'laptops',
    label: 'Laptops',
    description: 'Work, school, and everyday productivity picks.',
    href: '/category/laptops',
    accent: '#155dfc'
  },
  {
    key: 'gaming-laptops',
    label: 'Gaming Laptops',
    description: 'Dedicated graphics and high-performance laptop options.',
    href: '/category/gaming-laptops',
    accent: '#7c3aed'
  },
  {
    key: 'smartphones',
    label: 'Smartphones',
    description: 'Daily-use phones with clear condition and stock updates.',
    href: '/category/smartphones',
    accent: '#0f766e'
  },
  {
    key: 'printers',
    label: 'Printers',
    description: 'Home and office printers for fast setup.',
    href: '/category/printers',
    accent: '#ea580c'
  },
  {
    key: 'desktops',
    label: 'Desktops',
    description: 'Desk-ready machines for business and office work.',
    href: '/category/desktops',
    accent: '#4f46e5'
  },
  {
    key: 'monitors',
    label: 'Monitors',
    description: 'Display upgrades for desks, schools, and offices.',
    href: '/category/monitors',
    accent: '#0891b2'
  },
  {
    key: 'projectors',
    label: 'Projectors',
    description: 'Presentation-ready projectors for office and learning spaces.',
    href: '/category/projectors',
    accent: '#9333ea'
  },
  {
    key: 'ups',
    label: 'UPS',
    description: 'Backup power options for devices and office setups.',
    href: '/category/ups',
    accent: '#16a34a'
  },
  {
    key: 'tablets',
    label: 'Tablets',
    description: 'Portable tablets and detachable devices.',
    href: '/category/tablets',
    accent: '#2563eb'
  },
  {
    key: 'software',
    label: 'Software',
    description: 'Security and productivity software packages.',
    href: '/category/software',
    accent: '#dc2626'
  },
  {
    key: 'networking',
    label: 'Networking',
    description: 'Connectivity devices for home and office networks.',
    href: '/category/networking',
    accent: '#0d9488'
  }
];

const PREFERRED_HOME_BRANDS = ['HP', 'Dell', 'Lenovo', 'Apple', 'Samsung', 'Epson'];
type CatalogRuntimeSource = { locals?: SessionLocals | null } | SessionLocals | null | undefined;
let homepageImageOverridesAvailable: boolean | null = null;

export interface CatalogSearchFilters {
  query?: string | null;
  category?: string | null;
  condition?: string | null;
  minPrice?: number | null;
  maxPrice?: number | null;
}

function toStringOrNull(value: unknown) {
  const normalized = normalizeText(value);
  return normalized || null;
}

function toNumberOrNull(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toBoolean(value: unknown) {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }

  return null;
}

function toStringArray(value: unknown) {
  if (Array.isArray(value)) {
    return value.map((entry) => normalizeText(entry)).filter(Boolean);
  }

  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();
  if (!normalized) {
    return null;
  }

  if (normalized.startsWith('[')) {
    try {
      const parsed = JSON.parse(normalized);
      return Array.isArray(parsed) ? parsed.map((entry) => normalizeText(entry)).filter(Boolean) : null;
    } catch {
      return null;
    }
  }

  return normalized
    .split(',')
    .map((entry) => normalizeText(entry))
    .filter(Boolean);
}

export function getHomepageProductColumns(includeImageOverrides = true) {
  return buildProductSelectColumns(HOMEPAGE_PRODUCT_COLUMN_NAMES, includeImageOverrides);
}

export function buildProductSelectColumns(columns: string[], includeImageOverrides = true) {
  return Array.from(
    new Set(
      columns.filter((column) => includeImageOverrides || column !== IMAGE_OVERRIDES_COLUMN)
    )
  ).join(',');
}

export function isMissingImageOverridesError(error: HomepageCatalogQueryError | null | undefined) {
  if (!error || error.code !== '42703') {
    return false;
  }

  const errorText = [error.message, error.details, error.hint]
    .filter((value) => typeof value === 'string' && value.trim())
    .join(' ');

  return /image_overrides/i.test(errorText);
}

type ProductQueryResult<T> = {
  data: T;
  error: HomepageCatalogQueryError | null;
};

export async function runProductsQuery<T>(
  runQuery: (selectClause: string) => PromiseLike<ProductQueryResult<T>>,
  columns: string[],
  warningMessage = 'Products query missing products.image_overrides; retrying without that column.'
) {
  const baseColumns = Array.from(new Set(columns));
  const initialIncludeImageOverrides =
    baseColumns.includes(IMAGE_OVERRIDES_COLUMN) && homepageImageOverridesAvailable !== false;
  let result = await runQuery(buildProductSelectColumns(baseColumns, initialIncludeImageOverrides));

  if (initialIncludeImageOverrides && isMissingImageOverridesError(result.error)) {
    homepageImageOverridesAvailable = false;
    console.warn(warningMessage);
    result = await runQuery(buildProductSelectColumns(baseColumns, false));
  } else if (!result.error && initialIncludeImageOverrides) {
    homepageImageOverridesAvailable = true;
  }

  return result;
}

export function normalizeCatalogProduct(row: Record<string, unknown>): CatalogProduct {
  const warrantyMonths = toNumberOrNull(row.warranty_months);
  const compareAt = toNumberOrNull(row.compare_at_kes ?? row.compare_at_price);
  const inStock = toBoolean(row.in_stock);
  const stockQty = toNumberOrNull(row.stock_qty);
  const stockStatus = !inStock ? 'out_of_stock' : stockQty !== null && stockQty > 0 && stockQty <= LOW_STOCK_THRESHOLD ? 'low_stock' : 'in_stock';

  return {
    id: toStringOrNull(row.id) || undefined,
    slug: normalizeText(row.slug),
    title: normalizeText(row.title),
    category: normalizeText(row.category),
    categories: Array.isArray(row.categories)
      ? row.categories.map((entry) => normalizeText(entry)).filter(Boolean)
      : null,
    brand: toStringOrNull(row.brand),
    price_kes: Math.max(0, toNumberOrNull(row.price_kes) ?? 0),
    compare_at_kes: compareAt,
    compare_at_price: compareAt,
    short_specs: toStringOrNull(row.short_specs),
    short_description: toStringOrNull(row.short_description),
    description: toStringOrNull(row.description),
    description_html: toStringOrNull(row.description_html),
    condition: toStringOrNull(row.condition),
    refurb_grade: toStringOrNull(row.refurb_grade),
    warranty_months: warrantyMonths,
    warranty: warrantyMonths ? `${Math.round(warrantyMonths)} month warranty` : toStringOrNull(row.warranty),
    stock_status: toStringOrNull(row.stock_status) || stockStatus,
    in_stock: inStock ?? false,
    stock_qty: stockQty,
    parsed_specs_json:
      typeof row.parsed_specs_json === 'object' && row.parsed_specs_json !== null
        ? (row.parsed_specs_json as Record<string, unknown>)
        : null,
    images: (row.images as CatalogProduct['images']) ?? null,
    image_overrides: (row.image_overrides as CatalogProduct['image_overrides']) ?? null,
    featured_home: toBoolean(row.featured_home),
    featured_rank: toNumberOrNull(row.featured_rank),
    sku: toStringOrNull(row.sku),
    status: toStringOrNull(row.status),
    cpu: toStringOrNull(row.cpu),
    ram_gb: toNumberOrNull(row.ram_gb),
    storage_gb: toNumberOrNull(row.storage_gb),
    storage_type: toStringOrNull(row.storage_type),
    screen_in: toNumberOrNull(row.screen_in),
    collections: toStringArray(row.collections),
    tags: toStringArray(row.tags),
    seo_title: toStringOrNull(row.seo_title),
    meta_description: toStringOrNull(row.meta_description),
    created_at: toStringOrNull(row.created_at),
    updated_at: toStringOrNull(row.updated_at)
  };
}

export function normalizeCatalogProducts(rows: Array<Record<string, unknown>>) {
  return rows.map((row) => normalizeCatalogProduct(row));
}

export function isProductInStock(product: CatalogProduct) {
  return product.in_stock === true;
}

export function isLowStockProduct(product: CatalogProduct) {
  const quantity = parsePositiveNumber(product.stock_qty);
  return isProductInStock(product) && quantity !== null && quantity <= LOW_STOCK_THRESHOLD;
}

export function getProductStockLabel(product: CatalogProduct) {
  if (!isProductInStock(product)) {
    return 'Out of Stock';
  }

  return isLowStockProduct(product) ? 'Low Stock' : 'In Stock';
}

export function getConditionLabel(product: CatalogProduct) {
  if (normalizeText(product.condition).toLowerCase() === 'brand_new') {
    return 'Brand New';
  }

  if (normalizeText(product.condition).toLowerCase() === 'refurbished') {
    return 'Ex-uk Grade A refurb';
  }

  return '';
}

export function hasCatalogImage(product: CatalogProduct) {
  return hasResolvableProductImage(product);
}

export function filterVisibleCatalogProducts(products: CatalogProduct[]) {
  return products.filter((product) => product.slug && product.title && product.price_kes > 0 && hasCatalogImage(product));
}

export function getCatalogCategoryKey(product: CatalogProduct) {
  const categorySource = Array.isArray(product.categories) && product.categories.length > 0
    ? product.categories[0]
    : product.category;

  return getCategorySlug(categorySource) || normalizeText(categorySource).toLowerCase();
}

export function isStorageProduct(product: CatalogProduct) {
  if (getCatalogCategoryKey(product) !== 'accessories') {
    return false;
  }

  const source = [
    product.title,
    product.short_specs,
    product.description,
    product.storage_type,
    ...(product.collections || []),
    ...(product.tags || [])
  ]
    .map((entry) => normalizeText(entry).toLowerCase())
    .join(' ');

  return /(ssd|hdd|storage|external hard|hard drive|flash drive|usb drive|memory card|portable ssd|nvme|storejet)/.test(source);
}

export function getProductSpecChips(product: CatalogProduct, limit = 3) {
  const chips: string[] = [];
  const seen = new Set<string>();

  const pushChip = (value: string) => {
    const normalized = normalizeText(value);
    const key = normalized.toLowerCase();
    if (!normalized || normalized.length > 36 || seen.has(key)) {
      return;
    }

    seen.add(key);
    chips.push(normalized);
  };

  if (product.cpu) {
    pushChip(product.cpu);
  }

  if (product.ram_gb) {
    pushChip(`${Math.round(product.ram_gb)}GB RAM`);
  }

  if (product.storage_gb || product.storage_type) {
    const storageValue = product.storage_gb
      ? product.storage_gb >= 1024 && product.storage_gb % 1024 === 0
        ? `${product.storage_gb / 1024}TB`
        : `${Math.round(product.storage_gb)}GB`
      : '';
    pushChip(`${storageValue}${storageValue && product.storage_type ? ' ' : ''}${normalizeText(product.storage_type).toUpperCase()}`.trim());
  }

  if (product.screen_in) {
    pushChip(`${String(product.screen_in).replace(/\.0$/, '')}" Display`);
  }

  const shortSpecs = normalizeText(product.short_specs);
  if (shortSpecs) {
    shortSpecs
      .split(/\s*[|,;•]\s*/)
      .map((entry) => entry.replace(/\s+/g, ' ').trim())
      .forEach(pushChip);
  }

  return chips.slice(0, limit);
}

let emergencyProducts: CatalogProduct[] | undefined;

export async function getPublicCatalog(source?: CatalogRuntimeSource, slugs?: string[]) {
  if (isEmergencyCatalogMode()) {
    // Do not permit snapshot prices to validate purchases or targeted queries.
    if (slugs) throw new Error('Live catalog access is temporarily unavailable.');
    if (!emergencyProducts) {
      const { emergencyCatalogRows } = await import('./emergency-catalog');
      emergencyProducts = normalizeCatalogProducts(emergencyCatalogRows)
        .filter((product) => product.slug && product.title && product.price_kes > 0)
        .map((product) => ({ ...product, id: product.slug }));
    }
    return [...emergencyProducts];
  }
  const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_ANON_KEY: key } = getRuntimeEnv(source);
  if (!url || !key) {
    const { getAllLocalCatalogProducts } = await import('./products');
    return getAllLocalCatalogProducts().filter((product) => !slugs || slugs.includes(product.slug));
  }
  if (slugs?.length === 0) return [];

  const load = async () => {
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
    const productsBySlug = new Map<string, CatalogProduct>();
    let lastSlug: string | undefined;

    while (true) {
      const { data, error } = await runProductsQuery((columns) => {
        let query = supabase.from('products').select(columns).eq('status', 'active');
        if (slugs) query = query.in('slug', slugs);
        if (lastSlug) query = query.gt('slug', lastSlug);
        return query.order('slug').limit(500).abortSignal(AbortSignal.timeout(5000));
      }, HOMEPAGE_PRODUCT_COLUMN_NAMES);

      if (error || !data) {
        console.error('Unable to read the public product catalog', error?.code);
        throw new Error('The product catalog is temporarily unavailable.');
      }
      if (data.length === 0) break;

      const page = normalizeCatalogProducts(data as unknown as Record<string, unknown>[]);
      for (const product of page) {
        if (product.slug && product.title && product.price_kes > 0) {
          // The storefront has always keyed saved carts by slug.
          productsBySlug.set(product.slug, { ...product, id: product.slug });
        }
      }
      if (slugs) break;
      const nextSlug = page.at(-1)?.slug;
      if (!nextSlug || nextSlug === lastSlug) {
        throw new Error('Unable to advance the product catalog query.');
      }
      lastSlug = nextSlug;
    }

    return [...productsBySlug.values()];
  };

  // Targeted lookups (including checkout validation) always read live prices.
  return slugs ? load() : withPublicCatalogCache(url, load);
}

export async function getHomepageProducts(source?: CatalogRuntimeSource) {
  const { getPublishedCatalogProducts } = await import('./products');
  return getPublishedCatalogProducts(source);
}

export async function searchCatalogProducts(source: CatalogRuntimeSource, filters: CatalogSearchFilters = {}) {
  const { getPublishedCatalogProducts } = await import('./products');
  const catalog = await getPublishedCatalogProducts(source);
  const terms = normalizeText(filters.query).toLowerCase().split(/\s+/).filter(Boolean);
  const minPrice = filters.minPrice == null ? null : Number(filters.minPrice);
  const maxPrice = filters.maxPrice == null ? null : Number(filters.maxPrice);
  return catalog.filter((product) => {
    const haystack = [
      product.title, product.slug, product.brand, product.category,
      product.short_specs, product.short_description, product.description,
      ...(product.tags || [])
    ].map((entry) => normalizeText(entry).toLowerCase()).join(' ');
    const matchesQuery = terms.every((term) => haystack.includes(term));
    const matchesCategory = !filters.category || getCategorySlug(product.categories?.[0] || product.category) === getCategorySlug(filters.category);
    const matchesCondition = !filters.condition || normalizeText(product.condition).toLowerCase() === normalizeText(filters.condition).toLowerCase();
    const price = Number(product.price_kes || 0);
    return matchesQuery && matchesCategory && matchesCondition &&
      (minPrice === null || price >= minPrice) && (maxPrice === null || price <= maxPrice);
  }).sort((left, right) => Number(right.featured_home) - Number(left.featured_home) ||
    (left.price_kes || 0) - (right.price_kes || 0));
}

export async function getCategoryCounts(products?: CatalogProduct[]) {
  const catalog = products ?? (await getHomepageProducts());

  return HOME_CATEGORY_META.map((category) => ({
    ...category,
    count:
      category.key === 'storage'
        ? catalog.filter(isStorageProduct).length
        : catalog.filter((product) => getCatalogCategoryKey(product) === category.key).length
  }));
}

export async function getBrandCounts(products?: CatalogProduct[]) {
  const catalog = products ?? (await getHomepageProducts());
  const counts = new Map<string, number>();

  for (const product of catalog) {
    const brand = normalizeText(product.brand);
    if (!brand) {
      continue;
    }

    counts.set(brand, (counts.get(brand) || 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((left, right) => {
      const countDelta = right[1] - left[1];
      if (countDelta !== 0) {
        return countDelta;
      }

      const leftPreference = PREFERRED_HOME_BRANDS.indexOf(left[0]);
      const rightPreference = PREFERRED_HOME_BRANDS.indexOf(right[0]);
      if (leftPreference !== rightPreference) {
        return (leftPreference === -1 ? Number.MAX_SAFE_INTEGER : leftPreference) -
          (rightPreference === -1 ? Number.MAX_SAFE_INTEGER : rightPreference);
      }

      return left[0].localeCompare(right[0]);
    })
    .map(([brand, count]) => ({
      brand,
      count,
      href: buildBrandFilterHref(brand, { sort: 'featured', in_stock: 1 })
    })) as HomepageBrandCount[];
}

export async function getHomepageFeaturedProducts(products?: CatalogProduct[]) {
  const catalog = products ?? (await getHomepageProducts());
  const { selectFeaturedProducts } = await import('./homepage');
  return selectFeaturedProducts(catalog);
}

export async function getDealsProducts(products?: CatalogProduct[]) {
  const catalog = products ?? (await getHomepageProducts());
  const { selectDealsProducts } = await import('./homepage');
  return selectDealsProducts(catalog);
}

export function countMerchandisingBrands(products: CatalogProduct[]) {
  return new Set(
    products
      .map((product) => normalizeText(product.brand))
      .filter(Boolean)
  ).size;
}

export function countValidDeals(products: CatalogProduct[]) {
  return products.filter((product) => (getCompareAtPrice(product) ?? 0) > product.price_kes).length;
}
