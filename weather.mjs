const forecastCache = new Map();

async function provider(endpoint, params) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(params);
  const response = await fetch(url, { signal: AbortSignal.timeout(6500) });
  if (!response.ok) throw new Error('Weather provider returned ' + response.status);
  return response.json();
}

export async function findCities(name) {
  const { results = [] } = await provider('https://geocoding-api.open-meteo.com/v1/search', { name, count: 6, language: 'en' });
  return results.filter(city => city.timezone).map(city => ({
    name: city.name,
    region: [city.admin1, city.country].filter(Boolean).join(', '),
    zone: city.timezone,
    lat: city.latitude,
    lon: city.longitude,
    unit: city.country_code === 'US' ? 'F' : 'C',
  }));
}

export async function currentWeather(city) {
  const key = [city.lat, city.lon, city.unit].join(',');
  const cached = forecastCache.get(key);
  if (cached?.until > Date.now()) return cached.result;
  if (forecastCache.size >= 24 && !cached) forecastCache.delete(forecastCache.keys().next().value);

  const result = provider('https://api.open-meteo.com/v1/forecast', {
    latitude: city.lat,
    longitude: city.lon,
    temperature_unit: city.unit === 'F' ? 'fahrenheit' : 'celsius',
    current: 'temperature_2m,weather_code,is_day',
  }).then(({ current }) => {
    if (!Number.isFinite(current?.temperature_2m)) throw new Error('Temperature missing');
    return {
      temperature: Math.round(current.temperature_2m),
      code: current.weather_code,
      daylight: Boolean(current.is_day),
      stale: false,
    };
  }).catch(() => {
    const previous = cached?.lastGood;
    return previous ? { ...previous, stale: true } : null;
  }).then(value => {
    if (forecastCache.get(key)?.result === result) {
      forecastCache.set(key, {
        result,
        lastGood: value,
        until: Date.now() + (value && !value.stale ? 15 : 2) * 60_000,
      });
    }
    return value;
  });
  forecastCache.set(key, { result, lastGood: cached?.lastGood, until: Date.now() + 7000 });
  return result;
}
