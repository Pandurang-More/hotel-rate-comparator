import type { BestRate, SupplierAnswer } from './types';

export function selectBestRate(answers: SupplierAnswer[]): BestRate | null {
  let best: BestRate | null = null;

  for (const answer of answers) {
    if (!answer.ok) continue;
    for (const hotel of answer.hotels) {
      // strict < so supplier A wins a tie
      if (best === null || hotel.price < best.price) {
        best = { ...hotel, supplier: answer.supplier };
      }
    }
  }

  return best;
}
