/** Some browsers still use the old names of these zones. */
const RENAMED: Record<string, string> = {
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Europe/Kiev": "Europe/Kyiv",
};
const currentName = (zone: string) => RENAMED[zone] ?? zone;

export function deviceTimeZone(): string {
  return currentName(new Intl.DateTimeFormat().resolvedOptions().timeZone);
}

export function timeZones(): string[] {
  return [...new Set([...Intl.supportedValuesOf("timeZone").map(currentName), deviceTimeZone()])].sort();
}
