import { useColorScheme } from 'react-native';

/** OpenFreeMap: drawn from OpenStreetMap, free, without a key, and it keeps nothing about who looks. */
export const useMapStyle = () => `https://tiles.openfreemap.org/styles/${useColorScheme() === 'light' ? 'positron' : 'dark'}`;
export const OWED = 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap';
export const RIGHTS = 'https://www.openstreetmap.org/copyright';
export const FIX = 'https://www.openstreetmap.org/fixthemap';

export const point = (i: { lat?: number; lon?: number }): [number, number] | null => (i.lat === undefined || i.lon === undefined ? null : [i.lon, i.lat]);
