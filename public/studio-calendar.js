const easternCalendar = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric',
});
const firstDay = Date.UTC(2026, 11, 10);
const dayInMilliseconds = 24 * 60 * 60 * 1000;

export function dailyIndex(date, length) {
  const parts = Object.fromEntries(easternCalendar.formatToParts(date).map(({ type, value }) => [type, value]));
  const day = (Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) - firstDay) / dayInMilliseconds;
  return ((day % length) + length) % length;
}
