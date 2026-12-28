import { mentions } from './mentions';

test('mentions are case insensitive, longest first and exclude mail and partial names', () => {
  const text = 'a@Art.org @art club, @ART @Artists @Prime!';
  const hits = mentions(text, [{ name: 'Art' }, { name: 'Art Club' }]);
  expect(hits.map((m) => m.name)).toEqual(['Art Club', 'Art', 'Prime']);
  expect(hits.map((m) => text.slice(m.start, m.end))).toEqual(['@art club', '@ART', '@Prime']);
});
