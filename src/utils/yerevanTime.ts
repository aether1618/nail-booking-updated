import { Language } from '../i18n/translations';
import { Appointment, ScheduleSettings } from '../types/booking';

export const YEREVAN_TIMEZONE = 'Asia/Yerevan';

export interface YerevanNow {
  todayISO: string;
  currentMinutes: number;
  year: number;
  month: number; // 1-12
  day: number;
}

export function getYerevanNow(): YerevanNow {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: YEREVAN_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';

  const year = Number(get('year'));
  const month = Number(get('month'));
  const day = Number(get('day'));
  let hour = Number(get('hour'));
  if (hour === 24) hour = 0;
  const minute = Number(get('minute'));

  const todayISO = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return {
    todayISO,
    currentMinutes: hour * 60 + minute,
    year,
    month,
    day,
  };
}

export function addDaysFromYerevanToday(offsetDays: number): string {
  const { year, month, day } = getYerevanNow();
  const dt = new Date(Date.UTC(year, month - 1, day + offsetDays));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDayOfWeekFromISO(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export const ARMENIAN_MONTHS_FULL = [
  'Հունվար',
  'Փետրվար',
  'Մարտ',
  'Ապրիլ',
  'Մայիս',
  'Հունիս',
  'Հուլիս',
  'Օգոստոս',
  'Սեպտեմբեր',
  'Հոկտեմբեր',
  'Նոյեմբեր',
  'Դեկտեմբեր',
];

export const RUSSIAN_MONTHS_FULL = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

const ARMENIAN_MONTHS_SHORT = [
  'հունվ.',
  'փետր.',
  'մարտի',
  'ապր.',
  'մայիսի',
  'հուն.',
  'հուլ.',
  'օգոս.',
  'սեպտ.',
  'հոկտ.',
  'նոյ.',
  'դեկտ.',
];

const RUSSIAN_MONTHS_SHORT = [
  'янв.',
  'февр.',
  'марта',
  'апр.',
  'мая',
  'июня',
  'июля',
  'авг.',
  'сент.',
  'окт.',
  'нояб.',
  'дек.',
];

const ARMENIAN_WEEKDAYS_LONG = [
  'Կիրակի',
  'Երկուշաբթի',
  'Երեքշաբթի',
  'Չորեքշաբթի',
  'Հինգշաբթի',
  'Ուրբաթ',
  'Շաբաթ',
];

const RUSSIAN_WEEKDAYS_LONG = [
  'Воскресенье',
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
];

export const ARMENIAN_WEEKDAYS_MON_FIRST = ['Երկ', 'Երք', 'Չրք', 'Հնգ', 'Ուրբ', 'Շբթ', 'Կիր'];
export const RUSSIAN_WEEKDAYS_MON_FIRST = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function getMonthsFull(lang: Language): string[] {
  return lang === 'ru' ? RUSSIAN_MONTHS_FULL : ARMENIAN_MONTHS_FULL;
}

export function getWeekdaysMonFirst(lang: Language): string[] {
  return lang === 'ru' ? RUSSIAN_WEEKDAYS_MON_FIRST : ARMENIAN_WEEKDAYS_MON_FIRST;
}

export function getWeekdayLong(dayIndex: number, lang: Language): string {
  const list = lang === 'ru' ? RUSSIAN_WEEKDAYS_LONG : ARMENIAN_WEEKDAYS_LONG;
  return list[dayIndex] || '';
}

export function formatDateLocalized(isoDate: string, lang: Language): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dow = getDayOfWeekFromISO(isoDate);
  const weekdays = lang === 'ru' ? RUSSIAN_WEEKDAYS_LONG : ARMENIAN_WEEKDAYS_LONG;
  const monthsShort = lang === 'ru' ? RUSSIAN_MONTHS_SHORT : ARMENIAN_MONTHS_SHORT;
  return `${weekdays[dow]}, ${d} ${monthsShort[m - 1]} ${y}`;
}

export function formatArmenianDate(isoDate: string): string {
  return formatDateLocalized(isoDate, 'hy');
}

export function formatArmenianDateShort(isoDate: string): string {
  const [, m, d] = isoDate.split('-').map(Number);
  const dow = getDayOfWeekFromISO(isoDate);
  return `${ARMENIAN_WEEKDAYS_LONG[dow]}, ${d} ${ARMENIAN_MONTHS_SHORT[m - 1]}`;
}

export function formatAMD(amount: number): string {
  return `${amount.toLocaleString('en-US')} ֏`;
}

export function formatDurationLocalized(minutes: number, lang: Language): string {
  if (lang === 'ru') {
    if (minutes < 60) return `${minutes} мин`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (m === 0) return `${h} ч (${minutes} мин)`;
    return `${h} ч ${m} мин`;
  }
  if (minutes < 60) return `${minutes} րոպե`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return `${h} ժամ (${minutes} րոպե)`;
  return `${h} ժամ ${m} րոպե`;
}

export function formatDurationArmenian(minutes: number): string {
  return formatDurationLocalized(minutes, 'hy');
}

export function timeToMinutes(timeHHMM: string): number {
  const [h, m] = timeHHMM.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function intervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number
): boolean {
  return startA < endB && endA > startB;
}

export function isDateBookable(isoDate: string, schedule: ScheduleSettings): boolean {
  const { todayISO } = getYerevanNow();
  if (isoDate < todayISO) return false;
  if (schedule.blockedDates.includes(isoDate)) return false;
  const dow = getDayOfWeekFromISO(isoDate);
  const workingDay = schedule.workingDays.find((d) => d.dayIndex === dow);
  return Boolean(workingDay?.isOpen);
}

export function calculateAvailableSlots(
  isoDate: string,
  totalDurationMin: number,
  schedule: ScheduleSettings,
  appointments: Appointment[]
): string[] {
  if (totalDurationMin <= 0) return [];
  const { todayISO, currentMinutes } = getYerevanNow();

  if (isoDate < todayISO) return [];
  if (schedule.blockedDates.includes(isoDate)) return [];

  const dow = getDayOfWeekFromISO(isoDate);
  const workingDay = schedule.workingDays.find((d) => d.dayIndex === dow);
  if (!workingDay || !workingDay.isOpen) return [];

  const workStart = timeToMinutes(workingDay.start);
  const workEnd = timeToMinutes(workingDay.end);

  const confirmedSameDay = appointments.filter(
    (a) => a.date === isoDate && a.status === 'confirmed'
  );

  const sortedConfiguredTimes = [...schedule.timeSlots].sort(
    (a, b) => timeToMinutes(a) - timeToMinutes(b)
  );

  return sortedConfiguredTimes.filter((slot) => {
    const slotStart = timeToMinutes(slot);
    const slotEnd = slotStart + totalDurationMin;

    // Must fit completely within working hours
    if (slotStart < workStart || slotEnd > workEnd) return false;

    // On today's date in Asia/Yerevan, disallow past time slots
    if (isoDate === todayISO && slotStart <= currentMinutes) return false;

    // Must not overlap any confirmed appointment
    for (const apt of confirmedSameDay) {
      const aptStart = timeToMinutes(apt.time);
      const aptEnd = aptStart + apt.totalDurationMin;
      if (intervalsOverlap(slotStart, slotEnd, aptStart, aptEnd)) {
        return false;
      }
    }

    return true;
  });
}

export function isAppointmentPast(apt: Appointment): boolean {
  const { todayISO, currentMinutes } = getYerevanNow();
  if (apt.date < todayISO) return true;
  if (apt.date > todayISO) return false;
  const endMin = timeToMinutes(apt.time) + apt.totalDurationMin;
  return endMin <= currentMinutes;
}

export interface CalendarCell {
  isoDate: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

export function buildMonthGrid(year: number, month1To12: number): CalendarCell[] {
  const firstDayUTC = new Date(Date.UTC(year, month1To12 - 1, 1));
  const firstDowSun0 = firstDayUTC.getUTCDay();
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const mondayOffset = (firstDowSun0 + 6) % 7;

  const daysInMonth = new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
  const cells: CalendarCell[] = [];

  for (let i = 0; i < mondayOffset; i++) {
    const dt = new Date(Date.UTC(year, month1To12 - 1, 1 - (mondayOffset - i)));
    cells.push({
      isoDate: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
        dt.getUTCDate()
      ).padStart(2, '0')}`,
      dayNumber: dt.getUTCDate(),
      inCurrentMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      isoDate: `${year}-${String(month1To12).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      dayNumber: d,
      inCurrentMonth: true,
    });
  }

  const trailing = (7 - (cells.length % 7)) % 7;
  for (let i = 1; i <= trailing; i++) {
    const dt = new Date(Date.UTC(year, month1To12 - 1, daysInMonth + i));
    cells.push({
      isoDate: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
        dt.getUTCDate()
      ).padStart(2, '0')}`,
      dayNumber: dt.getUTCDate(),
      inCurrentMonth: false,
    });
  }

  return cells;
}
