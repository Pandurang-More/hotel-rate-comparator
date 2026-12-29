import { parseSearch } from '../src/api/parseSearch';

const TODAY = '2027-01-01';
const valid = { city: ' Pune ', checkIn: '2027-01-05', checkOut: '2027-01-07' };

describe('parseSearch', () => {
  test('accepts a valid search and trims the city', () => {
    expect(parseSearch(valid, TODAY)).toMatchObject({ ok: true, search: { city: 'Pune' } });
  });

  test('accepts check-in today', () => {
    expect(parseSearch({ ...valid, checkIn: TODAY }, TODAY).ok).toBe(true);
  });

  test.each([
    ['empty city', { ...valid, city: '  ' }, /city/],
    ['missing date', { ...valid, checkIn: undefined }, /check-in/],
    ['date that does not exist', { ...valid, checkOut: '2027-02-30' }, /check-out/],
    ['check-in in the past', { ...valid, checkIn: '2026-12-31' }, /past/],
    ['check-out same as check-in', { ...valid, checkOut: valid.checkIn }, /after/],
    ['unknown test mode', { ...valid, simulate: { A: 'explode' } }, /test mode/],
    ['no body at all', undefined, /city/],
  ])('rejects %s', (_name, body, message) => {
    expect(parseSearch(body, TODAY)).toEqual({ ok: false, message: expect.stringMatching(message) });
  });
});
