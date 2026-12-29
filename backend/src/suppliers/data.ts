import type { Hotel, SupplierId } from '../shared/types';

// price is per night here
type NightlyRate = Hotel;

const RATES: Record<SupplierId, Record<string, NightlyRate[]>> = {
  A: {
    pune: [
      { hotelId: 'A-PNQ-1', name: 'Deccan Garden Hotel', price: 3000 },
      { hotelId: 'A-PNQ-2', name: 'Riverside Stay', price: 3600 },
    ],
    mumbai: [
      { hotelId: 'A-BOM-1', name: 'Harbour View Inn', price: 4200 },
      { hotelId: 'A-BOM-2', name: 'Seaface Residency', price: 6100 },
    ],
    goa: [{ hotelId: 'A-GOI-1', name: 'Palm Beach Resort', price: 5000 }],
  },
  B: {
    pune: [
      { hotelId: 'B-PNQ-1', name: 'Deccan Garden Hotel', price: 2800 },
      { hotelId: 'B-PNQ-2', name: 'Hilltop Suites', price: 4100 },
    ],
    mumbai: [{ hotelId: 'B-BOM-1', name: 'Harbour View Inn', price: 4500 }],
    goa: [{ hotelId: 'B-GOI-1', name: 'Palm Beach Resort', price: 5000 }],
  },
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function findHotels(supplier: SupplierId, city: string, checkIn: string, checkOut: string): Hotel[] {
  const nights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / ONE_DAY_MS);
  const rates = RATES[supplier][city.trim().toLowerCase()] ?? [];
  return rates.map((hotel) => ({ ...hotel, price: hotel.price * nights }));
}
