import { SUPPLIER_MODES, type HotelSearch, type SupplierId, type SupplierMode } from '../shared/types';

export type ParsedSearch = { ok: true; search: HotelSearch } | { ok: false; message: string };

export function parseSearch(body: unknown, today: string = localDate(new Date())): ParsedSearch {
  const { city, checkIn, checkOut, simulate } = (body ?? {}) as Record<string, unknown>;

  if (typeof city !== 'string' || city.trim() === '') return invalid('Please enter a city.');
  if (!isRealDate(checkIn)) return invalid('Please enter a valid check-in date.');
  if (!isRealDate(checkOut)) return invalid('Please enter a valid check-out date.');
  if (checkIn < today) return invalid('Check-in date cannot be in the past.');
  if (checkOut <= checkIn) return invalid('Check-out date must be after the check-in date.');

  const modes: HotelSearch['simulate'] = {};
  for (const supplier of ['A', 'B'] as SupplierId[]) {
    const mode = (simulate as Record<string, unknown> | undefined)?.[supplier];
    if (mode === undefined) continue;
    if (!SUPPLIER_MODES.includes(mode as SupplierMode)) return invalid(`Unknown test mode for Supplier ${supplier}.`);
    modes[supplier] = mode as SupplierMode;
  }

  return { ok: true, search: { city: city.trim(), checkIn, checkOut, simulate: modes } };
}

function invalid(message: string): ParsedSearch {
  return { ok: false, message };
}

function isRealDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function localDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
