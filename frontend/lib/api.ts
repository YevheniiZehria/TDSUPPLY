const apiEnv = process.env.NEXT_PUBLIC_API_URL || '';
const CLIENT_BASE = apiEnv.endsWith('/api') ? apiEnv : (apiEnv ? `${apiEnv}/api` : '/api');
// Pe server (SSR, generateMetadata, sitemap) un URL relativ nu funcționează în Node —
// apelăm direct backend-ul intern (fără prefixul /api, pe care îl elimină doar rewrite-ul Next).
const SERVER_BASE = (process.env.BACKEND_INTERNAL_URL || 'http://localhost:3001').replace(/\/$/, '');
const BASE = typeof window === 'undefined' ? SERVER_BASE : CLIENT_BASE;

/** Extrage un mesaj lizibil dintr-un răspuns de eroare (JSON Nest sau text). */
export async function readErrorMessage(res: Response, fallback?: string): Promise<string> {
  const text = await res.text().catch(() => '');
  try {
    const data = JSON.parse(text) as { message?: string | string[] };
    if (Array.isArray(data.message)) return data.message.join(' ');
    if (data.message) return data.message;
  } catch {
    /* nu e JSON */
  }
  if (res.status >= 500) return 'Serverul nu răspunde momentan. Vă rugăm reîncercați în câteva momente.';
  return text || fallback || `Eroare HTTP ${res.status}`;
}

export interface CategoryName { ro: string; en: string; }
export interface Category {
  id: string;
  name: CategoryName;
  slug: string;
}

export interface ProductVariant { label: string; price: number; inStock?: boolean; isPreorder?: boolean; }
export interface ProductName { ro: string; en: string; }
export interface Product {
  id: string; slug: string; code: string;
  name: ProductName; category: string;
  description: ProductName;
  price: number; currency: string; unit: string;
  image: string; video?: string; inStock: boolean; isPreorder: boolean; featured: boolean;
  tags: string[]; createdAt: string; updatedAt: string;
  variants?: ProductVariant[] | null;
  colors?: string[];
  images?: string[];
}

export interface ProductStats {
  total: number; inStock: number; outOfStock: number;
  featured: number; byCategory: Record<string, number>;
}

export function formatCurrency(
  amount: number,
  currency: string,
  locale: string = 'ro-RO',
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function getProductImageUrl(imagePath?: string | null): string {
  if (!imagePath) return '';
  // URL-uri externe absolute (http/https) — returnăm neatinse
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) return imagePath;
  // Cale relativă (ex: /public/products/img.jpg) — returnăm relativ, Next.js rewrite
  // /public/:path* → http://localhost:3001/public/:path* se va ocupa de redirecționare.
  // Evităm Next.js <Image> optimization care dă 400 din cauza remotePatterns.
  return imagePath;
}

// Video-urile au nevoie de HTTP Range Requests pentru streaming/seeking.
// Proxy-ul Next.js (rewrites) nu le suportă corect, deci folosim URL-ul direct al backend-ului.
// Fără NEXT_PUBLIC_API_URL (deploy public / container unic) folosim calea relativă prin proxy,
// altfel vizitatorii ar primi http://localhost:3001 (propriul lor calculator).
const BACKEND_DIRECT = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/?$/, '');

export function getProductVideoUrl(videoPath?: string | null): string {
  if (!videoPath) return '';
  // URL-uri externe (YouTube, https) — le returnăm neatinse
  if (videoPath.startsWith('http://') || videoPath.startsWith('https://')) return videoPath;
  // Cale relativă (ex: /public/products/file.mp4) — construim URL direct la backend
  return `${BACKEND_DIRECT}${videoPath}`;
}

export async function fetchCategories(): Promise<Category[]> {
  const res = await fetch(`${BASE}/categories`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch categories');
  return res.json() as Promise<Category[]>;
}

export async function fetchProducts(params?: { category?: string; featured?: boolean; q?: string }): Promise<Product[]> {
  const qs = new URLSearchParams();
  if (params?.category) qs.set('category', params.category);
  if (params?.featured !== undefined) qs.set('featured', String(params.featured));
  if (params?.q) qs.set('q', params.q);
  const res = await fetch(`${BASE}/products?${qs}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch products');
  return res.json() as Promise<Product[]>;
}

export async function fetchProductBySlug(slug: string): Promise<Product> {
  const res = await fetch(`${BASE}/products/${slug}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Product not found');
  return res.json() as Promise<Product>;
}

export async function fetchProductById(id: string): Promise<Product> {
  const res = await fetch(`${BASE}/products/id/${id}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Product not found');
  return res.json() as Promise<Product>;
}

/** Comenzi */
export async function createOrder(data: {
  items: { id: string; quantity: number; color?: string }[];
  deliveryAddress: {
    strada: string;
    bloc?: string;
    oras: string;
    judet: string;
    codPostal: string;
    observatii?: string;
    telefon: string;
  };
}): Promise<any> {
  const token = localStorage.getItem('user_token');
  const payload = {
    items: data.items.map(item => ({
      id: item.id,
      quantity: item.quantity,
      color: item.color,
    })),
    deliveryAddress: data.deliveryAddress,
  };

  const res = await fetch(`${BASE}/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    if (res.status === 401) {
      localStorage.removeItem('user_token');
      window.location.href = '/autentificare?redirect=/cos';
      throw new Error('Sesiunea a expirat. Vă rugăm să vă autentificați din nou.');
    }
    const body = await res.json().catch(() => ({}));
    const errMsg = Array.isArray(body.message) ? body.message.join(', ') : body.message;
    throw new Error(errMsg || 'A apărut o eroare la procesarea comenzii.');
  }
  return res.json();
}

export async function fetchMyOrders(): Promise<any[]> {
  const token = localStorage.getItem('user_token');
  const res = await fetch(`${BASE}/orders/my`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    if (res.status === 401) {
      localStorage.removeItem('user_token');
      window.location.href = '/autentificare';
      throw new Error('Sesiunea a expirat.');
    }
    throw new Error('Failed to fetch orders');
  }
  return res.json();
}

export interface SiteSettings {
  phone: string;
  email: string;
  address: string;
  workingHours: string;
  facebookUrl: string;
  instagramUrl: string;
}

export async function fetchSiteSettings(): Promise<SiteSettings> {
  const res = await fetch(`${BASE}/settings`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch settings');
  return res.json() as Promise<SiteSettings>;
}

export interface SiteStats {
  totalProducts: number;
  inStock: number;
  totalUsers: number;
}

export async function fetchSiteStats(): Promise<SiteStats> {
  try {
    const [statsRes, usersRes] = await Promise.all([
      fetch(`${BASE}/products/stats`, { cache: 'no-store' }),
      fetch(`${BASE}/auth/stats`, { cache: 'no-store' }),
    ]);
    const productStats = statsRes.ok ? (await statsRes.json() as ProductStats) : null;
    const userStats = usersRes.ok ? (await usersRes.json() as { totalUsers: number }) : null;
    return {
      totalProducts: productStats?.total ?? 0,
      inStock: productStats?.inStock ?? 0,
      totalUsers: userStats?.totalUsers ?? 0,
    };
  } catch {
    return { totalProducts: 0, inStock: 0, totalUsers: 0 };
  }
}

