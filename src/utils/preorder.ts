import type { DailyHour, UiLang } from '../store/useAppStore';

interface StoreHourSettings {
  openHour?: string;
  closeHour?: string;
  dailyHours?: DailyHour[] | null;
  holidays?: { start: string; end: string }[];
}

const pad = (value: number) => String(value).padStart(2, '0');

const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const toDateTimeLocalValue = (date: Date) =>
  `${toDateKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

export const parseDateTimeLocal = (value: string | null | undefined): Date | null => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const isFutureDateTime = (value: string | null | undefined, now: Date = new Date()): boolean => {
  const parsed = parseDateTimeLocal(value);
  return !!parsed && parsed.getTime() > now.getTime();
};

const parseTime = (value: string | undefined, fallback: string) => {
  const [hour, minute] = String(value || fallback).split(':').map(Number);
  return {
    hour: Number.isFinite(hour) ? hour : 0,
    minute: Number.isFinite(minute) ? minute : 0,
  };
};

const isHolidayDate = (holidays: { start: string; end: string }[] = [], dateKey: string) =>
  holidays.some((holiday) => dateKey >= holiday.start && dateKey <= holiday.end);

export const getNextOpenDate = (settings: StoreHourSettings, now: Date = new Date()): Date => {
  for (let offset = 0; offset <= 14; offset += 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const daySettings = settings.dailyHours?.find((hours) => hours.day === day.getDay());
    if (daySettings && Boolean(daySettings.isClosed)) continue;
    if (isHolidayDate(settings.holidays, toDateKey(day))) continue;
    const open = parseTime(daySettings?.open ?? settings.openHour, '15:00');
    const openAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), open.hour, open.minute, 0, 0);
    if (openAt.getTime() > now.getTime()) return openAt;
  }
  const fallbackDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const open = parseTime(settings.openHour, '15:00');
  return new Date(fallbackDay.getFullYear(), fallbackDay.getMonth(), fallbackDay.getDate(), open.hour, open.minute, 0, 0);
};

const LOCALE_BY_LANG: Record<UiLang, string> = { id: 'id-ID', en: 'en-GB' };

export const formatPreorderTime = (value: string | null | undefined, lang: UiLang = 'id'): string => {
  const date = parseDateTimeLocal(value);
  if (!date) return '';
  return new Intl.DateTimeFormat(LOCALE_BY_LANG[lang] || 'id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

export const formatPreorderShort = (value: string | null | undefined, lang: UiLang = 'id'): string => {
  const date = parseDateTimeLocal(value);
  if (!date) return '';
  return new Intl.DateTimeFormat(LOCALE_BY_LANG[lang] || 'id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};
