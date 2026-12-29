import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker } from '@temporalio/worker';
import { createApiApp } from '../src/api/app';
import { TASK_QUEUE } from '../src/shared/config';
import type { SupplierId, SupplierMode } from '../src/shared/types';
import { createSuppliersApp } from '../src/suppliers/app';
import * as activities from '../src/temporal/activities';
import { useTypeScriptLoader } from '../src/temporal/webpackConfig';
import { startTemporal, waitUntil } from './helpers';

let temporal: TestWorkflowEnvironment;
let worker: Worker;
let workerRun: Promise<void>;
let suppliers: Server;
let api: Server;
const logs: string[] = [];

beforeAll(async () => {
  for (const level of ['log', 'error'] as const) {
    jest.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      logs.push(String(args[0]));
    });
  }

  suppliers = createSuppliersApp().listen(0);
  process.env.SUPPLIER_BASE_URL = urlOf(suppliers);

  temporal = await startTemporal();
  worker = await Worker.create({
    connection: temporal.nativeConnection,
    taskQueue: TASK_QUEUE,
    workflowsPath: require.resolve('../src/temporal/workflows'),
    bundlerOptions: { webpackConfigHook: useTypeScriptLoader },
    activities,
  });
  workerRun = worker.run();

  api = createApiApp(temporal.client).listen(0);
}, 180_000);

afterAll(async () => {
  worker?.shutdown();
  await workerRun;
  for (const server of [api, suppliers]) {
    server?.close();
    server?.closeAllConnections();
  }
  await temporal?.teardown();
});

function urlOf(server: Server): string {
  return `http://localhost:${(server.address() as AddressInfo).port}`;
}

async function search(city: string, simulate: Partial<Record<SupplierId, SupplierMode>> = {}, signal?: AbortSignal) {
  const response = await fetch(`${urlOf(api)}/api/search-hotels`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ city, checkIn: '2099-01-05', checkOut: '2099-01-07', simulate }),
    signal,
  });
  return { status: response.status, body: (await response.json()) as any };
}

test('returns the cheapest hotel for the whole stay', async () => {
  const { status, body } = await search('Pune');
  expect(status).toBe(200);
  expect(body.hotel).toEqual({ hotelId: 'B-PNQ-1', name: 'Deccan Garden Hotel', price: 5600, supplier: 'B' });
});

test('a slow supplier inside the 5s limit is still used', async () => {
  const { body } = await search('Pune', { B: 'delay' });
  expect(body).toMatchObject({ hotel: { supplier: 'B' }, unavailableSuppliers: [] });
});

test('a supplier over the 5s limit is skipped and its HTTP call is dropped', async () => {
  const { body } = await search('Pune', { B: 'timeout' });
  expect(body).toMatchObject({ hotel: { supplier: 'A' }, unavailableSuppliers: ['B'] });
  await waitUntil(() => logs.some((line) => line.startsWith('[supplier B] caller stopped waiting')));
});

test('a supplier that fails twice is retried until it works', async () => {
  const { body } = await search('Mumbai', { A: 'flaky' });
  expect(body).toMatchObject({ hotel: { supplier: 'A' }, unavailableSuppliers: [] });
});

test('unknown city gives "No hotels found"', async () => {
  const { status, body } = await search('Atlantis');
  expect(status).toBe(200);
  expect(body).toMatchObject({ status: 'not_found', message: 'No hotels found' });
});

test('both suppliers failing gives a 502 with a clear message', async () => {
  const { status, body } = await search('Pune', { A: 'error', B: 'error' });
  expect(status).toBe(502);
  expect(body.message).toMatch(/Both suppliers are unavailable/);
});

test('bad input gives a 400', async () => {
  const { status, body } = await search('');
  expect(status).toBe(400);
  expect(body.message).toBe('Please enter a city.');
});

test('closing the request cancels the workflow', async () => {
  const request = new AbortController();
  const pending = search('Pune', { A: 'timeout', B: 'timeout' }, request.signal);
  setTimeout(() => request.abort(), 1_500);
  await expect(pending).rejects.toThrow();

  await waitUntil(() => logs.some((line) => line.startsWith('[api] user cancelled')));
  const cancelLine = logs.find((line) => line.startsWith('[api] user cancelled'))!;
  const workflowId = cancelLine.split(' ').at(-1)!;

  const handle = temporal.client.workflow.getHandle(workflowId);
  await expect(handle.result()).rejects.toThrow();
  expect((await handle.describe()).status.name).toBe('CANCELLED');
});
