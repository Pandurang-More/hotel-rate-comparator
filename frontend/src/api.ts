export type SupplierId = 'A' | 'B';
export type SupplierMode = 'ok' | 'delay' | 'timeout' | 'empty' | 'error' | 'flaky';

export interface HotelSearch {
  city: string;
  checkIn: string;
  checkOut: string;
  simulate: Record<SupplierId, SupplierMode>;
}

export type SearchOutcome =
  | {
      status: 'found';
      hotel: { hotelId: string; name: string; price: number; supplier: SupplierId };
      unavailableSuppliers: SupplierId[];
    }
  | { status: 'not_found'; message: string; unavailableSuppliers: SupplierId[] };

export async function searchHotels(search: HotelSearch, signal: AbortSignal): Promise<SearchOutcome> {
  const response = await fetch('/api/search-hotels', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(search),
    signal,
  });

  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    throw new Error(body?.message ?? 'Could not reach the server. Is the backend running?');
  }
  return body;
}
