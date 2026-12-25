import { readModels, readPerson } from './kept';

test('damaged models fall back to Sarvam, and a computer is only named when it was chosen', () => {
  for (const text of [null, 'x', '7', '{}', '{"direct":true}', '{"direct":true,"worker":{"seat":1}}']) {
    expect(readModels(text)).toEqual({ brain: 'sarvam-105b', worker: null });
  }
  const worker = { seat: 's', model: 'm', name: 'M' };
  expect(readModels(JSON.stringify({ brain: 'glm5.3', worker, direct: true }))).toEqual({ brain: 'glm5.3', worker });
});

test('a Sarvam model picked from a computer is thought with on the phone', () => {
  const worker = { seat: 'sarvam', model: 'sarvam-105b', name: 'Sarvam 105B' };
  expect(readModels(JSON.stringify({ brain: 'glm5.3', worker, direct: true }))).toEqual({ brain: 'glm5.3', worker: null });
  expect(readModels(JSON.stringify({ brain: 'glm5.3', worker, direct: false }))).toEqual({ brain: 'glm5.3', worker: null });
});

test('a person without an id or a token is nobody', () => {
  for (const text of [null, 'x', '{}', '{"user":"u"}', '{"user":"","token":"t"}']) expect(readPerson(text)).toBeNull();
  expect(readPerson('{"user":"u","token":"t","by":"clerk"}')).toEqual({ user: 'u', name: null, token: 't', by: 'clerk' });
});
