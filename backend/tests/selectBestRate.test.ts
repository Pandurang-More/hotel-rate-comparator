import { selectBestRate } from '../src/shared/selectBestRate';
import type { SupplierAnswer, SupplierId } from '../src/shared/types';

function answer(supplier: SupplierId, ...prices: number[]): SupplierAnswer {
  const hotels = prices.map((price, i) => ({ hotelId: `${supplier}${i}`, name: `Hotel ${supplier}${i}`, price }));
  return { supplier, ok: true, hotels };
}

describe('selectBestRate', () => {
  test('picks A when A is cheaper', () => {
    expect(selectBestRate([answer('A', 100), answer('B', 200)])).toMatchObject({ supplier: 'A', price: 100 });
  });

  test('picks B when B is cheaper', () => {
    expect(selectBestRate([answer('A', 200), answer('B', 100)])).toMatchObject({ supplier: 'B', price: 100 });
  });

  test('picks A when the prices are the same', () => {
    expect(selectBestRate([answer('A', 100), answer('B', 100)])).toMatchObject({ supplier: 'A', price: 100 });
  });

  test('looks at every hotel, not only the first one', () => {
    expect(selectBestRate([answer('A', 300, 90), answer('B', 100, 95)])).toMatchObject({ hotelId: 'A1', price: 90 });
  });

  test('skips a supplier that failed', () => {
    const failed: SupplierAnswer = { supplier: 'A', ok: false, reason: 'error' };
    expect(selectBestRate([failed, answer('B', 100)])).toMatchObject({ supplier: 'B' });
  });

  test('returns null when there are no hotels', () => {
    expect(selectBestRate([answer('A'), answer('B')])).toBeNull();
  });
});
