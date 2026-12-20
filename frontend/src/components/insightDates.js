export function lastSevenDays() {
  return Array.from({length: 7}, (_, index) => {
    const date = new Date(Date.now() - (6 - index) * 86400000);
    const key = date.toLocaleDateString('sv-SE', {timeZone: 'Asia/Kolkata'});
    const label = date.toLocaleDateString('en-IN', {weekday: 'short', timeZone: 'Asia/Kolkata'});
    return {key, label};
  });
}
