import { Appointment, ArtistProfile } from '../types/booking';
import { formatAMD, formatDurationArmenian } from './yerevanTime';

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
export function buildAppointmentICS(appointment: Appointment, profile: ArtistProfile): string {
  // Armenia uses permanent UTC+04:00 (no DST), so converting to UTC preserves the exact instant everywhere
  const startDate = new Date(`${appointment.date}T${appointment.time}:00+04:00`);
  const endDate = new Date(startDate.getTime() + appointment.totalDurationMin * 60_000);
  const nowDate = new Date();

  const serviceNames = appointment.services.map((s) => s.name).join(', ');
  const summary = `${profile.name} — ${serviceNames}`;
  const descriptionLines = [
    `Գրանցման համար՝ ${appointment.referenceCode}`,
    `Վարպետ՝ ${profile.name} (${profile.instagram})`,
    `Ծառայություններ՝ ${serviceNames}`,
    `Տևողություն՝ ${formatDurationArmenian(appointment.totalDurationMin)}`,
    `Արժեք՝ ${formatAMD(appointment.totalPriceAMD)}`,
    profile.contactInfo ? `Հեռախոս՝ ${profile.contactInfo}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Anahit Nails//Appointment Booking//HY',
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
    `DESCRIPTION:${escapeICSText(`Հիշեցում․ 2 ժամից Ձեր այցն է ${profile.name}-ի մոտ`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

export function downloadAppointmentICS(appointment: Appointment, profile: ArtistProfile): void {
  const icsContent = buildAppointmentICS(appointment, profile);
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
