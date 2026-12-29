export type SupplierId = 'A' | 'B';

export const SUPPLIER_MODES = ['ok', 'delay', 'timeout', 'empty', 'error', 'flaky'] as const;
export type SupplierMode = (typeof SUPPLIER_MODES)[number];

export interface Hotel {
  hotelId: string;
  name: string;
  price: number;
}

export interface HotelSearch {
  city: string;
  checkIn: string;
  checkOut: string;
  simulate?: Partial<Record<SupplierId, SupplierMode>>;
}

export type SupplierAnswer =
  | { supplier: SupplierId; ok: true; hotels: Hotel[] }
  | { supplier: SupplierId; ok: false; reason: 'timeout' | 'error' };

export interface BestRate extends Hotel {
  supplier: SupplierId;
}

export type SearchOutcome =
  | { status: 'found'; hotel: BestRate; unavailableSuppliers: SupplierId[] }
  | { status: 'not_found'; message: string; unavailableSuppliers: SupplierId[] };
