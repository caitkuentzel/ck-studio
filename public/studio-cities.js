export const cityPresets = [
  { name: 'Sarasota', region: 'Florida, United States', zone: 'America/New_York', lat: 27.33643, lon: -82.53065, unit: 'F' },
  { name: 'Tampa', region: 'Florida, United States', zone: 'America/New_York', lat: 27.94752, lon: -82.45843, unit: 'F' },
  { name: 'London', region: 'England, United Kingdom', zone: 'Europe/London', lat: 51.50853, lon: -0.12574, unit: 'C' },
  { name: 'Port Charlotte', region: 'Florida, United States', zone: 'America/New_York', lat: 26.97617, lon: -82.09064, unit: 'F' },
];

export function cityKey({ name, region, zone }) {
  return JSON.stringify([name, region, zone].map(value => value.toLowerCase()));
}

export function dashboardCities(savedCities) {
  const rows = new Map(cityPresets.slice(0, 3).map(city => [cityKey(city), { city, members: [] }]));
  for (const [person, city] of Object.entries(savedCities)) {
    const key = cityKey(city);
    const row = rows.get(key) ?? { city, members: [] };
    row.members.push(person);
    rows.set(key, row);
  }
  return [...rows.values()];
}
