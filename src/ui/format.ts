const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDisplayDate(raw: string): string {
  const isoMatch = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!isoMatch) return raw.trim();
  const year = Number.parseInt(isoMatch[1], 10);
  const monthIdx = Number.parseInt(isoMatch[2], 10) - 1;
  const day = Number.parseInt(isoMatch[3], 10);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) {
    return raw.trim();
  }
  return `${MONTHS[monthIdx]} ${day}, ${year}`;
}
