import { apiGet } from '../api';

export function adminKey(path: string, token: string): readonly [string, string] {
  return [path, token] as const;
}

export function adminFetcher<T>([path, token]: readonly [string, string]): Promise<T> {
  return apiGet<T>(path, token);
}

export const ORDERS_PATH = '/api/vouchers/admin/orders';
export const PRODUCTS_PATH = '/api/vouchers/admin/products';
export const VOUCHERS_PATH = '/api/vouchers/admin/vouchers';
export const SETTINGS_PATH = '/api/vouchers/admin/settings';
