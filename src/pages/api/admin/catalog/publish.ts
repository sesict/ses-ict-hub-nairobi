import type { APIRoute } from 'astro';
import { buildPathWithMessage } from '../../../../lib/auth-utils';
import { getSessionContext, redirectToLogin } from '../../../../lib/server-auth';
import { createAdminSupabaseClient } from '../../../../lib/supabase-admin';

export const prerender = false;

const ALLOWED_CATEGORIES = new Set([
  'laptops', 'gaming-laptops', 'smartphones', 'printers', 'desktops',
  'accessories', 'monitors', 'projectors', 'tablets', 'software', 'ups', 'networking'
]);

function slugify(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 140);
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character] || character);
}

function redirectWith(request: Request, key: 'message' | 'error', value: string) {
  const destination = new URL('/admin/catalog', request.url);
  destination.searchParams.set(key, value);
  return Response.redirect(destination, 303);
}

export const POST: APIRoute = async (context) => {
  const session = await getSessionContext(context);
  if (!session.user) return redirectToLogin(context.request);
  if (!session.isAdmin) return redirectWith(context.request, 'error', 'Only admins can publish catalog products.');

  const origin = context.request.headers.get('origin');
  if (origin && origin !== new URL(context.request.url).origin) {
    return new Response('Forbidden', { status: 403 });
  }

  const form = await context.request.formData();
  const title = String(form.get('title') || '').trim().slice(0, 160);
  const brand = String(form.get('brand') || '').trim().slice(0, 60);
  const category = String(form.get('category') || '').trim().toLowerCase();
  const specs = String(form.get('short_specs') || '').trim().slice(0, 300);
  const imageUrl = String(form.get('image_url') || '').trim();
  const condition = String(form.get('condition') || 'refurbished');
  const requestedSlug = String(form.get('slug') || '').trim();
  const slug = requestedSlug || slugify(title);
  const price = Number(form.get('price_kes'));
  const quantity = Number(form.get('stock_qty'));

  if (!title || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !ALLOWED_CATEGORIES.has(category) ||
      !Number.isSafeInteger(price) || price < 1 ||
      !Number.isSafeInteger(quantity) || quantity < 0 ||
      !['refurbished', 'brand_new'].includes(condition) ||
      !/^https:\/\//i.test(imageUrl)) {
    return redirectWith(context.request, 'error', 'Check the title, category, price, stock, condition, and HTTPS product photo.');
  }

  const admin = createAdminSupabaseClient(context.locals);
  const { data: existing, error: lookupError } = await admin
    .from('products').select('id').eq('slug', slug).maybeSingle();

  if (lookupError) return redirectWith(context.request, 'error', 'Could not check the existing catalog entry.');
  const now = new Date().toISOString();
  const payload = {
    slug,
    title,
    category,
    categories: [category],
    brand: brand || null,
    price_kes: price,
    in_stock: quantity > 0,
    stock_qty: quantity,
    condition,
    refurb_grade: condition === 'refurbished' ? 'grade_a' : null,
    short_specs: specs || null,
    description: specs ? `<p>${escapeHtml(specs)}</p>` : null,
    images: [imageUrl],
    status: 'active',
    sku: slug,
    seo_title: title,
    meta_description: `${title} available from SES ICT HUB in Nairobi. Price: KES ${price.toLocaleString('en-KE')}.`,
    updated_at: now
  };

  const result = existing
    ? await admin.from('products').update(payload).eq('slug', slug)
    : await admin.from('products').insert(payload);

  if (result.error) {
    console.error('Catalog publish failed:', result.error.message);
    return redirectWith(context.request, 'error', 'The product could not be saved. Check the form values and try again.');
  }

  return redirectWith(context.request, 'message', `${existing ? 'Updated and published' : 'Published'}: ${title}`);
};
