/** A `fetch` for the tests that reach a real service: the test runner's own reaches nothing. */
/* eslint-disable-next-line @typescript-eslint/no-require-imports */
const http = require('http') as { request(url: string, options: object, on: (reply: any) => void): { on(e: string, f: (error: Error) => void): void; end(body?: string): void } };
export const get = ((url: string, { method, headers, body }: { method?: string; headers?: object; body?: string } = {}) =>
  new Promise((done, fail) => {
    const asked = http.request(url, { method, headers }, (reply) => {
      let text = '';
      reply.on('data', (part: object) => (text += String(part)));
      reply.on('end', () => done({ ok: reply.statusCode < 300, status: reply.statusCode, json: async () => JSON.parse(text) }));
    });
    asked.on('error', fail);
    asked.end(body);
  })) as unknown as typeof fetch;
