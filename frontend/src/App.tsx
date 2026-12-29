import { useRef, useState, type FormEvent } from 'react';
import { searchHotels, type SearchOutcome, type SupplierMode } from './api';

type PageState =
  | { step: 'idle' }
  | { step: 'loading' }
  | { step: 'cancelled' }
  | { step: 'failed'; message: string }
  | { step: 'done'; outcome: SearchOutcome };

const MODES: { value: SupplierMode; label: string }[] = [
  { value: 'ok', label: 'Works normally' },
  { value: 'delay', label: 'Slow (2 seconds)' },
  { value: 'timeout', label: 'Too slow (over 5 seconds)' },
  { value: 'empty', label: 'No hotels' },
  { value: 'error', label: 'Server error' },
  { value: 'flaky', label: 'Fails twice, then works' },
];

export function App() {
  const [city, setCity] = useState('Pune');
  const [checkIn, setCheckIn] = useState(dateFromToday(1));
  const [checkOut, setCheckOut] = useState(dateFromToday(3));
  const [modeA, setModeA] = useState<SupplierMode>('ok');
  const [modeB, setModeB] = useState<SupplierMode>('ok');
  const [page, setPage] = useState<PageState>({ step: 'idle' });

  const currentRequest = useRef<AbortController | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const request = new AbortController();
    currentRequest.current = request;
    setPage({ step: 'loading' });

    try {
      const search = { city, checkIn, checkOut, simulate: { A: modeA, B: modeB } };
      const outcome = await searchHotels(search, request.signal);
      setPage({ step: 'done', outcome });
    } catch (err) {
      if (request.signal.aborted) {
        setPage({ step: 'cancelled' });
      } else {
        setPage({ step: 'failed', message: err instanceof Error ? err.message : 'Something went wrong.' });
      }
    }
  }

  const loading = page.step === 'loading';

  return (
    <main>
      <h1>Hotel Rate Comparator</h1>
      <p className="intro">We check two suppliers and show you the cheapest hotel.</p>

      <form onSubmit={handleSubmit}>
        <label className="wide">
          City
          <input list="cities" value={city} onChange={(e) => setCity(e.target.value)} required />
          <datalist id="cities">
            <option value="Pune" />
            <option value="Mumbai" />
            <option value="Goa" />
          </datalist>
        </label>
        <label>
          Check-in date
          <input
            type="date"
            value={checkIn}
            min={dateFromToday(0)}
            onChange={(e) => setCheckIn(e.target.value)}
            required
          />
        </label>
        <label>
          Check-out date
          <input type="date" value={checkOut} min={checkIn} onChange={(e) => setCheckOut(e.target.value)} required />
        </label>

        <fieldset className="wide">
          <legend>Test the suppliers</legend>
          <ModeSelect label="Supplier A" value={modeA} onChange={setModeA} />
          <ModeSelect label="Supplier B" value={modeB} onChange={setModeB} />
        </fieldset>

        <div className="buttons wide">
          <button type="submit" disabled={loading}>
            {loading ? 'Searching…' : 'Search hotels'}
          </button>
          {loading && (
            <button type="button" className="secondary" onClick={() => currentRequest.current?.abort()}>
              Cancel
            </button>
          )}
        </div>
      </form>

      <section aria-live="polite">
        <Result page={page} />
      </section>
    </main>
  );
}

function ModeSelect(props: { label: string; value: SupplierMode; onChange: (mode: SupplierMode) => void }) {
  return (
    <label>
      {props.label}
      <select value={props.value} onChange={(e) => props.onChange(e.target.value as SupplierMode)}>
        {MODES.map((mode) => (
          <option key={mode.value} value={mode.value}>
            {mode.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Result({ page }: { page: PageState }) {
  switch (page.step) {
    case 'idle':
      return null;
    case 'loading':
      return (
        <div className="card loading">
          <span className="spinner" aria-hidden="true" />
          Checking both suppliers…
        </div>
      );
    case 'cancelled':
      return <div className="card">Search cancelled.</div>;
    case 'failed':
      return (
        <div className="card error" role="alert">
          {page.message}
        </div>
      );
    case 'done': {
      const { outcome } = page;
      const missing = outcome.unavailableSuppliers;
      return (
        <div className="card">
          {outcome.status === 'found' ? (
            <>
              <h2>{outcome.hotel.name}</h2>
              <p className="price">{formatRupees(outcome.hotel.price)}</p>
              <p>Total for your stay, from Supplier {outcome.hotel.supplier}</p>
            </>
          ) : (
            <h2>{outcome.message}</h2>
          )}
          {missing.length > 0 && (
            <p className="note">Supplier {missing.join(', ')} did not respond, so its rates are not included.</p>
          )}
        </div>
      );
    }
  }
}

function formatRupees(amount: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
}

function dateFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
