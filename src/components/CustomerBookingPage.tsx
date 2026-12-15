import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  Bell,
  Calendar as CalendarIcon,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Instagram,
  Lock,
  MapPin,
  Phone,
  Sparkles,
  User,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  notifyCustomerBookingConfirmed,
  requestBrowserNotificationPermission,
} from '../services/notifications';
import {
  Appointment,
  ArtistProfile,
  CreateBookingInput,
  CreateBookingResult,
  NailService,
  ScheduleSettings,
} from '../types/booking';
import { downloadAppointmentICS } from '../utils/calendarIcs';
import {
  buildMonthGrid,
  calculateAvailableSlots,
  formatAMD,
  formatDateLocalized,
  formatDurationLocalized,
  getMonthsFull,
  getWeekdaysMonFirst,
  getYerevanNow,
  isDateBookable,
} from '../utils/yerevanTime';

interface CustomerBookingPageProps {
  profile: ArtistProfile;
  services: NailService[];
  schedule: ScheduleSettings;
  appointments: Appointment[];
  onCreateBooking: (input: CreateBookingInput) => Promise<CreateBookingResult>;
  onOpenAdminLogin: () => void;
}

export const CustomerBookingPage: React.FC<CustomerBookingPageProps> = ({
  profile,
  services,
  schedule,
  appointments,
  onCreateBooking,
  onOpenAdminLogin,
}) => {
  const { language, t } = useLanguage();
  const yerevanNow = getYerevanNow();
  const bookingSectionRef = useRef<HTMLElement | null>(null);
  const servicesSectionRef = useRef<HTMLElement | null>(null);

  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(() =>
    services[1] ? [services[1].id] : services[0] ? [services[0].id] : []
  );

  const [calendarYear, setCalendarYear] = useState(yerevanNow.year);
  const [calendarMonth, setCalendarMonth] = useState(yerevanNow.month);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedTime, setSelectedTime] = useState<string>('');

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerInstagram, setCustomerInstagram] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [confirmedAppointment, setConfirmedAppointment] = useState<Appointment | null>(null);
  const [copiedDetails, setCopiedDetails] = useState(false);
  const [copiedForInstagram, setCopiedForInstagram] = useState(false);
  const [calendarDownloaded, setCalendarDownloaded] = useState(false);

  // Keep selectedServiceIds valid if services are edited/deleted in Admin
  useEffect(() => {
    setSelectedServiceIds((prev) => prev.filter((id) => services.some((s) => s.id === id)));
  }, [services]);

  const selectedServices = useMemo(
    () => services.filter((s) => selectedServiceIds.includes(s.id)),
    [services, selectedServiceIds]
  );

  const totalPriceAMD = useMemo(
    () => selectedServices.reduce((sum, s) => sum + s.priceAMD, 0),
    [selectedServices]
  );

  const totalDurationMin = useMemo(
    () => selectedServices.reduce((sum, s) => sum + s.durationMin, 0),
    [selectedServices]
  );

  const monthCells = useMemo(
    () => buildMonthGrid(calendarYear, calendarMonth),
    [calendarYear, calendarMonth]
  );

  // Recalculate available slots whenever selectedDate, totalDurationMin, schedule, or appointments change
  const availableSlots = useMemo(() => {
    if (!selectedDate || totalDurationMin <= 0) return [];
    return calculateAvailableSlots(selectedDate, totalDurationMin, schedule, appointments);
  }, [selectedDate, totalDurationMin, schedule, appointments]);

  // Automatically clear selectedTime if it becomes unavailable after service duration or date change
  useEffect(() => {
    if (selectedTime && !availableSlots.includes(selectedTime)) {
      setSelectedTime('');
    }
  }, [availableSlots, selectedTime]);

  // Clear selectedDate if date becomes blocked/closed
  useEffect(() => {
    if (selectedDate && !isDateBookable(selectedDate, schedule)) {
      setSelectedDate('');
      setSelectedTime('');
    }
  }, [selectedDate, schedule]);

  const toggleService = (serviceId: string) => {
    setFormError('');
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId]
    );
  };

  const scrollToBooking = () => {
    bookingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const canGoPrevMonth =
    calendarYear > yerevanNow.year ||
    (calendarYear === yerevanNow.year && calendarMonth > yerevanNow.month);

  const handlePrevMonth = () => {
    if (!canGoPrevMonth) return;
    if (calendarMonth === 1) {
      setCalendarYear((y) => y - 1);
      setCalendarMonth(12);
    } else {
      setCalendarMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calendarMonth === 12) {
      setCalendarYear((y) => y + 1);
      setCalendarMonth(1);
    } else {
      setCalendarMonth((m) => m + 1);
    }
  };

  // Current visual step index for step bar
  const currentStepNumber = useMemo(() => {
    if (selectedServices.length === 0) return 1;
    if (!selectedDate) return 2;
    if (!selectedTime) return 3;
    if (!customerName.trim() || !customerPhone.trim()) return 4;
    return 5;
  }, [selectedServices.length, selectedDate, selectedTime, customerName, customerPhone]);

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError('');

    const v = t.booking.flow.validation;
    if (selectedServices.length === 0) {
      setFormError(v.needService);
      return;
    }
    if (!selectedDate || !isDateBookable(selectedDate, schedule)) {
      setFormError(v.needDate);
      return;
    }
    if (!selectedTime || !availableSlots.includes(selectedTime)) {
      setFormError(v.needTime);
      return;
    }
    if (customerName.trim().length < 2) {
      setFormError(v.needName);
      return;
    }
    const phoneDigits = customerPhone.replace(/\D/g, '');
    if (phoneDigits.length < 8 || phoneDigits.length > 15) {
      setFormError(v.needPhone);
      return;
    }

    setIsSubmitting(true);
    // Request browser notification permission immediately inside the user submit gesture
    const notificationPermissionPromise = requestBrowserNotificationPermission();
    try {
      const result = await onCreateBooking({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerInstagram: customerInstagram.trim(),
        serviceIds: selectedServices.map((s) => s.id),
        date: selectedDate,
        time: selectedTime,
      });

      if (!result.ok || !result.appointment) {
        setFormError(result.error || v.saveError);
        return;
      }

      setConfirmedAppointment(result.appointment);
      setCopiedDetails(false);
      setCopiedForInstagram(false);
      setCalendarDownloaded(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      const permission = await notificationPermissionPromise;
      if (permission === 'granted') {
        await notifyCustomerBookingConfirmed(result.appointment, profile, language);
      }
    } catch {
      setFormError(v.networkError);
    } finally {
      setIsSubmitting(false);
    }
  };

  const buildConfirmationText = (apt: Appointment): string => {
    const c = t.booking.confirmation;
    const serviceLines = apt.services.map((s) => `• ${s.name} (${formatAMD(s.priceAMD)})`).join('\n');
    return [
      c.copyMessageGreeting(profile.name),
      `${c.copyMessageRef} ${apt.referenceCode}`,
      `${c.copyMessageName} ${apt.customerName}`,
      `${c.copyMessagePhone} ${apt.customerPhone}`,
      apt.customerInstagram ? `Instagram: ${apt.customerInstagram}` : '',
      `${c.copyMessageDate} ${formatDateLocalized(apt.date, language)}`,
      `${c.copyMessageTime} ${apt.time} ${c.copyMessageYerevan}`,
      `${c.copyMessageServices}\n${serviceLines}`,
      `${c.copyMessageDuration} ${formatDurationLocalized(apt.totalDurationMin, language)}`,
      `${c.copyMessagePrice} ${formatAMD(apt.totalPriceAMD)}`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const copyTextToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback textarea copy for restricted browsers
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } finally {
        document.body.removeChild(ta);
      }
    }
  };

  const handleCopyBookingDetails = async () => {
    if (!confirmedAppointment) return;
    await copyTextToClipboard(buildConfirmationText(confirmedAppointment));
    setCopiedDetails(true);
    setTimeout(() => setCopiedDetails(false), 3000);
  };

  const handleCopyForInstagram = async () => {
    if (!confirmedAppointment) return;
    await copyTextToClipboard(buildConfirmationText(confirmedAppointment));
    setCopiedForInstagram(true);
  };

  const handleDownloadCalendar = () => {
    if (!confirmedAppointment) return;
    downloadAppointmentICS(confirmedAppointment, profile, language);
    setCalendarDownloaded(true);
  };

  const handleNewBooking = () => {
    setConfirmedAppointment(null);
    setSelectedDate('');
    setSelectedTime('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerInstagram('');
    setFormError('');
    setCopiedDetails(false);
    setCopiedForInstagram(false);
    setCalendarDownloaded(false);
  };

  const cleanInstagramHandle = profile.instagram.replace(/^@/, '').trim() || 'anahit.nails';
  const instagramUrl = `https://www.instagram.com/${cleanInstagramHandle}/`;
  const monthsFull = getMonthsFull(language);
  const weekdaysMonFirst = getWeekdaysMonFirst(language);

  // D. BOOKING CONFIRMATION SCREEN
  if (confirmedAppointment) {
    const c = t.booking.confirmation;
    return (
      <main className="min-h-[calc(100vh-56px)] bg-[#FFF8F3] py-8 sm:py-14 px-4">
        <div className="max-w-[580px] mx-auto space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-sm space-y-6">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="text-xs font-bold text-emerald-700 tracking-wide">
                {c.refPrefix}{' '}
                <span className="font-mono-num">{confirmedAppointment.referenceCode}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">{c.title}</h1>
              <p className="text-sm text-slate-600">
                {c.subtitle(confirmedAppointment.customerName)}
              </p>
            </div>

            {/* Appointment Details */}
            <div className="bg-[#FFF8F3] rounded-2xl p-5 border border-slate-200/80 space-y-3.5 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">{c.artistLabel}</span>
                <span className="font-bold text-[#0F172A]">
                  {profile.name} (@{cleanInstagramHandle})
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">{c.dateTimeLabel}</span>
                <span className="font-bold text-[#0F172A] tabular-nums text-right">
                  {formatDateLocalized(confirmedAppointment.date, language)} ·{' '}
                  {confirmedAppointment.time}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">{c.addressLabel}</span>
                <span className="font-semibold text-[#0F172A] text-right">
                  {profile.studioAddress}
                </span>
              </div>

              <div className="pt-3 border-t border-slate-200/80 space-y-2">
                <div className="text-xs font-bold text-slate-500">{c.servicesLabel}</div>
                {confirmedAppointment.services.map((srv) => (
                  <div key={srv.id} className="flex justify-between gap-2 text-xs">
                    <span className="text-[#0F172A] font-medium">
                      {srv.name} ({srv.durationMin} {t.booking.services.minutesShort})
                    </span>
                    <span className="font-bold text-[#0F172A] tabular-nums shrink-0">
                      {formatAMD(srv.priceAMD)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-200/80 flex justify-between items-center">
                <div>
                  <div className="text-xs text-slate-500">{c.totalDurationLabel}</div>
                  <div className="font-bold text-[#0F172A] tabular-nums">
                    {formatDurationLocalized(confirmedAppointment.totalDurationMin, language)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">{c.totalPriceLabel}</div>
                  <div className="text-xl font-extrabold text-[#FF5A5F] tabular-nums">
                    {formatAMD(confirmedAppointment.totalPriceAMD)}
                  </div>
                </div>
              </div>
            </div>

            {/* Required Action Buttons */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleDownloadCalendar}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
              >
                {calendarDownloaded ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <CalendarPlus className="w-4 h-4" />
                )}
                <span>{c.addToCalendar}</span>
              </button>

              {calendarDownloaded && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
                  <Bell className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{c.calendarDownloaded}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleCopyBookingDetails}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {copiedDetails ? <Check className="w-4 h-4 text-[#FACC15]" /> : <Copy className="w-4 h-4" />}
                <span>{copiedDetails ? c.copiedDetails : c.copyDetails}</span>
              </button>

              <a
                href={instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleCopyForInstagram}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#FF5A5F] hover:bg-[#E14A4F] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <Instagram className="w-4 h-4" />
                <span>{c.sendInstagram}</span>
              </a>

              <div className="rounded-2xl bg-[#FDF2EC] border border-[#FF5A5F]/20 p-3.5 text-xs text-slate-700 leading-relaxed">
                {copiedForInstagram ? (
                  <span className="font-semibold text-[#0F172A]">
                    {c.instagramCopiedHint(profile.name)}
                  </span>
                ) : (
                  <span>{c.instagramDefaultHint(profile.name, cleanInstagramHandle)}</span>
                )}
              </div>

              <button
                type="button"
                onClick={handleNewBooking}
                className="w-full min-h-[46px] px-5 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#0F172A] font-semibold text-sm transition-colors cursor-pointer"
              >
                {c.newBooking}
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-56px)]">
      {/* A. ARTIST PROFILE SECTION (Deep Navy #0F172A matching reference video aesthetic) */}
      <section className="bg-[#0F172A] text-white py-10 sm:py-16">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6">
          <div className="bg-[#162033] border border-white/10 rounded-3xl p-6 sm:p-10 flex flex-col md:flex-row items-center md:items-start gap-7 sm:gap-10 relative overflow-hidden">
            {/* Subtle coral accent glow */}
            <div
              aria-hidden="true"
              className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#FF5A5F]/15 blur-2xl pointer-events-none"
            />

            {/* Profile Photo or Editable Monogram Placeholder */}
            <div className="relative shrink-0">
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={`${profile.name} — ${t.admin.profileTab.photoAlt}`}
                  referrerPolicy="no-referrer"
                  className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl object-cover ring-4 ring-[#FF5A5F]/40"
                />
              ) : (
                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl bg-gradient-to-br from-[#FF5A5F] to-[#FB7185] text-white flex flex-col items-center justify-center ring-4 ring-white/10 shadow-lg">
                  <span className="text-4xl font-extrabold tracking-tight">
                    {profile.name.trim()[0]?.toUpperCase() || 'A'}
                  </span>
                  <span className="text-[11px] font-medium text-white/85 mt-1">Nail Artist</span>
                </div>
              )}
            </div>

            {/* Artist Details */}
            <div className="flex-1 text-center md:text-left space-y-4 relative z-10">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                  <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                    {profile.name}
                  </h1>
                  <BadgeCheck
                    aria-label={t.booking.hero.verifiedAria}
                    className="w-6 h-6 text-[#FACC15] shrink-0"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1 text-sm text-slate-300">
                  <a
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-[#FACC15] hover:underline"
                  >
                    <Instagram className="w-4 h-4" />
                    <span>@{cleanInstagramHandle}</span>
                  </a>
                  <span aria-hidden="true" className="text-slate-500">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#FF5A5F]" />
                    <span>{profile.studioAddress}</span>
                  </span>
                  {profile.contactInfo && (
                    <>
                      <span aria-hidden="true" className="text-slate-500">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Phone className="w-3.5 h-3.5 text-[#FF5A5F]" />
                        <span>{profile.contactInfo}</span>
                      </span>
                    </>
                  )}
                </div>
              </div>

              <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                {profile.bio}
              </p>

              <div className="pt-1 flex flex-wrap items-center justify-center md:justify-start gap-3">
                <button
                  type="button"
                  onClick={scrollToBooking}
                  className="min-h-[48px] px-7 py-3 rounded-xl bg-[#FF5A5F] hover:bg-[#E14A4F] text-white font-bold text-base inline-flex items-center gap-2 transition-colors shadow-lg shadow-[#FF5A5F]/20 cursor-pointer"
                >
                  <span>{t.booking.hero.bookNow}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    servicesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="min-h-[48px] px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  {t.booking.hero.viewServices}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* B. SERVICES AND PRICES SECTION (Warm Cream #FFF8F3) */}
      <section ref={servicesSectionRef} className="bg-[#FFF8F3] py-12 sm:py-16">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#FF5A5F]">{t.booking.services.eyebrow}</p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                {t.booking.services.heading}
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600">{t.booking.services.subtitle}</p>
          </div>

          {services.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              {t.booking.services.empty}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {services.map((srv) => {
                const isSelected = selectedServiceIds.includes(srv.id);
                return (
                  <div
                    key={srv.id}
                    className={`rounded-2xl p-5 border transition-all flex flex-col justify-between gap-4 ${
                      isSelected
                        ? 'bg-white border-2 border-[#FF5A5F] shadow-sm'
                        : 'bg-white border-slate-200/90 hover:border-slate-300'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-bold text-base text-[#0F172A] leading-snug">
                          {srv.name}
                        </h3>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-sm font-extrabold tabular-nums shrink-0 ${
                            isSelected
                              ? 'bg-[#FACC15] text-[#0F172A]'
                              : 'bg-[#FFF8F3] text-[#0F172A]'
                          }`}
                        >
                          {formatAMD(srv.priceAMD)}
                        </span>
                      </div>

                      <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-[#FF5A5F]" />
                        <span>
                          {srv.durationMin} {t.booking.services.minutesShort}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleService(srv.id)}
                      className={`w-full min-h-[44px] py-2.5 px-4 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                        isSelected
                          ? 'bg-[#0F172A] text-white'
                          : 'bg-[#FDF2EC] text-[#0F172A] hover:bg-[#FF5A5F] hover:text-white'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="w-4 h-4 text-[#FACC15]" />
                          <span>{t.booking.services.selected}</span>
                        </>
                      ) : (
                        <span>{t.booking.services.chooseService}</span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {selectedServices.length > 0 && (
            <div className="bg-[#0F172A] text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
                <span className="font-bold text-[#FACC15] tabular-nums">
                  {t.booking.services.selectedCount(selectedServices.length)}
                </span>
                <span className="text-slate-300 tabular-nums">
                  {t.booking.services.durationLabel}{' '}
                  {formatDurationLocalized(totalDurationMin, language)}
                </span>
                <span className="font-extrabold text-white tabular-nums">
                  {t.booking.services.totalLabel} {formatAMD(totalPriceAMD)}
                </span>
              </div>
              <button
                type="button"
                onClick={scrollToBooking}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF5A5F] hover:bg-[#E14A4F] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0"
              >
                <span>{t.booking.services.continueBooking}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* C. STEP-BY-STEP APPOINTMENT BOOKING SECTION (Soft Peach #FDF2EC) */}
      <section ref={bookingSectionRef} id="booking-flow" className="bg-[#FDF2EC] py-12 sm:py-16">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 space-y-8">
          <div className="space-y-3">
            <p className="text-xs font-bold text-[#FF5A5F]">{t.booking.flow.eyebrow}</p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
              {t.booking.flow.heading}
            </h2>

            {/* Step Progress Strip */}
            <div className="grid grid-cols-5 gap-2 pt-2">
              {[
                { n: 1, label: t.booking.flow.steps.service },
                { n: 2, label: t.booking.flow.steps.date },
                { n: 3, label: t.booking.flow.steps.time },
                { n: 4, label: t.booking.flow.steps.details },
                { n: 5, label: t.booking.flow.steps.confirm },
              ].map((st) => {
                const done = currentStepNumber > st.n;
                const active = currentStepNumber === st.n;
                return (
                  <div
                    key={st.n}
                    className={`rounded-xl px-2 py-2.5 text-center border text-[11px] sm:text-xs font-bold transition-colors ${
                      active
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : done
                        ? 'bg-white text-emerald-700 border-emerald-200'
                        : 'bg-white/70 text-slate-400 border-slate-200/70'
                    }`}
                  >
                    <span className="tabular-nums">{st.n}.</span>{' '}
                    <span className="hidden sm:inline">{st.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleConfirmBooking} className="grid lg:grid-cols-12 gap-8 items-start">
            {/* Left Column: Steps 1 to 4 */}
            <div className="lg:col-span-7 space-y-6">
              {/* STEP 1: Select Service(s) */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-extrabold text-[#0F172A]">
                    {t.booking.flow.step1Title}
                  </h3>
                  <span className="text-xs font-bold text-[#FF5A5F] tabular-nums">
                    {t.booking.flow.step1Count(selectedServices.length)}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {services.map((srv) => {
                    const checked = selectedServiceIds.includes(srv.id);
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => toggleService(srv.id)}
                        className={`w-full min-h-[54px] px-4 py-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#FFF8F3] border-[#FF5A5F]'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                              checked
                                ? 'bg-[#FF5A5F] border-[#FF5A5F] text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#0F172A] truncate">
                              {srv.name}
                            </div>
                            <div className="text-xs text-slate-500 tabular-nums">
                              {srv.durationMin} {t.booking.services.minutesShort}
                            </div>
                          </div>
                        </div>
                        <span className="text-sm font-extrabold text-[#0F172A] tabular-nums shrink-0">
                          {formatAMD(srv.priceAMD)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* STEP 2: Calendar Date Selection */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-extrabold text-[#0F172A] flex items-center gap-2">
                    <CalendarIcon className="w-5 h-5 text-[#FF5A5F]" />
                    <span>{t.booking.flow.step2Title}</span>
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      disabled={!canGoPrevMonth}
                      aria-label={t.booking.flow.prevMonth}
                      className="w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center text-[#0F172A] disabled:opacity-35 disabled:cursor-not-allowed hover:bg-slate-50 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-xs sm:text-sm font-bold text-[#0F172A] min-w-[115px] text-center">
                      {monthsFull[calendarMonth - 1]} {calendarYear}
                    </span>
                    <button
                      type="button"
                      onClick={handleNextMonth}
                      aria-label={t.booking.flow.nextMonth}
                      className="w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center text-[#0F172A] hover:bg-slate-50 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Weekday Headers */}
                <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-slate-400">
                  {weekdaysMonFirst.map((w) => (
                    <div key={w} className="py-1">
                      {w}
                    </div>
                  ))}
                </div>

                {/* Month Cells */}
                <div className="grid grid-cols-7 gap-1.5">
                  {monthCells.map((cell) => {
                    if (!cell.inCurrentMonth) {
                      return <div key={cell.isoDate} className="h-11" />;
                    }
                    const bookable = isDateBookable(cell.isoDate, schedule);
                    const isSelected = selectedDate === cell.isoDate;
                    const isToday = cell.isoDate === yerevanNow.todayISO;
                    const isBlocked = schedule.blockedDates.includes(cell.isoDate);

                    return (
                      <button
                        key={cell.isoDate}
                        type="button"
                        disabled={!bookable}
                        onClick={() => {
                          setSelectedDate(cell.isoDate);
                          setSelectedTime('');
                          setFormError('');
                        }}
                        title={
                          isBlocked
                            ? t.booking.flow.dayBlockedTitle
                            : !bookable
                            ? t.booking.flow.dayUnavailableTitle
                            : formatDateLocalized(cell.isoDate, language)
                        }
                        className={`h-11 rounded-xl text-xs sm:text-sm font-bold tabular-nums transition-colors flex flex-col items-center justify-center ${
                          isSelected
                            ? 'bg-[#FF5A5F] text-white shadow-sm cursor-pointer'
                            : !bookable
                            ? 'bg-slate-100/80 text-slate-300 cursor-not-allowed'
                            : isToday
                            ? 'bg-[#FFF8F3] text-[#0F172A] border-2 border-[#0F172A] hover:border-[#FF5A5F] cursor-pointer'
                            : 'bg-[#FFF8F3] text-[#0F172A] border border-slate-200/80 hover:border-[#FF5A5F] cursor-pointer'
                        }`}
                      >
                        <span>{cell.dayNumber}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-[#FFF8F3] border border-slate-300 inline-block" />
                    {t.booking.flow.legendAvailable}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-[#FF5A5F] inline-block" />
                    {t.booking.flow.legendSelected}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-slate-200 inline-block" />
                    {t.booking.flow.legendClosed}
                  </span>
                </div>
              </div>

              {/* STEP 3: Available Time Slots */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-extrabold text-[#0F172A] flex items-center gap-2">
                    <Clock className="w-5 h-5 text-[#FF5A5F]" />
                    <span>{t.booking.flow.step3Title}</span>
                  </h3>
                  {selectedDate && (
                    <span className="text-xs font-semibold text-slate-500">
                      {formatDateLocalized(selectedDate, language)}
                    </span>
                  )}
                </div>

                {selectedServices.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-[#FFF8F3] text-xs text-slate-600 text-center">
                    {t.booking.flow.selectServiceFirst}
                  </div>
                ) : !selectedDate ? (
                  <div className="p-4 rounded-2xl bg-[#FFF8F3] text-xs text-slate-600 text-center">
                    {t.booking.flow.selectDateFirst}
                  </div>
                ) : availableSlots.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 text-center space-y-1">
                    <div className="font-bold">{t.booking.flow.noSlotsTitle}</div>
                    <div>
                      {t.booking.flow.noSlotsBody(
                        formatDurationLocalized(totalDurationMin, language)
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                      {availableSlots.map((slot) => {
                        const isPicked = selectedTime === slot;
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => {
                              setSelectedTime(slot);
                              setFormError('');
                            }}
                            className={`min-h-[46px] rounded-xl text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                              isPicked
                                ? 'bg-[#0F172A] text-white shadow-sm'
                                : 'bg-[#FFF8F3] text-[#0F172A] border border-slate-200 hover:border-[#FF5A5F]'
                            }`}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {t.booking.flow.slotsHint(
                        formatDurationLocalized(totalDurationMin, language)
                      )}
                    </p>
                  </div>
                )}
              </div>

              {/* STEP 4: Customer Information */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
                <h3 className="text-lg font-extrabold text-[#0F172A] flex items-center gap-2">
                  <User className="w-5 h-5 text-[#FF5A5F]" />
                  <span>{t.booking.flow.step4Title}</span>
                </h3>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="customer-name" className="text-xs font-bold text-slate-700">
                      {t.booking.flow.nameLabel} <span className="text-[#FF5A5F]">*</span>
                    </label>
                    <input
                      id="customer-name"
                      type="text"
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        setFormError('');
                      }}
                      placeholder={t.booking.flow.namePlaceholder}
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5A5F]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="customer-phone" className="text-xs font-bold text-slate-700">
                      {t.booking.flow.phoneLabel} <span className="text-[#FF5A5F]">*</span>
                    </label>
                    <input
                      id="customer-phone"
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                        setFormError('');
                      }}
                      placeholder={t.booking.flow.phonePlaceholder}
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#FF5A5F]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="customer-ig" className="text-xs font-bold text-slate-700">
                      {t.booking.flow.instagramLabel}
                    </label>
                    <input
                      id="customer-ig"
                      type="text"
                      value={customerInstagram}
                      onChange={(e) => setCustomerInstagram(e.target.value)}
                      placeholder={t.booking.flow.instagramPlaceholder}
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5A5F]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: STEP 5 — Complete Booking Summary */}
            <div className="lg:col-span-5 lg:sticky lg:top-20">
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <h3 className="text-lg font-extrabold text-[#0F172A]">
                    {t.booking.flow.step5Title}
                  </h3>
                  <Sparkles className="w-4 h-4 text-[#FF5A5F]" />
                </div>

                <div className="space-y-3 text-sm">
                  <div>
                    <div className="text-xs font-bold text-slate-400 mb-1.5">
                      {t.booking.flow.servicesSummaryLabel}
                    </div>
                    {selectedServices.length === 0 ? (
                      <div className="text-xs text-slate-400">
                        {t.booking.flow.noServicesPicked}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {selectedServices.map((srv) => (
                          <div key={srv.id} className="flex justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#0F172A]">
                              {srv.name} ({srv.durationMin} {t.booking.flow.minuteAbbr})
                            </span>
                            <span className="font-bold text-[#0F172A] tabular-nums shrink-0">
                              {formatAMD(srv.priceAMD)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">{t.booking.flow.dateLabel}</span>
                      <span className="font-bold text-[#0F172A]">
                        {selectedDate
                          ? formatDateLocalized(selectedDate, language)
                          : t.booking.flow.notSelected}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">{t.booking.flow.timeLabel}</span>
                      <span className="font-bold text-[#0F172A] tabular-nums">
                        {selectedTime || t.booking.flow.notSelected}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">{t.booking.flow.nameLabel}</span>
                      <span className="font-bold text-[#0F172A]">
                        {customerName.trim() || '—'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">{t.booking.flow.phoneLabel}</span>
                      <span className="font-bold text-[#0F172A] tabular-nums">
                        {customerPhone.trim() || '—'}
                      </span>
                    </div>
                    {customerInstagram.trim() && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Instagram</span>
                        <span className="font-bold text-[#0F172A]">
                          {customerInstagram.trim()}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-slate-500">
                        {t.booking.flow.totalDurationLabel}
                      </div>
                      <div className="text-sm font-bold text-[#0F172A] tabular-nums">
                        {totalDurationMin > 0
                          ? formatDurationLocalized(totalDurationMin, language)
                          : t.booking.flow.zeroMinutes}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-500">
                        {t.booking.flow.totalPriceLabel}
                      </div>
                      <div className="text-xl font-extrabold text-[#FF5A5F] tabular-nums">
                        {formatAMD(totalPriceAMD)}
                      </div>
                    </div>
                  </div>
                </div>

                {formError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[50px] py-3.5 px-5 rounded-xl bg-[#FF5A5F] hover:bg-[#E14A4F] disabled:opacity-60 text-white font-bold text-sm sm:text-base transition-colors shadow-sm cursor-pointer"
                >
                  {isSubmitting ? t.booking.flow.submitting : t.booking.flow.confirmBooking}
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>

      {/* QUIET FOOTER */}
      <footer className="bg-[#0F172A] text-slate-400 py-8 px-4 border-t border-white/10">
        <div className="max-w-[1160px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <span className="font-bold text-white">{profile.name}</span>
            <span>·</span>
            <span>@{cleanInstagramHandle}</span>
            <span>·</span>
            <span>{profile.studioAddress}</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-slate-500">{t.booking.footer.tagline}</span>
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-300 transition-colors cursor-pointer py-1"
            >
              <Lock className="w-3 h-3" />
              <span>{t.booking.footer.adminLogin}</span>
            </button>
          </div>
        </div>
      </footer>
    </main>
  );
};
