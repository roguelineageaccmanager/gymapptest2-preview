import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('window', {});
});
import { boundedFetch } from '../../js/cloud/client.js';

let transport;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('navigator', { onLine: true });
  transport = vi.fn();
  vi.stubGlobal('fetch', transport);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const requestSignal = () => transport.mock.calls[0][1].signal;
const stalled = cancel => new Response(new ReadableStream({ cancel }));

it('keeps one deadline through delayed headers and a stalled JSON body, then permits a fresh request', async () => {
  const cancel = vi.fn();
  transport.mockImplementationOnce(() => new Promise(resolve => {
    setTimeout(() => resolve(stalled(cancel)), 12000);
  })).mockResolvedValueOnce(Response.json({ saved: true }));

  const initial = boundedFetch('/diary');
  await vi.advanceTimersByTimeAsync(12000);
  const response = await initial;
  const expired = expect(response.json()).rejects.toMatchObject({ name: 'TimeoutError' });
  await vi.advanceTimersByTimeAsync(2999);
  expect(requestSignal().aborted).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  await expired;
  expect(requestSignal().aborted).toBe(true);
  expect(cancel).toHaveBeenCalledOnce();
  expect(await (await boundedFetch('/diary')).json()).toEqual({ saved: true });
  expect(vi.getTimerCount()).toBe(0);
});

it('aborts before headers and preserves the timeout reason even if fetch reports AbortError', async () => {
  transport.mockImplementation((_, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
  }));
  const expired = expect(boundedFetch('/settings')).rejects.toMatchObject({ name: 'TimeoutError' });
  await vi.advanceTimersByTimeAsync(15000);
  await expired;
  expect(vi.getTimerCount()).toBe(0);
});

it('retains the response metadata, bytes and single-use semantics and detaches the caller on completion', async () => {
  const caller = new AbortController();
  const remove = vi.spyOn(caller.signal, 'removeEventListener');
  const response = new Response('{"reason":"conflict"}', {
    status: 409, statusText: 'Conflict', headers: { 'content-type': 'application/json' },
  });
  Object.defineProperties(response, {
    url: { value: 'https://example.invalid/diary' }, type: { value: 'cors' }, redirected: { value: true },
  });
  transport.mockResolvedValue(response);
  const result = await boundedFetch('/diary', { signal: caller.signal });
  expect(result).toBeInstanceOf(Response);
  expect(result).toMatchObject({
    ok: false, status: 409, statusText: 'Conflict', url: response.url, type: 'cors', redirected: true,
  });
  expect(result.headers.get('content-type')).toBe('application/json');
  expect(result.bodyUsed).toBe(false);
  expect(await result.text()).toBe('{"reason":"conflict"}');
  expect(result.bodyUsed).toBe(true);
  await expect(result.text()).rejects.toBeInstanceOf(TypeError);
  expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
  caller.abort();
  expect(requestSignal().aborted).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});

it('forwards a Request signal while reading and does not replace the caller reason', async () => {
  const caller = new AbortController();
  const request = new Request('https://example.invalid/plan', { signal: caller.signal });
  transport.mockResolvedValue(stalled());
  const result = await boundedFetch(request);
  const reason = new Error('View closed');
  const read = expect(result.text()).rejects.toBe(reason);
  caller.abort(reason);
  await read;
  expect(requestSignal().reason).toBe(reason);
  expect(vi.getTimerCount()).toBe(0);
});

it('skips the network when offline or already cancelled', async () => {
  const caller = new AbortController();
  caller.abort();
  await expect(boundedFetch('/plan', { signal: caller.signal })).rejects.toBe(caller.signal.reason);
  navigator.onLine = false;
  await expect(boundedFetch('/plan')).rejects.toThrow('offline');
  expect(transport).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});

it('leaves a bodyless response unchanged and cleans up after an initial network error', async () => {
  const empty = new Response(null, { status: 204 });
  transport.mockResolvedValueOnce(empty).mockRejectedValueOnce(new TypeError('Failed to fetch'));
  expect(await boundedFetch('/delete')).toBe(empty);
  expect(vi.getTimerCount()).toBe(0);
  await expect(boundedFetch('/plan')).rejects.toThrow('Failed to fetch');
  expect(vi.getTimerCount()).toBe(0);
});

it.each([[204, 'POST'], [205, 'PUT'], [304, 'GET'], [200, 'HEAD']])(
  'returns a %i %s response with a browser-provided empty stream unchanged', async (status, method) => {
    const empty = new Response(null, { status });
    Object.defineProperty(empty, 'body', { value: new ReadableStream({ start(c) { c.close(); } }) });
    transport.mockResolvedValue(empty);
    expect(await boundedFetch('/settings', { method })).toBe(empty);
    expect(vi.getTimerCount()).toBe(0);
  },
);

it('applies backpressure to a large download and propagates consumer cancellation', async () => {
  const pull = vi.fn(output => output.enqueue(new Uint8Array([42])));
  const cancel = vi.fn();
  transport.mockResolvedValue(new Response(new ReadableStream({ pull, cancel })));
  const response = await boundedFetch('/photos');
  const reader = response.body.getReader();
  expect((await reader.read()).value).toEqual(new Uint8Array([42]));
  await vi.advanceTimersByTimeAsync(100);
  expect(pull.mock.calls.length).toBeLessThanOrEqual(3);
  await reader.cancel('No longer needed');
  expect(cancel).toHaveBeenCalledWith('No longer needed');
  expect(vi.getTimerCount()).toBe(0);
});

it('propagates a network failure during a read and clears the deadline', async () => {
  let source;
  transport.mockResolvedValue(new Response(new ReadableStream({ start(output) { source = output; } })));
  const response = await boundedFetch('/plan');
  const read = expect(response.text()).rejects.toThrow('Disconnected');
  source.error(new Error('Disconnected'));
  await read;
  expect(vi.getTimerCount()).toBe(0);
});
