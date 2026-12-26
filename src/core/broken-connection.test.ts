import { sarvam } from './sarvam';

const reply = () => new Response(JSON.stringify({ choices: [{ message: { content: 'Here.' } }] }));

test('a connection that broke is tried once more, and only once', async () => {
  const get = jest.fn().mockRejectedValueOnce(new Error('connection reset')).mockImplementation(async () => reply());
  expect((await sarvam({ key: 'k', fetch: get }).think('m', [])).text).toBe('Here.');
  expect(get).toHaveBeenCalledTimes(2);
  const dead = jest.fn().mockRejectedValue(new Error('connection reset'));
  await expect(sarvam({ key: 'k', fetch: dead }).think('m', [])).rejects.toThrow('could not be reached');
  expect(dead).toHaveBeenCalledTimes(2);
});

test('one that took too long is not tried again', async () => {
  jest.useFakeTimers();
  const get = jest.fn((_: unknown, init: { signal: AbortSignal }) => new Promise<Response>((_done, fail) => init.signal.addEventListener('abort', () => fail(new Error('aborted')))));
  const waiting = expect(sarvam({ key: 'k', fetch: get as never }).think('m', [])).rejects.toThrow('could not be reached');
  await jest.advanceTimersByTimeAsync(121_000);
  await waiting;
  expect(get).toHaveBeenCalledTimes(1);
  jest.useRealTimers();
});
