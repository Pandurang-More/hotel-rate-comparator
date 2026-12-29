export const TASK_QUEUE = 'hotel-search';

export const TEMPORAL_ADDRESS = process.env.TEMPORAL_ADDRESS ?? '127.0.0.1:7233';
export const API_PORT = Number(process.env.API_PORT ?? 3001);
export const SUPPLIERS_PORT = Number(process.env.SUPPLIERS_PORT ?? 4000);

export function supplierBaseUrl(): string {
  return process.env.SUPPLIER_BASE_URL ?? `http://localhost:${SUPPLIERS_PORT}`;
}
