/** HTTP statuses that mean "the server is overloaded, try again later". */
export const BUSY_STATUSES = new Set([429, 502, 503, 504]);

/** The server stayed busy (or unreachable) through every attempt. */
export class OverpassBusyError extends Error {
  constructor(message = 'The Overpass server is busy right now.') {
    super(message);
    this.name = 'OverpassBusyError';
  }
}

/** A non-retryable failure: bad query, refused request, timeout, unreadable response. */
export class OverpassRequestError extends Error {
  readonly status: number | null;
  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'OverpassRequestError';
    this.status = status;
  }
}

export interface OverpassFetchOptions {
  url: string;
  /** Aborted when the user presses Cancel. */
  signal: AbortSignal;
  /** Client-side limit per attempt, a little above the query's server timeout. */
  timeoutMs?: number;
  maxAttempts?: number;
  /** First retry waits this long; each later retry doubles it. */
  baseDelayMs?: number;
  /** Called before each attempt so the UI can say "Retrying (2 of 3)". */
  onAttempt?: (attempt: number, maxAttempts: number) => void;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
}

const abortError = () => new DOMException('The request was cancelled.', 'AbortError');

/** Wait, rejecting early with an AbortError if the signal fires. */
export function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(abortError());
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/** The "Error: ..." line from an Overpass HTML error page, or null. */
export function htmlErrorMessage(text: string): string | null {
  const plain = text
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const match = /Error\s*:\s*(.+)$/i.exec(plain);
  return match ? match[1]!.slice(0, 160).trim() : null;
}

/** Seconds from a Retry-After header, capped so a bad header can't stall the app. */
function retryAfterMs(response: Response): number {
  const seconds = Number(response.headers.get('retry-after'));
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 30) * 1000 : 0;
}

/**
 * POST an Overpass QL query and return the parsed JSON.
 *
 * One request at a time per call. Busy responses (429, 502, 503, 504) and network errors
 * (a busy server often drops CORS headers, which the browser reports as a network error)
 * are retried with exponential backoff, up to `maxAttempts` attempts in total, then
 * reported as OverpassBusyError. Cancelling via `signal` rejects with an AbortError.
 */
export async function fetchOverpass(
  query: string,
  options: OverpassFetchOptions,
): Promise<unknown> {
  const {
    url,
    signal,
    timeoutMs = 100_000,
    maxAttempts = 3,
    baseDelayMs = 2000,
    onAttempt,
    fetchImpl = fetch,
    sleep: wait = sleep,
  } = options;

  let lastBusy: OverpassBusyError | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal.aborted) throw abortError();
    onAttempt?.(attempt, maxAttempts);

    const timeout = AbortSignal.timeout(timeoutMs);
    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: 'POST',
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.any([signal, timeout]),
      });
    } catch {
      if (signal.aborted) throw abortError();
      if (timeout.aborted) {
        throw new OverpassRequestError(
          `No answer from the Overpass server after ${Math.round(timeoutMs / 1000)} seconds. ` +
            'Try a smaller area or try again later.',
        );
      }
      lastBusy = new OverpassBusyError('Could not reach the Overpass server.');
      if (attempt < maxAttempts) await wait(baseDelayMs * 2 ** (attempt - 1), signal);
      continue;
    }

    if (BUSY_STATUSES.has(response.status)) {
      lastBusy = new OverpassBusyError();
      if (attempt < maxAttempts) {
        const delay = Math.max(baseDelayMs * 2 ** (attempt - 1), retryAfterMs(response));
        await wait(delay, signal);
      }
      continue;
    }
    if (!response.ok) {
      throw new OverpassRequestError(
        response.status === 406 || response.status === 403
          ? 'The Overpass server refused the request. Try another server in Settings.'
          : `The Overpass server returned an error (HTTP ${response.status}).`,
        response.status,
      );
    }
    let text: string;
    try {
      text = await response.text();
    } catch {
      if (signal.aborted) throw abortError();
      throw new OverpassRequestError('The connection to the Overpass server dropped. Try again.');
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      // Overpass reports some failures as an HTML page with HTTP 200.
      const message = htmlErrorMessage(text);
      if (message && /dispatcher|rate_limited|timeout/i.test(message)) {
        lastBusy = new OverpassBusyError();
        if (attempt < maxAttempts) await wait(baseDelayMs * 2 ** (attempt - 1), signal);
        continue;
      }
      throw new OverpassRequestError(
        message
          ? `This Overpass server is not working right now (${message}). Try another server in Settings.`
          : 'The Overpass server sent a response that is not JSON.',
      );
    }
  }
  throw lastBusy ?? new OverpassBusyError();
}
