import * as WebBrowser from 'expo-web-browser';
import { Alert, Linking } from 'react-native';

const lost = () => Alert.alert('This link could not be opened.');

/** The words of a link can say anything, so the address itself is shown before it is opened. */
export function openLink(link: string) {
  Alert.alert('Open this link?', link, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Open', onPress: () => void WebBrowser.openBrowserAsync(link).catch(lost) },
  ]);
}

/** Where the apps themselves live. An address elsewhere came from what somebody wrote. */
const HOMES = [
  'airtable.com', 'app.asana.com', 'app.clickup.com', 'app.hubspot.com', 'atlassian.net', 'calendly.com', 'discord.com', 'docs.google.com', 'dropbox.com', 'figma.com', 'github.com', 'gitlab.com', 'google.com', 'linear.app',
  'linkedin.com', 'microsoft.com', 'notion.so', 'office.com', 'openstreetmap.org', 'reddit.com', 'sharepoint.com', 'slack.com', 'spotify.com', 'stripe.com', 'telegram.org', 't.me', 'todoist.com', 'trello.com', 'x.com', 'youtube.com', 'zoom.us',
];
/** Anybody can make a page on these. */
const PUBLIC = ['sites.google.com', 'script.google.com', 'forms.gle', 'forms.office.com'];

/** Opens a thing in its own app, or on its page. */
export function openThing(url: string) {
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    return lost();
  }
  if (!HOMES.some((h) => host === h || host.endsWith(`.${h}`)) || PUBLIC.includes(host)) return openLink(url);
  void Linking.openURL(url).catch(lost);
}

/** Opens a place in the maps app the person uses. */
export const openPlace = (words: string, at?: { lat: number; lon: number }) =>
  void Linking.openURL(`geo:${at ? `${at.lat},${at.lon}` : '0,0'}?q=${encodeURIComponent(at ? `${at.lat},${at.lon}(${words.replace(/[()]/g, ' ')})` : words)}`).catch(() => Alert.alert('No maps app is on this phone.'));
