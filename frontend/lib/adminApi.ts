import type { Product, ProductStats, SiteSettings } from './api';
import { readErrorMessage } from './api';

const apiEnv = process.env.NEXT_PUBLIC_API_URL || '';
const BASE = apiEnv.endsWith('/api') ? apiEnv : (apiEnv ? `${apiEnv}/api` : '/api');

function getToken(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem('admin_token') ?? '';
}

async function adminFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers ?? {}),
    },
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** Lista tuturor produselor */
export function adminGetProducts(): Promise<Product[]> {
  return adminFetch<Product[]>('/products');
}

/** Detalii produs după ID */
export function adminGetProductById(id: string): Promise<Product> {
  return adminFetch<Product>(`/products/id/${id}`);
}

/** Statistici */
export function adminGetStats(): Promise<ProductStats> {
  return adminFetch<ProductStats>('/products/stats');
}

/** Adaugă produs */
export function adminCreateProduct(data: Partial<Product>): Promise<Product> {
  return adminFetch<Product>('/products', { method: 'POST', body: JSON.stringify(data) });
}

/** Editează produs */
export function adminUpdateProduct(id: string, data: Partial<Product>): Promise<Product> {
  return adminFetch<Product>(`/products/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

/** Șterge produs */
export function adminDeleteProduct(id: string): Promise<void> {
  return adminFetch<void>(`/products/${id}`, { method: 'DELETE' });
}

// ─── Gestiune Categorii ────────────────────────────────────────────────────

import type { Category } from './api';

export function adminCreateCategory(data: Partial<Category>): Promise<Category> {
  return adminFetch<Category>('/categories', { method: 'POST', body: JSON.stringify(data) });
}

export function adminUpdateCategory(id: string, data: Partial<Category>): Promise<Category> {
  return adminFetch<Category>(`/categories/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

export function adminDeleteCategory(id: string): Promise<void> {
  return adminFetch<void>(`/categories/${id}`, { method: 'DELETE' });
}

/** Upload imagine */
export async function adminUploadImage(file: File): Promise<{ url: string }> {
  const token = getToken();
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(`${BASE}/uploads/image`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }

  return res.json() as Promise<{ url: string }>;
}

/** Upload video */
export async function adminUploadVideo(file: File): Promise<{ url: string }> {
  const token = getToken();
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(`${BASE}/uploads/video`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }

  return res.json() as Promise<{ url: string }>;
}

/** Verifică autentificare */
export function adminGetMe(): Promise<{ email: string; role: string }> {
  return adminFetch('/admin/auth/me');
}

/** Comenzi Admin */
export function adminGetOrders(): Promise<any[]> {
  return adminFetch('/orders');
}

export function adminUpdateOrderStatus(id: string, status: string): Promise<any> {
  return adminFetch(`/orders/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function adminUpdateSettings(data: Partial<SiteSettings>): Promise<SiteSettings> {
  return adminFetch<SiteSettings>('/settings', {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

/** Import produse din XLSX */
export interface ImportProductsResult {
  importedCount: number;
  dryRun: boolean;
  imagesFound: number;
  imagesSaved: number;
  productsWithImage: number;
  productsWithoutImage: number;
  productsImageKept: number;
}

export async function adminImportProducts(
  file: File,
  opts: { dryRun?: boolean; overwriteImages?: boolean } = {},
): Promise<ImportProductsResult> {
  const token = getToken();
  const formData = new FormData();
  formData.append('file', file);

  const qs = new URLSearchParams();
  if (opts.dryRun) qs.set('dryRun', 'true');
  if (opts.overwriteImages) qs.set('overwriteImages', 'true');
  const res = await fetch(`${BASE}/products/import${qs.size ? `?${qs}` : ''}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }

  return res.json() as Promise<ImportProductsResult>;
}

// ─── Gestiune Utilizatori ────────────────────────────────────────────────────

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: string;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
  orderCount: number;
  phone?: string | null;
  birthDate?: string | null;
  country?: string | null;
}

/** Lista tuturor utilizatorilor cu numărul de comenzi */
export function adminGetUsers(): Promise<AdminUser[]> {
  return adminFetch<AdminUser[]>('/admin/users-api');
}

/** Schimbă parola unui utilizator */
export function adminChangeUserPassword(id: string, newPassword: string): Promise<{ message: string }> {
  return adminFetch<{ message: string }>(`/admin/users-api/${id}/password`, {
    method: 'PATCH',
    body: JSON.stringify({ newPassword }),
  });
}

/** Activează sau dezactivează contul unui utilizator */
export function adminToggleUserActive(id: string): Promise<{ message: string; isVerified: boolean }> {
  return adminFetch<{ message: string; isVerified: boolean }>(`/admin/users-api/${id}/toggle-active`, {
    method: 'PATCH',
  });
}

/** Șterge un cont de utilizator */
export function adminDeleteUser(id: string): Promise<{ message: string }> {
  return adminFetch<{ message: string }>(`/admin/users-api/${id}`, {
    method: 'DELETE',
  });
}
