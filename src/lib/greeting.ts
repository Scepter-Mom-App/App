/** "Good morning" / "Good afternoon" / "Good evening" for the hour on her phone. */
export function greetingFor(date: Date = new Date()): string {
  const h = date.getHours();
  if (h >= 4 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  return 'Good evening';
}
