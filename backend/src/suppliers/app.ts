import express, { type Request, type Response } from 'express';
import type { SupplierId } from '../shared/types';
import { findHotels } from './data';

const DELAY_MS = 2_000;
const TIMEOUT_MS = 15_000;
const FLAKY_FAILURES = 2;

export function createSuppliersApp() {
  const app = express();

  const flakyCalls = new Map<string, number>();

  function handle(supplier: SupplierId) {
    return (req: Request, res: Response) => {
      const { city, checkIn, checkOut, mode } = req.query;
      if (typeof city !== 'string' || typeof checkIn !== 'string' || typeof checkOut !== 'string') {
        res.status(400).json({ message: 'city, checkIn and checkOut are required' });
        return;
      }

      const sendHotels = () => res.json(findHotels(supplier, city, checkIn, checkOut));

      const sendHotelsAfter = (ms: number) => {
        const timer = setTimeout(sendHotels, ms);
        res.on('close', () => {
          if (res.writableFinished) return;
          clearTimeout(timer);
          console.log(`[supplier ${supplier}] caller stopped waiting, request dropped`);
        });
      };

      switch (mode) {
        case 'delay':
          return sendHotelsAfter(DELAY_MS);
        case 'timeout':
          return sendHotelsAfter(TIMEOUT_MS);
        case 'empty':
          return res.json([]);
        case 'error':
          return res.status(500).json({ message: 'Supplier is broken' });
        case 'flaky': {
          const key = `${supplier}:${req.header('x-search-id') ?? ''}`;
          const calls = (flakyCalls.get(key) ?? 0) + 1;
          if (calls <= FLAKY_FAILURES) {
            flakyCalls.set(key, calls);
            return res.status(503).json({ message: `Temporary failure ${calls}` });
          }
          flakyCalls.delete(key);
          return sendHotels();
        }
        default:
          return sendHotels();
      }
    };
  }

  app.get('/supplierA/hotels', handle('A'));
  app.get('/supplierB/hotels', handle('B'));

  return app;
}
