import { currencyOf, keep, ME, money, MOST_OWED, net, nudge, type Owed, owedList, party, shownLine, toMinor } from './owes';

const debt = (who: string, to: string, amount: number, currency = 'INR', more: Partial<Owed> = {}): Owed => ({ id: `${who}${to}${amount}`, at: 0, who, to, amount, currency, what: 'x', thread: 't', ...more });

test('amounts are kept in paise or cents, rounded, and only above zero', () => {
  expect(toMinor(12.345, 'INR')).toBe(1235);
  expect(toMinor('1,250.5', 'INR')).toBe(125050);
  expect(toMinor(0.1 + 0.2, 'USD')).toBe(30);
  expect(toMinor(500.4, 'JPY')).toBe(500);
  for (const bad of [0, -5, 0.004, NaN, Infinity, 'ten', null, 1e12]) expect(toMinor(bad, 'INR')).toBeNull();
  expect(money(125050, 'INR')).toBe('INR 1250.50');
  expect(money(500, 'JPY')).toBe('JPY 500');
});

test('names and money are read the way people say them', () => {
  expect([party('I'), party(' Me '), party('myself'), party('Rahul  K'), party(''), party(7), party('x'.repeat(61))]).toEqual([ME, ME, ME, 'Rahul K', null, null, null]);
  expect([currencyOf(undefined), currencyOf('usd'), currencyOf('₹'), currencyOf('Rs'), currencyOf('dollars'), currencyOf('rupee coins')]).toEqual(['INR', 'USD', 'INR', 'INR', 'USD', null]);
});

test('opposite debts cancel, names match whatever the case, and different money is never added', () => {
  const owes = [debt('Rahul', ME, 50000), debt(ME, 'rahul', 20000), debt('Asha', 'Rahul', 1000), debt('Rahul', 'Asha', 1000), debt(ME, 'Rahul', 1500, 'USD'), debt('Kim', ME, 99, 'INR', { settled: 5 })];
  expect(net(owes)).toEqual([
    { who: 'Rahul', to: ME, amount: 30000, currency: 'INR' },
    { who: ME, to: 'Rahul', amount: 1500, currency: 'USD' },
  ]);
  expect(net([debt(ME, 'Rahul', 100), debt('Rahul', ME, 300)])).toEqual([{ who: 'Rahul', to: ME, amount: 200, currency: 'INR' }]);
});

test('what was kept is read back safely, and what was paid back goes first when there is too much', () => {
  expect(owedList([debt('A', 'B', 100), { ...debt('A', 'B', 1.5) }, { ...debt('A', 'B', -1) }, null, { id: 'x' }])).toEqual([debt('A', 'B', 100)]);
  expect(owedList('no')).toEqual([]);
  const many = [debt('Old', ME, 1, 'INR', { settled: 1 }), ...Array.from({ length: MOST_OWED }, (_, i) => debt(`P${i}`, ME, i + 1))];
  const kept = keep(many);
  expect(kept).toHaveLength(MOST_OWED);
  expect(kept.some((o) => o.settled)).toBe(false);
});

test('what waits to be checked is kept but not counted, and a reminder says what is left in each money', () => {
  const owes = [debt('Rahul', ME, 50000), debt(ME, 'Rahul', 20000), debt('Rahul', ME, 700, 'USD'), debt('Rahul', ME, 9999, 'INR', { check: true }), debt('Asha', ME, 100, 'INR', { settled: 3 })];
  expect(net(owes)).toEqual([{ who: 'Rahul', to: ME, amount: 30000, currency: 'INR' }, { who: 'Rahul', to: ME, amount: 700, currency: 'USD' }]);
  expect(nudge(owes, 'rahul')).toBe('Hi Rahul, a small reminder: INR 300.00 and USD 7.00 are still open between us, for x. No rush, whenever it suits you.');
  expect([nudge(owes, 'Asha'), nudge(owes, ME), nudge([debt(ME, 'Kim', 5)], 'Kim')]).toEqual([null, null, null]);
  expect(owedList([debt('A', 'B', 1, 'INR', { check: true }), { ...debt('A', 'B', 2), check: 'yes' }])).toEqual([debt('A', 'B', 1, 'INR', { check: true }), debt('A', 'B', 2)]);
  expect([shownLine(debt('Rahul', ME, 500)), shownLine(debt(ME, 'Asha', 1000, 'USD'))]).toEqual(['Rahul owes you INR 5.00', 'You owe Asha USD 10.00']);
});
