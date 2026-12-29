import {
  ApplicationFailure,
  CancellationScope,
  isCancellation,
  log,
  proxyActivities,
} from '@temporalio/workflow';
import { selectBestRate } from '../shared/selectBestRate';
import type { HotelSearch, SearchOutcome, SupplierAnswer, SupplierId } from '../shared/types';
import type * as activities from './activities';

// per supplier, retries included
const SUPPLIER_TIME_LIMIT = '5s';

const { fetchSupplierHotels } = proxyActivities<typeof activities>({
  startToCloseTimeout: '6s',
  heartbeatTimeout: '2s',
  retry: {
    initialInterval: '200ms',
    backoffCoefficient: 2,
    maximumAttempts: 3,
  },
});

export async function searchHotelsWorkflow(search: HotelSearch): Promise<SearchOutcome> {
  const answers = await Promise.all([askSupplier('A', search), askSupplier('B', search)]);

  const unavailableSuppliers = answers.filter((answer) => !answer.ok).map((answer) => answer.supplier);

  if (unavailableSuppliers.length === answers.length) {
    throw ApplicationFailure.nonRetryable('Both suppliers failed', 'AllSuppliersFailed');
  }

  const hotel = selectBestRate(answers);
  return hotel
    ? { status: 'found', hotel, unavailableSuppliers }
    : { status: 'not_found', message: 'No hotels found', unavailableSuppliers };
}

async function askSupplier(supplier: SupplierId, search: HotelSearch): Promise<SupplierAnswer> {
  try {
    const hotels = await CancellationScope.withTimeout(SUPPLIER_TIME_LIMIT, () =>
      fetchSupplierHotels(supplier, search),
    );
    return { supplier, ok: true, hotels };
  } catch (err) {
    // user cancelled the search, not our 5s limit
    if (CancellationScope.current().consideredCancelled) throw err;

    const reason = isCancellation(err) ? 'timeout' : 'error';
    log.warn('Supplier did not give a result', { supplier, reason });
    return { supplier, ok: false, reason };
  }
}
