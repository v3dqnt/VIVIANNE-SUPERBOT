import * as Location from 'expo-location';

const RECENT_MS = 5 * 60_000;
const WAIT_MS = 12_000;

/** Where the phone is, asked only for something near the person. The phone asks them first, once. */
export async function where(): Promise<{ lat: number; lon: number } | null> {
  try {
    if (!(await Location.requestForegroundPermissionsAsync()).granted) return null;
    const spot = (found: Location.LocationObject | null) => found && { lat: found.coords.latitude, lon: found.coords.longitude };
    const last = spot(await Location.getLastKnownPositionAsync({ maxAge: RECENT_MS }));
    if (last) return last;
    const late = new Promise<null>((done) => setTimeout(() => done(null), WAIT_MS));
    // An old answer is better than none: people rarely are far from where they were an hour ago.
    return spot(await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), late])) ?? spot(await Location.getLastKnownPositionAsync());
  } catch {
    return null;
  }
}
