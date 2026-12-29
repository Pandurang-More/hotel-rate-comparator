import { Context } from '@temporalio/activity';
import { ApplicationFailure } from '@temporalio/common';
import { supplierBaseUrl } from '../shared/config';
import type { Hotel, HotelSearch, SupplierId } from '../shared/types';

const HEARTBEAT_EVERY_MS = 500;

export async function fetchSupplierHotels(supplier: SupplierId, search: HotelSearch): Promise<Hotel[]> {
  const context = Context.current();

  // without heartbeats a running activity never hears about a cancel
  const heartbeat = setInterval(() => context.heartbeat(), HEARTBEAT_EVERY_MS);

  try {
    const response = await fetch(buildUrl(supplier, search), {
      headers: { 'x-search-id': context.info.workflowExecution?.workflowId ?? '' },
      signal: context.cancellationSignal,
    });

    if (response.status >= 400 && response.status < 500) {
      throw ApplicationFailure.nonRetryable(`Supplier ${supplier} rejected the request (${response.status})`);
    }
    if (!response.ok) {
      throw new Error(`Supplier ${supplier} returned ${response.status}`);
    }

    const body: unknown = await response.json();
    if (!isHotelList(body)) {
      throw ApplicationFailure.nonRetryable(`Supplier ${supplier} sent data we do not understand`);
    }
    return body;
  } finally {
    clearInterval(heartbeat);
  }
}

function buildUrl(supplier: SupplierId, search: HotelSearch): URL {
  const url = new URL(`/supplier${supplier}/hotels`, supplierBaseUrl());
  url.searchParams.set('city', search.city);
  url.searchParams.set('checkIn', search.checkIn);
  url.searchParams.set('checkOut', search.checkOut);
  url.searchParams.set('mode', search.simulate?.[supplier] ?? 'ok');
  return url;
}

function isHotelList(body: unknown): body is Hotel[] {
  return (
    Array.isArray(body) &&
    body.every(
      (hotel) =>
        typeof hotel?.hotelId === 'string' &&
        typeof hotel?.name === 'string' &&
        typeof hotel?.price === 'number' &&
        hotel.price > 0,
    )
  );
}
