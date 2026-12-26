/** Apps whose name is not their short one with a capital. */
const NAMES: Record<string, string> = {
  map: 'Map', github: 'GitHub', gitlab: 'GitLab', youtube: 'YouTube', linkedin: 'LinkedIn', hubspot: 'HubSpot', whatsapp: 'WhatsApp', clickup: 'ClickUp', twitter: 'X', microsoft_teams: 'Teams', google_maps: 'Google Maps', one_drive: 'OneDrive',
  googlecalendar: 'Google Calendar', googledrive: 'Google Drive', googledocs: 'Google Docs', googlesheets: 'Google Sheets', googleslides: 'Google Slides', googletasks: 'Google Tasks', googlecontacts: 'Google Contacts', googlemeet: 'Google Meet', googleforms: 'Google Forms', googlephotos: 'Google Photos',
};
export const appName = (app: string) => NAMES[app] ?? `${app.charAt(0).toUpperCase()}${app.slice(1).replaceAll('_', ' ')}`;
