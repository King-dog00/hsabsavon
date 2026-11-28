import type { Language } from '../db/settings';

export const CURRENCIES: { symbol: string; label: string }[] = [
  { symbol: 'DH', label: 'Dirham marocain (DH)' },
  { symbol: 'MAD', label: 'Dirham marocain (MAD)' },
  { symbol: 'د.م.', label: 'درهم مغربي (د.م.)' },
  { symbol: '€', label: 'Euro (€)' },
  { symbol: '$', label: 'US Dollar ($)' },
];

function group(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** 1000 cents -> "10 DH", 1250 -> "12,50 DH" (fr/ar) or "12.50 DH" (en). */
export function formatMoney(cents: number, currency: string, lang: Language): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const whole = Math.floor(abs / 100);
  const rest = abs % 100;
  const sep = lang === 'en' ? '.' : ',';
  const num = group(String(whole)) + (rest ? sep + String(rest).padStart(2, '0') : '');
  // LRM marks keep "12 DH" in the right order inside Arabic (RTL) sentences.
  const text = `${negative ? '-' : ''}${num} ${currency}`;
  return lang === 'ar' ? `\u200E${text}\u200E` : text;
}

/** Parses user input like "10", "12,5" or "12.50" into cents. Returns null when invalid. */
export function parseMoney(input: string): number | null {
  const s = input.trim().replace(/\s/g, '').replace(',', '.');
  if (!s) return null;
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}

export function centsToInput(cents: number | null): string {
  if (cents === null) return '';
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

export function parseIntSafe(input: string): number | null {
  const s = input.trim();
  if (!/^\d+$/.test(s)) return null;
  const n = parseInt(s, 10);
  return Number.isSafeInteger(n) ? n : null;
}

const MONTHS: Record<Language, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'ماي', 'يونيو', 'يوليوز', 'غشت', 'شتنبر', 'أكتوبر', 'نونبر', 'دجنبر'],
};

const DAYS: Record<Language, string[]> = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  fr: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
  ar: ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
};

export function monthName(m: number, lang: Language) {
  return MONTHS[lang][m];
}

export function dayName(d: number, lang: Language) {
  return DAYS[lang][d];
}

const pad = (n: number) => String(n).padStart(2, '0');

export function formatTime(ts: number) {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const LRM = '\u200E';

export function formatDate(ts: number, lang: Language) {
  const d = new Date(ts);
  // Numeric in Arabic so numbers and words do not get reordered inside RTL text.
  if (lang === 'ar') return `${LRM}${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}${LRM}`;
  return `${d.getDate()} ${MONTHS[lang][d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDateTime(ts: number, lang: Language) {
  if (lang === 'ar') return `${LRM}${formatDate(ts, lang)} · ${formatTime(ts)}${LRM}`;
  return `${formatDate(ts, lang)} · ${formatTime(ts)}`;
}

/** Short label for chart axes: day of month or month name. */
export function shortDay(ts: number, lang: Language) {
  const d = new Date(ts);
  return lang === 'ar' ? `${d.getDate()}/${d.getMonth() + 1}` : `${d.getDate()} ${MONTHS[lang][d.getMonth()].slice(0, 3)}`;
}

/** Compact number for chart labels: 12500 cents -> "125", 1250000 -> "12.5k". */
export function compactMoney(cents: number) {
  const v = cents / 100;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.round(v));
}
