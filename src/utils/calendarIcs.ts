import { getStoredLanguage, Language, translations } from '../i18n/translations';
import { Appointment, ArtistProfile } from '../types/booking';
import { formatAMD, formatDurationLocalized } from './yerevanTime';

function toICSUtcTimestamp(dateObj: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${dateObj.getUTCFullYear()}` +
    `${pad(dateObj.getUTCMonth() + 1)}` +
    `${pad(dateObj.getUTCDate())}T` +
    `${pad(dateObj.getUTCHours())}` +
    `${pad(dateObj.getUTCMinutes())}` +
    `${pad(dateObj.getUTCSeconds())}Z`
  );
}

function escapeICSText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Generates an RFC 5545 .ics calendar file for an appointment in Asia/Yerevan (UTC+04:00)
 * with an automatic reminder alarm 2 hours (-PT2H) prior to the start time.
 */
export function buildAppointmentICS(
  appointment: Appointment,
  profile: ArtistProfile,
  lang: Language = getStoredLanguage()
): string {
  const startDate = new Date(`${appointment.date}T${appointment.time}:00+04:00`);
  const endDate = new Date(startDate.getTime() + appointment.totalDurationMin * 60_000);
  const nowDate = new Date();
  const t = translations[lang].ics;

  const serviceNames = appointment.services.map((s) => s.name).join(', ');
  const summary = `${profile.name} — ${serviceNames}`;
  const descriptionLines = [
    `${t.refLabel} ${appointment.referenceCode}`,
    `${t.artistLabel} ${profile.name} (${profile.instagram})`,
    `${t.servicesLabel} ${serviceNames}`,
    `${t.durationLabel} ${formatDurationLocalized(appointment.totalDurationMin, lang)}`,
    `${t.priceLabel} ${formatAMD(appointment.totalPriceAMD)}`,
    profile.contactInfo ? `${t.phoneLabel} ${profile.contactInfo}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//Anahit Nails//Appointment Booking//${lang.toUpperCase()}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${appointment.id}@anahit-nails`,
    `DTSTAMP:${toICSUtcTimestamp(nowDate)}`,
    `DTSTART:${toICSUtcTimestamp(startDate)}`,
    `DTEND:${toICSUtcTimestamp(endDate)}`,
    `SUMMARY:${escapeICSText(summary)}`,
    `LOCATION:${escapeICSText(profile.studioAddress)}`,
    `DESCRIPTION:${escapeICSText(descriptionLines)}`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeICSText(t.reminderText(profile.name))}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

export function downloadAppointmentICS(
  appointment: Appointment,
  profile: ArtistProfile,
  lang: Language = getStoredLanguage()
): void {
  const icsContent = buildAppointmentICS(appointment, profile, lang);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  const safeRef = appointment.referenceCode.replace(/[^a-zA-Z0-9_-]/g, '') || 'booking';
  link.download = `appointment-${safeRef}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
