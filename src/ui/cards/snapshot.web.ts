/** The browser build is only for looking at screens: it has no map. */
export const snapshot = (_view: { mapStyle: string; center: [number, number]; zoom: number; width: number; height: number }): Promise<string> => Promise.reject(new Error('no map'));
