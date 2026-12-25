import { readModels, readPerson } from './kept';

test('damaged models fall back to Sarvam, and nothing goes straight to a computer that is not named', () => {
  for (const text of [null, 'x', '7', '{}', '{"direct":true}', '{"direct":true,"worker":{"seat":1}}']) {
    expect(readModels(text)).toEqual({ brain: 'sarvam-105b', worker: null, direct: false });
  }
  const worker = { seat: 's', model: 'm', name: 'M' };
  expect(readModels(JSON.stringify({ brain: 'glm5.3', worker, direct: true }))).toEqual({ brain: 'glm5.3', worker, direct: true });
});

test('a Sarvam model picked from a computer is thought with on the phone', () => {
  const worker = { seat: 'sarvam', model: 'sarvam-105b', name: 'Sarvam 105B' };
  expect(readModels(JSON.stringify({ brain: 'glm5.3', worker, direct: true }))).toEqual({ brain: 'sarvam-105b', worker: null, direct: false });
  expect(readModels(JSON.stringify({ brain: 'glm5.3', worker, direct: false }))).toEqual({ brain: 'glm5.3', worker: null, direct: false });
});

test('a person without an id or a token is nobody', () => {
  for (const text of [null, 'x', '{}', '{"user":"u"}', '{"user":"","token":"t"}']) expect(readPerson(text)).toBeNull();
  expect(readPerson('{"user":"u","token":"t","by":"clerk"}')).toEqual({ user: 'u', name: null, token: 't', by: 'clerk' });
});
