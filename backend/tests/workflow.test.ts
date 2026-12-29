import { Context } from '@temporalio/activity';
import { type WorkflowHandle, WorkflowFailedError } from '@temporalio/client';
import { ApplicationFailure, CancelledFailure } from '@temporalio/common';
import type { TestWorkflowEnvironment } from '@temporalio/testing';
import { bundleWorkflowCode, Worker, type WorkflowBundleWithSourceMap } from '@temporalio/worker';
import type { Hotel, HotelSearch, SupplierId } from '../src/shared/types';
import { useTypeScriptLoader } from '../src/temporal/webpackConfig';
import { searchHotelsWorkflow } from '../src/temporal/workflows';
import { quietLogger, startTemporal, waitUntil } from './helpers';

type FakeSupplier = () => Promise<Hotel[]>;
type Fakes = Record<SupplierId, FakeSupplier>;

const SEARCH: HotelSearch = { city: 'Pune', checkIn: '2027-01-05', checkOut: '2027-01-07' };

let temporal: TestWorkflowEnvironment;
let workflowBundle: WorkflowBundleWithSourceMap;
let testNumber = 0;

beforeAll(async () => {
  temporal = await startTemporal();
  workflowBundle = await bundleWorkflowCode({
    workflowsPath: require.resolve('../src/temporal/workflows'),
    webpackConfigHook: useTypeScriptLoader,
    logger: quietLogger,
  });
}, 180_000);

afterAll(async () => {
  await temporal?.teardown();
});

const returns =
  (price: number): FakeSupplier =>
  async () => [{ hotelId: 'H1', name: 'Test Hotel', price }];

const returnsNothing: FakeSupplier = async () => [];

const alwaysFails: FakeSupplier = async () => {
  throw new Error('Supplier is down');
};

const hangs =
  (onCancelled: () => void = () => {}): FakeSupplier =>
  async () => {
    const context = Context.current();
    const heartbeat = setInterval(() => context.heartbeat(), 200);
    try {
      await context.sleep(20_000);
      return [];
    } catch (err) {
      if (err instanceof CancelledFailure) onCancelled();
      throw err;
    } finally {
      clearInterval(heartbeat);
    }
  };

async function withWorkflow<T>(
  fakes: Fakes,
  check: (handle: WorkflowHandle<typeof searchHotelsWorkflow>) => Promise<T>,
): Promise<T> {
  const id = `workflow-test-${process.pid}-${++testNumber}`;
  const worker = await Worker.create({
    connection: temporal.nativeConnection,
    taskQueue: id,
    workflowBundle,
    activities: { fetchSupplierHotels: (supplier: SupplierId) => fakes[supplier]() },
  });
  return worker.runUntil(async () => {
    const handle = await temporal.client.workflow.start(searchHotelsWorkflow, {
      workflowId: id,
      taskQueue: id,
      args: [SEARCH],
    });
    return check(handle);
  });
}

const search = (fakes: Fakes) => withWorkflow(fakes, (handle) => handle.result());

describe('basic scenarios', () => {
  test('1. Supplier A cheaper -> returns A', async () => {
    const outcome = await search({ A: returns(100), B: returns(200) });
    expect(outcome).toMatchObject({ status: 'found', hotel: { supplier: 'A', price: 100 } });
  });

  test('2. Supplier B cheaper -> returns B', async () => {
    const outcome = await search({ A: returns(200), B: returns(100) });
    expect(outcome).toMatchObject({ status: 'found', hotel: { supplier: 'B', price: 100 } });
  });

  test('3. Same rate -> always picks A', async () => {
    const outcome = await search({ A: returns(100), B: returns(100) });
    expect(outcome).toMatchObject({ status: 'found', hotel: { supplier: 'A', price: 100 } });
  });

  test('4. A fails, B succeeds -> returns B', async () => {
    const outcome = await search({ A: alwaysFails, B: returns(100) });
    expect(outcome).toMatchObject({ status: 'found', hotel: { supplier: 'B' }, unavailableSuppliers: ['A'] });
  });

  test('5. Both fail -> error', async () => {
    const error = await search({ A: alwaysFails, B: alwaysFails }).catch((err) => err);
    expect(error).toBeInstanceOf(WorkflowFailedError);
    expect(error.cause).toBeInstanceOf(ApplicationFailure);
    expect(error.cause.type).toBe('AllSuppliersFailed');
  });

  test('6. One empty -> uses the other result', async () => {
    const outcome = await search({ A: returnsNothing, B: returns(100) });
    expect(outcome).toMatchObject({ status: 'found', hotel: { supplier: 'B' }, unavailableSuppliers: [] });
  });

  test('7. Both empty -> "No hotels found"', async () => {
    const outcome = await search({ A: returnsNothing, B: returnsNothing });
    expect(outcome).toEqual({ status: 'not_found', message: 'No hotels found', unavailableSuppliers: [] });
  });
});

describe('advanced scenarios', () => {
  test('8. A takes more than 5s -> A is cancelled and B is used', async () => {
    let cancelledA = false;
    const startedAt = Date.now();

    await withWorkflow({ A: hangs(() => (cancelledA = true)), B: returns(100) }, async (handle) => {
      const outcome = await handle.result();
      const seconds = (Date.now() - startedAt) / 1000;

      expect(outcome).toMatchObject({ status: 'found', hotel: { supplier: 'B' }, unavailableSuppliers: ['A'] });
      expect(seconds).toBeGreaterThanOrEqual(4.9);
      expect(seconds).toBeLessThan(8);
      await waitUntil(() => cancelledA);
    });
  });

  test('9. A fails twice, then works -> A is still used', async () => {
    let calls = 0;
    const failsTwice: FakeSupplier = async () => {
      calls += 1;
      if (calls <= 2) throw new Error(`Temporary failure ${calls}`);
      return returns(100)();
    };

    const outcome = await search({ A: failsTwice, B: returns(200) });

    expect(outcome).toMatchObject({ status: 'found', hotel: { supplier: 'A' }, unavailableSuppliers: [] });
    expect(calls).toBe(3);
  });

  test('10. User cancels -> workflow and both activities stop', async () => {
    let started = 0;
    let cancelled = 0;
    const slow: FakeSupplier = () => {
      started += 1;
      return hangs(() => (cancelled += 1))();
    };

    await withWorkflow({ A: slow, B: slow }, async (handle) => {
      await waitUntil(() => started === 2);
      await handle.cancel();

      const error = await handle.result().catch((err) => err);
      expect(error).toBeInstanceOf(WorkflowFailedError);
      expect(error.cause).toBeInstanceOf(CancelledFailure);
      expect((await handle.describe()).status.name).toBe('CANCELLED');
      await waitUntil(() => cancelled === 2);
    });
  });
});
