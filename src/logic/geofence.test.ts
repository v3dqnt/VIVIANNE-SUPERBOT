import { metres, radiusOf, step } from './geofence';

const office = { lat: 18.5204, lon: 73.8567, radius: 150 };
/** About this many metres north of the office. */
const north = (m: number) => ({ lat: office.lat + m / 111_195, lon: office.lon });

test('distance is in metres', () => {
  expect(Math.round(metres(office, north(1000)))).toBe(1000);
  expect(metres(office, office)).toBe(0);
});

test('the circle is kept between what a phone can tell and a town', () => {
  expect([radiusOf(undefined), radiusOf('x'), radiusOf(-3), radiusOf(10), radiusOf(300), radiusOf(90_000)]).toEqual([150, 150, 150, 50, 300, 5000]);
});

test('it comes on entering, once, and again only after they have clearly left', () => {
  expect(step(office, undefined, north(2000))).toEqual({ inside: false, entered: false });
  expect(step(office, false, north(100))).toEqual({ inside: true, entered: true });
  expect(step(office, true, north(20))).toEqual({ inside: true, entered: false });
  // Near the edge the phone wanders: that is not leaving.
  expect(step(office, true, north(180))).toEqual({ inside: true, entered: false });
  expect(step(office, true, north(400))).toEqual({ inside: false, entered: false });
  expect(step(office, false, north(140))).toEqual({ inside: true, entered: true });
});

test('not known before counts as away, so being there on the first look brings it', () => {
  expect(step(office, undefined, north(10))).toEqual({ inside: true, entered: true });
});
