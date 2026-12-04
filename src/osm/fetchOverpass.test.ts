import { describe, expect, it, vi } from 'vitest';
import { fetchOverpass, OverpassBusyError, OverpassRequestError } from './fetchOverpass';

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

const noSleep = vi.fn(() => Promise.resolve());

function setup(responses: (Response | Error)[]) {
  const fetchImpl = vi.fn<typeof fetch>(() => {
    const next = responses.shift();
    if (!next) throw new Error('unexpected extra request');
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  });
  const sleep = vi.fn((_ms: number, _signal: AbortSignal) => Promise.resolve());
  return { fetchImpl, sleep };
}

const base = { url: 'https://overpass.test/api/interpreter' };

describe('fetchOverpass', () => {
  it('POSTs the query as form data and returns parsed JSON', async () => {
    const { fetchImpl, sleep } = setup([json({ elements: [] })]);
    const result = await fetchOverpass('[out:json];', {
      ...base,
      signal: new AbortController().signal,
      fetchImpl,
      sleep,
    });
    expect(result).toEqual({ elements: [] });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(base.url);
    expect(init?.method).toBe('POST');
    expect(init?.body).toBeInstanceOf(URLSearchParams);
    expect((init?.body as URLSearchParams).toString()).toBe('data=%5Bout%3Ajson%5D%3B');
  });

  it('retries busy responses with exponential backoff, then succeeds', async () => {
    const { fetchImpl, sleep } = setup([json({}, 429), json({}, 504), json({ elements: [] })]);
    const attempts: number[] = [];
    await fetchOverpass('q', {
      ...base,
      signal: new AbortController().signal,
      fetchImpl,
      sleep,
      onAttempt: (n) => attempts.push(n),
    });
    expect(attempts).toEqual([1, 2, 3]);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([2000, 4000]);
  });

  it('honors Retry-After when it is longer than the backoff', async () => {
    const { fetchImpl, sleep } = setup([
      json({}, 429, { 'Retry-After': '9' }),
      json({ elements: [] }),
    ]);
    await fetchOverpass('q', { ...base, signal: new AbortController().signal, fetchImpl, sleep });
    expect(sleep.mock.calls[0]![0]).toBe(9000);
  });

  it('gives up after three busy attempts with OverpassBusyError', async () => {
    const { fetchImpl, sleep } = setup([
      json({}, 502),
      new TypeError('Failed to fetch'),
      json({}, 504),
    ]);
    await expect(
      fetchOverpass('q', { ...base, signal: new AbortController().signal, fetchImpl, sleep }),
    ).rejects.toBeInstanceOf(OverpassBusyError);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('does not retry other HTTP errors', async () => {
    const { fetchImpl, sleep } = setup([json({}, 400)]);
    const error = await fetchOverpass('q', {
      ...base,
      signal: new AbortController().signal,
      fetchImpl,
      sleep,
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(OverpassRequestError);
    expect((error as OverpassRequestError).status).toBe(400);
  });

  it('turns an HTML error page sent with HTTP 200 into a readable request error', async () => {
    const page =
      '<?xml version="1.0"?><html><body><p>The data included in this document is from www.openstreetmap.org.</p>' +
      '<p><strong style="color:#FF0000">Error</strong>: runtime error: open64: 2 No such file or directory /opt/osm/db//osm3s_osm_base </p></body></html>';
    const { fetchImpl, sleep } = setup([new Response(page, { status: 200 })]);
    const error = await fetchOverpass('q', {
      ...base,
      signal: new AbortController().signal,
      fetchImpl,
      sleep,
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(OverpassRequestError);
    expect((error as Error).message).toContain('runtime error: open64');
  });

  it('retries HTML dispatcher timeouts as busy', async () => {
    const page =
      '<html><body><p><strong>Error</strong>: runtime error: Dispatcher_Client::request_read_and_idx::timeout. The server is probably too busy.</p></body></html>';
    const { fetchImpl, sleep } = setup([new Response(page), json({ elements: [] })]);
    await expect(
      fetchOverpass('q', { ...base, signal: new AbortController().signal, fetchImpl, sleep }),
    ).resolves.toEqual({ elements: [] });
  });

  it('rejects with AbortError when cancelled', async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn<typeof fetch>((_url, init) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('x', 'AbortError')));
      });
    });
    const pending = fetchOverpass('q', {
      ...base,
      signal: controller.signal,
      fetchImpl,
      sleep: noSleep,
    });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('reports a client-side timeout as a request error, not busy', async () => {
    const fetchImpl = vi.fn<typeof fetch>((_url, init) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('x', 'TimeoutError')),
        );
      });
    });
    await expect(
      fetchOverpass('q', {
        ...base,
        signal: new AbortController().signal,
        fetchImpl,
        sleep: noSleep,
        timeoutMs: 20,
      }),
    ).rejects.toBeInstanceOf(OverpassRequestError);
  });
});
