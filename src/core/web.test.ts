import { web } from './web';

test('a search goes to the account, and what comes back can be read', async () => {
  const call = jest.fn(async () => ({ results: [{ title: 'Nagpur', url: 'https://w.test', text: '25 degrees', date: null }] }));
  expect(await web(call as never)('x'.repeat(500), true)).toBe('Nagpur (https://w.test)\n25 degrees');
  expect(call).toHaveBeenCalledWith('POST', '/v1/search', { want: 'x'.repeat(400), news: true }, 15_000);
  expect(await web((async () => ({ results: [] })) as never)('x', false)).toBe('Nothing was found.');
});

test.each([[404, 'yet'], [503, 'yet'], [429, 'used up']])('a service that says %i is said plainly', async (status, words) => {
  const call = async () => Promise.reject(Object.assign(new Error('no'), { status }));
  await expect(web(call as never)('x', false)).rejects.toThrow(words);
});
