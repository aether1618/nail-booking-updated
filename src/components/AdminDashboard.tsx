import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellRing,
  Calendar,
  Check,
  Clock,
  Lock,
  Plus,
  Scissors,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  Appointment,
  ArtistProfile,
  NailService,
  ScheduleSettings,
} from '../types/booking';
import {
  formatAMD,
  formatDateLocalized,
  formatDurationLocalized,
  getWeekdayLong,
  getYerevanNow,
  isAppointmentPast,
  timeToMinutes,
} from '../utils/yerevanTime';

type AdminTab = 'appointments' | 'services' | 'schedule' | 'profile';
type AppointmentFilter = 'all' | 'upcoming' | 'past' | 'cancelled';

interface AdminDashboardProps {
  profile: ArtistProfile;
  services: NailService[];
  schedule: ScheduleSettings;
  appointments: Appointment[];
  firestorePermissionError?: boolean;
  ownerPushEnabled?: boolean;
  liveNewAppointmentAlert?: Appointment | null;
  onDismissLiveAlert?: () => void;
  onEnableOwnerPush: () => Promise<{ ok: boolean; error?: string }>;
  onSaveProfile: (profile: ArtistProfile) => Promise<void> | void;
  onAddService: (service: { name: string; priceAMD: number; durationMin: number }) => Promise<void>;
  onUpdateService: (
    serviceId: string,
    patch: { name: string; priceAMD: number; durationMin: number }
  ) => Promise<void>;
  onDeleteService: (serviceId: string) => Promise<void>;
  onSaveSchedule: (schedule: ScheduleSettings) => Promise<void> | void;
  onCancelAppointment: (appointmentId: string) => Promise<void> | void;
  onConfirmAppointment: (appointmentId: string) => Promise<{ error?: string }> | { error?: string };
  onDeleteAppointment: (appointmentId: string) => Promise<void> | void;
  onLogout: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  profile,
  services,
  schedule,
  appointments,
  firestorePermissionError = false,
  ownerPushEnabled = false,
  liveNewAppointmentAlert = null,
  onDismissLiveAlert,
  onEnableOwnerPush,
  onSaveProfile,
  onAddService,
  onUpdateService,
  onDeleteService,
  onSaveSchedule,
  onCancelAppointment,
  onConfirmAppointment,
  onDeleteAppointment,
  onLogout,
}) => {
  const { language, t } = useLanguage();
  const { todayISO } = getYerevanNow();
  const [activeTab, setActiveTab] = useState<AdminTab>('appointments');

  // Push notification setup state
  const [enablingPush, setEnablingPush] = useState(false);
  const [pushSuccessMsg, setPushSuccessMsg] = useState('');
  const [pushErrorMsg, setPushErrorMsg] = useState('');

  // Appointments state
  const [aptFilter, setAptFilter] = useState<AppointmentFilter>('all');
  const [aptActionError, setAptActionError] = useState('');

  // Services form state
  const [srvFormOpen, setSrvFormOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [srvName, setSrvName] = useState('');
  const [srvPrice, setSrvPrice] = useState(5000);
  const [srvDuration, setSrvDuration] = useState(60);
  const [srvError, setSrvError] = useState('');
  const [savingService, setSavingService] = useState(false);

  // Schedule state
  const [newTimeSlot, setNewTimeSlot] = useState('14:00');
  const [slotError, setSlotError] = useState('');
  const [blockDateInput, setBlockDateInput] = useState('');
  const [blockError, setBlockError] = useState('');
  const [scheduleError, setScheduleError] = useState('');

  // Profile state
  const [profileForm, setProfileForm] = useState<ArtistProfile>(profile);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setProfileForm(profile);
  }, [profile]);

  const stats = useMemo(() => {
    const confirmedUpcoming = appointments.filter(
      (a) => a.status === 'confirmed' && !isAppointmentPast(a)
    ).length;
    const confirmedAll = appointments.filter((a) => a.status === 'confirmed').length;
    const cancelledAll = appointments.filter((a) => a.status === 'cancelled').length;
    return { confirmedUpcoming, confirmedAll, cancelledAll };
  }, [appointments]);

  const filteredAppointments = useMemo(() => {
    return appointments
      .filter((a) => {
        if (aptFilter === 'upcoming') return a.status === 'confirmed' && !isAppointmentPast(a);
        if (aptFilter === 'past') return a.status === 'confirmed' && isAppointmentPast(a);
        if (aptFilter === 'cancelled') return a.status === 'cancelled';
        return true;
      })
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [appointments, aptFilter]);

  // Service Handlers
  const openCreateService = () => {
    setEditingServiceId(null);
    setSrvName('');
    setSrvPrice(5000);
    setSrvDuration(60);
    setSrvError('');
    setSrvFormOpen(true);
  };

  const openEditService = (srv: NailService) => {
    setEditingServiceId(srv.id);
    setSrvName(srv.name);
    setSrvPrice(srv.priceAMD);
    setSrvDuration(srv.durationMin);
    setSrvError('');
    setSrvFormOpen(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingService) return;
    setSrvError('');
    if (srvName.trim().length < 2) {
      setSrvError(t.admin.servicesTab.validationName);
      return;
    }
    if (srvPrice < 0 || Number.isNaN(srvPrice)) {
      setSrvError(t.admin.servicesTab.validationPrice);
      return;
    }
    if (srvDuration < 10 || srvDuration > 480) {
      setSrvError(t.admin.servicesTab.validationDuration);
      return;
    }

    setSavingService(true);
    try {
      const payload = {
        name: srvName.trim(),
        priceAMD: Number(srvPrice),
        durationMin: Number(srvDuration),
      };
      if (editingServiceId) {
        await onUpdateService(editingServiceId, payload);
      } else {
        await onAddService(payload);
      }
      setSrvFormOpen(false);
    } catch (err) {
      setSrvError(err instanceof Error ? err.message : t.admin.servicesTab.saveError);
    } finally {
      setSavingService(false);
    }
  };

  const handleDeleteService = async (serviceId: string) => {
    setSrvError('');
    try {
      await onDeleteService(serviceId);
    } catch (err) {
      setSrvError(err instanceof Error ? err.message : t.admin.servicesTab.deleteError);
    }
  };

  // Schedule Handlers
  const persistSchedule = async (nextSchedule: ScheduleSettings) => {
    setScheduleError('');
    try {
      await onSaveSchedule(nextSchedule);
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : t.admin.scheduleTab.saveError);
    }
  };

  const handleAddTimeSlot = async () => {
    setSlotError('');
    if (!/^\d{2}:\d{2}$/.test(newTimeSlot)) {
      setSlotError(t.admin.scheduleTab.slotInvalid);
      return;
    }
    if (schedule.timeSlots.includes(newTimeSlot)) {
      setSlotError(t.admin.scheduleTab.slotDuplicate);
      return;
    }
    const nextSlots = [...schedule.timeSlots, newTimeSlot].sort(
      (a, b) => timeToMinutes(a) - timeToMinutes(b)
    );
    await persistSchedule({ ...schedule, timeSlots: nextSlots });
  };

  const handleRemoveTimeSlot = async (slot: string) => {
    await persistSchedule({
      ...schedule,
      timeSlots: schedule.timeSlots.filter((item) => item !== slot),
    });
  };

  const handleBlockDate = async () => {
    setBlockError('');
    if (!blockDateInput) {
      setBlockError(t.admin.scheduleTab.blockPickDate);
      return;
    }
    if (blockDateInput < todayISO) {
      setBlockError(t.admin.scheduleTab.blockPastDate);
      return;
    }
    if (schedule.blockedDates.includes(blockDateInput)) {
      setBlockError(t.admin.scheduleTab.blockDuplicate);
      return;
    }
    await persistSchedule({
      ...schedule,
      blockedDates: [...schedule.blockedDates, blockDateInput].sort(),
    });
    setBlockDateInput('');
  };

  const handleReopenDate = async (isoDate: string) => {
    await persistSchedule({
      ...schedule,
      blockedDates: schedule.blockedDates.filter((d) => d !== isoDate),
    });
  };

  // Profile Handlers (resize photo so it stays compact inside Firestore document limits)
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const maxSide = 320;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.78);
          setProfileForm((prev) => ({ ...prev, photoUrl: compressed }));
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setProfileError('');
    setProfileSaved(false);
    setSavingProfile(true);
    try {
      await onSaveProfile({
        ...profileForm,
        name: profileForm.name.trim() || 'Anahit',
        instagram: profileForm.instagram.trim() || '@anahit.nails',
        studioAddress: profileForm.studioAddress.trim() || 'Երևան',
      });
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2500);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : t.admin.profileTab.saveError);
    } finally {
      setSavingProfile(false);
    }
  };

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'appointments', label: t.admin.tabs.appointments, icon: <Calendar className="w-4 h-4" /> },
    { id: 'services', label: t.admin.tabs.services, icon: <Scissors className="w-4 h-4" /> },
    { id: 'schedule', label: t.admin.tabs.schedule, icon: <Clock className="w-4 h-4" /> },
    { id: 'profile', label: t.admin.tabs.profile, icon: <User className="w-4 h-4" /> },
  ];

  return (
    <main className="min-h-[calc(100vh-56px)] bg-[#FFF8F3] py-6 sm:py-10 px-4">
      <div className="max-w-[1160px] mx-auto space-y-6">
        {/* Admin Top Summary Bar */}
        <div className="bg-[#0F172A] text-white rounded-3xl p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FACC15]">
              <Lock className="w-3.5 h-3.5" />
              <span>
                {t.admin.badgePrefix} {profile.name}
              </span>
            </div>
            <h1 className="text-2xl font-extrabold">{t.admin.heading}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FF5A5F] hover:bg-[#E14A4F] text-xs font-bold text-white cursor-pointer"
            >
              {t.admin.logout}
            </button>
          </div>
        </div>

        {/* Owner Notification Setup & Live Alert Banner */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                ownerPushEnabled
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-[#FDF2EC] text-[#FF5A5F]'
              }`}
            >
              {ownerPushEnabled ? (
                <BellRing className="w-5 h-5" />
              ) : (
                <Bell className="w-5 h-5" />
              )}
            </div>
            <div className="space-y-0.5">
              <div className="text-sm font-extrabold text-[#0F172A]">
                {t.admin.notifications.title}
              </div>
              <p className="text-xs text-slate-600">
                {ownerPushEnabled
                  ? t.admin.notifications.enabledDescription
                  : t.admin.notifications.disabledDescription}
              </p>
              {pushSuccessMsg && (
                <p className="text-xs font-bold text-emerald-700 pt-1">{pushSuccessMsg}</p>
              )}
              {pushErrorMsg && (
                <p className="text-xs font-bold text-rose-600 pt-1">{pushErrorMsg}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={enablingPush}
            onClick={async () => {
              if (enablingPush) return;
              setEnablingPush(true);
              setPushErrorMsg('');
              setPushSuccessMsg('');
              try {
                const res = await onEnableOwnerPush();
                if (res.ok) {
                  setPushSuccessMsg(t.admin.notifications.successMsg);
                } else if (res.error) {
                  setPushErrorMsg(res.error);
                }
              } finally {
                setEnablingPush(false);
              }
            }}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer ${
              ownerPushEnabled
                ? 'bg-[#0F172A] hover:bg-slate-800 text-white'
                : 'bg-[#FF5A5F] hover:bg-[#E14A4F] text-white shadow-sm'
            } disabled:opacity-60`}
          >
            <Bell className="w-4 h-4" />
            <span>
              {enablingPush ? t.admin.notifications.enabling : t.admin.notifications.enableBtn}
            </span>
          </button>
        </div>

        {/* Real-time New Booking In-App Alert */}
        {liveNewAppointmentAlert && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <BellRing className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <span className="font-extrabold">
                  {t.admin.notifications.liveAlertPrefix} {liveNewAppointmentAlert.customerName}
                </span>{' '}
                <span className="text-emerald-800 tabular-nums">
                  ({formatDateLocalized(liveNewAppointmentAlert.date, language)} ·{' '}
                  {liveNewAppointmentAlert.time})
                </span>
              </div>
            </div>
            {onDismissLiveAlert && (
              <button
                type="button"
                onClick={onDismissLiveAlert}
                aria-label={t.admin.notifications.dismissAlertAria}
                className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Firestore Rules Permission Warning */}
        {firestorePermissionError && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-3 leading-relaxed">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">{t.admin.permissionWarning.title}</div>
              <p>
                {t.admin.permissionWarning.body1}
                <span className="font-semibold">Firestore Database → Rules</span>
                {t.admin.permissionWarning.body2}
                <span className="font-semibold">firestore.rules</span>
                {t.admin.permissionWarning.body3}
              </p>
            </div>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4">
            <div className="text-[11px] sm:text-xs text-slate-500">{t.admin.kpi.upcoming}</div>
            <div className="text-2xl font-extrabold text-[#0F172A] tabular-nums mt-1">
              {stats.confirmedUpcoming}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4">
            <div className="text-[11px] sm:text-xs text-slate-500">{t.admin.kpi.confirmed}</div>
            <div className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
              {stats.confirmedAll}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4">
            <div className="text-[11px] sm:text-xs text-slate-500">{t.admin.kpi.cancelled}</div>
            <div className="text-2xl font-extrabold text-rose-600 tabular-nums mt-1">
              {stats.cancelledAll}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:border-[#FF5A5F]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: APPOINTMENTS */}
        {activeTab === 'appointments' && (
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#0F172A]">
                  {t.admin.appointmentsTab.heading}
                </h2>
                <p className="text-xs text-slate-500">{t.admin.appointmentsTab.subtitle}</p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
                {[
                  { id: 'all' as const, label: t.admin.appointmentsTab.filters.all },
                  { id: 'upcoming' as const, label: t.admin.appointmentsTab.filters.upcoming },
                  { id: 'past' as const, label: t.admin.appointmentsTab.filters.past },
                  { id: 'cancelled' as const, label: t.admin.appointmentsTab.filters.cancelled },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setAptFilter(f.id);
                      setAptActionError('');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      aptFilter === f.id ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {aptActionError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{aptActionError}</span>
              </div>
            )}

            {filteredAppointments.length === 0 ? (
              <div className="py-12 text-center text-sm font-medium text-slate-500">
                {t.admin.appointmentsTab.empty}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredAppointments.map((apt) => {
                  const past = isAppointmentPast(apt);
                  const isCancelled = apt.status === 'cancelled';
                  return (
                    <div
                      key={apt.id}
                      className={`p-4 sm:p-5 rounded-2xl border transition-colors ${
                        isCancelled
                          ? 'bg-rose-50/40 border-rose-200/80'
                          : past
                          ? 'bg-slate-50 border-slate-200'
                          : 'bg-[#FFF8F3] border-slate-200/90'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num text-xs font-bold text-slate-500">
                              {apt.referenceCode}
                            </span>
                            <span className="font-extrabold text-sm sm:text-base text-[#0F172A]">
                              {apt.customerName}
                            </span>
                            <span
                              className={`text-xs font-bold ${
                                isCancelled
                                  ? 'text-rose-600'
                                  : past
                                  ? 'text-slate-500'
                                  : 'text-emerald-700'
                              }`}
                            >
                              ·{' '}
                              {isCancelled
                                ? t.admin.appointmentsTab.statusCancelled
                                : past
                                ? t.admin.appointmentsTab.statusPast
                                : t.admin.appointmentsTab.statusConfirmed}
                            </span>
                          </div>

                          <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                            <span className="font-bold text-[#0F172A]">
                              {formatDateLocalized(apt.date, language)} · {apt.time}
                            </span>
                            <span>·</span>
                            <span>{formatDurationLocalized(apt.totalDurationMin, language)}</span>
                            <span>·</span>
                            <span>{apt.customerPhone}</span>
                            {apt.customerInstagram && (
                              <>
                                <span>·</span>
                                <span>{apt.customerInstagram}</span>
                              </>
                            )}
                          </div>

                          <div className="text-xs text-slate-700 pt-1">
                            {apt.services.map((s) => s.name).join(', ')}
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                          <div className="text-base font-extrabold text-[#FF5A5F] tabular-nums">
                            {formatAMD(apt.totalPriceAMD)}
                          </div>

                          <div className="flex items-center gap-2">
                            {!isCancelled ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  setAptActionError('');
                                  try {
                                    await onCancelAppointment(apt.id);
                                  } catch {
                                    setAptActionError(t.admin.appointmentsTab.cancelError);
                                  }
                                }}
                                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                              >
                                {t.admin.appointmentsTab.cancelBtn}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await onConfirmAppointment(apt.id);
                                  if (res.error) setAptActionError(res.error);
                                  else setAptActionError('');
                                }}
                                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#0F172A] text-[#0F172A] text-xs font-bold cursor-pointer"
                              >
                                {t.admin.appointmentsTab.confirmBtn}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={async () => {
                                setAptActionError('');
                                try {
                                  await onDeleteAppointment(apt.id);
                                } catch {
                                  setAptActionError(t.admin.appointmentsTab.deleteError);
                                }
                              }}
                              aria-label={t.admin.appointmentsTab.deleteAria(apt.customerName)}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SERVICES */}
        {activeTab === 'services' && (
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#0F172A]">
                  {t.admin.servicesTab.heading}
                </h2>
                <p className="text-xs text-slate-500">{t.admin.servicesTab.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={openCreateService}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FF5A5F] hover:bg-[#E14A4F] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start"
              >
                <Plus className="w-4 h-4" />
                <span>{t.admin.servicesTab.addBtn}</span>
              </button>
            </div>

            {srvFormOpen && (
              <form
                onSubmit={handleSaveService}
                className="p-5 rounded-2xl bg-[#FFF8F3] border border-slate-200 space-y-4"
              >
                <div className="text-sm font-bold text-[#0F172A]">
                  {editingServiceId
                    ? t.admin.servicesTab.editTitle
                    : t.admin.servicesTab.createTitle}
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="space-y-1 sm:col-span-1">
                    <label className="text-[11px] font-bold text-slate-600">
                      {t.admin.servicesTab.nameLabel}
                    </label>
                    <input
                      type="text"
                      value={srvName}
                      onChange={(e) => setSrvName(e.target.value)}
                      placeholder={t.admin.servicesTab.namePlaceholder}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-600">
                      {t.admin.servicesTab.priceLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={srvPrice}
                      onChange={(e) => setSrvPrice(Number(e.target.value))}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-600">
                      {t.admin.servicesTab.durationLabel}
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={480}
                      step={5}
                      value={srvDuration}
                      onChange={(e) => setSrvDuration(Number(e.target.value))}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
                    />
                  </div>
                </div>

                {srvError && <div className="text-xs font-semibold text-rose-600">{srvError}</div>}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSrvFormOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-white cursor-pointer"
                  >
                    {t.admin.servicesTab.cancelBtn}
                  </button>
                  <button
                    type="submit"
                    disabled={savingService}
                    className="px-5 py-2 rounded-xl bg-[#0F172A] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                  >
                    {savingService ? t.admin.servicesTab.savingBtn : t.admin.servicesTab.saveBtn}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {services.map((srv) => (
                <div
                  key={srv.id}
                  className="p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-sm text-[#0F172A]">{srv.name}</div>
                    <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                      {srv.durationMin} {t.admin.servicesTab.minutesLabel} ·{' '}
                      {formatAMD(srv.priceAMD)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditService(srv)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0F172A] cursor-pointer"
                    >
                      {t.admin.servicesTab.editBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteService(srv.id)}
                      aria-label={t.admin.servicesTab.deleteAria(srv.name)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: WORKING SCHEDULE & BLOCKED DATES */}
        {activeTab === 'schedule' && (
          <div className="space-y-6">
            {scheduleError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{scheduleError}</span>
              </div>
            )}

            {/* Working Days & Hours */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#0F172A]">
                  {t.admin.scheduleTab.daysHeading}
                </h2>
                <p className="text-xs text-slate-500">{t.admin.scheduleTab.daysSubtitle}</p>
              </div>

              <div className="space-y-2.5">
                {schedule.workingDays.map((day) => (
                  <div
                    key={day.dayIndex}
                    className="p-3.5 rounded-2xl bg-[#FFF8F3] border border-slate-200/80 flex flex-wrap items-center justify-between gap-3"
                  >
                    <label className="flex items-center gap-3 min-w-[160px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={day.isOpen}
                        onChange={(e) => {
                          const nextDays = schedule.workingDays.map((d) =>
                            d.dayIndex === day.dayIndex ? { ...d, isOpen: e.target.checked } : d
                          );
                          persistSchedule({ ...schedule, workingDays: nextDays });
                        }}
                        className="w-4 h-4 accent-[#FF5A5F]"
                      />
                      <span className="text-sm font-bold text-[#0F172A]">
                        {getWeekdayLong(day.dayIndex, language) || day.label}
                      </span>
                    </label>

                    {day.isOpen ? (
                      <div className="flex items-center gap-2 text-xs tabular-nums">
                        <input
                          type="time"
                          value={day.start}
                          onChange={(e) => {
                            const nextDays = schedule.workingDays.map((d) =>
                              d.dayIndex === day.dayIndex ? { ...d, start: e.target.value } : d
                            );
                            persistSchedule({ ...schedule, workingDays: nextDays });
                          }}
                          className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
                        />
                        <span className="text-slate-400">—</span>
                        <input
                          type="time"
                          value={day.end}
                          onChange={(e) => {
                            const nextDays = schedule.workingDays.map((d) =>
                              d.dayIndex === day.dayIndex ? { ...d, end: e.target.value } : d
                            );
                            persistSchedule({ ...schedule, workingDays: nextDays });
                          }}
                          className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
                        />
                      </div>
                    ) : (
                      <span className="text-xs font-semibold text-slate-400">
                        {t.admin.scheduleTab.closedDay}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Available Start Times */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#0F172A]">
                  {t.admin.scheduleTab.slotsHeading}
                </h2>
                <p className="text-xs text-slate-500">{t.admin.scheduleTab.slotsSubtitle}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                {schedule.timeSlots.map((slot) => (
                  <div
                    key={slot}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FFF8F3] border border-slate-200 text-xs font-bold text-[#0F172A] tabular-nums"
                  >
                    <span>{slot}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTimeSlot(slot)}
                      aria-label={t.admin.scheduleTab.removeSlotAria(slot)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <input
                  type="time"
                  value={newTimeSlot}
                  onChange={(e) => {
                    setNewTimeSlot(e.target.value);
                    setSlotError('');
                  }}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold tabular-nums"
                />
                <button
                  type="button"
                  onClick={handleAddTimeSlot}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t.admin.scheduleTab.addSlotBtn}</span>
                </button>
              </div>
              {slotError && <div className="text-xs font-semibold text-rose-600">{slotError}</div>}
            </div>

            {/* Block Specific Dates */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#0F172A]">
                  {t.admin.scheduleTab.blockedHeading}
                </h2>
                <p className="text-xs text-slate-500">{t.admin.scheduleTab.blockedSubtitle}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  min={todayISO}
                  value={blockDateInput}
                  onChange={(e) => {
                    setBlockDateInput(e.target.value);
                    setBlockError('');
                  }}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold tabular-nums"
                />
                <button
                  type="button"
                  onClick={handleBlockDate}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FF5A5F] hover:bg-[#E14A4F] text-white text-xs font-bold cursor-pointer"
                >
                  {t.admin.scheduleTab.blockDateBtn}
                </button>
              </div>
              {blockError && <div className="text-xs font-semibold text-rose-600">{blockError}</div>}

              {schedule.blockedDates.length === 0 ? (
                <div className="text-xs text-slate-400">{t.admin.scheduleTab.noBlockedDates}</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {schedule.blockedDates.map((d) => (
                    <div
                      key={d}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800"
                    >
                      <span>{formatDateLocalized(d, language)}</span>
                      <button
                        type="button"
                        onClick={() => handleReopenDate(d)}
                        className="underline hover:text-rose-950 cursor-pointer"
                      >
                        {t.admin.scheduleTab.reopenBtn}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: BUSINESS PROFILE */}
        {activeTab === 'profile' && (
          <form
            onSubmit={handleProfileSave}
            className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-[#0F172A]">
                  {t.admin.profileTab.heading}
                </h2>
                <p className="text-xs text-slate-500">{t.admin.profileTab.subtitle}</p>
              </div>
              {profileSaved && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                  <Check className="w-4 h-4" />
                  {t.admin.profileTab.savedBadge}
                </span>
              )}
            </div>

            {/* Profile Photo Editor */}
            <div className="p-4 rounded-2xl bg-[#FFF8F3] border border-slate-200/80 flex flex-col sm:flex-row sm:items-center gap-4">
              {profileForm.photoUrl ? (
                <img
                  src={profileForm.photoUrl}
                  alt={t.admin.profileTab.photoAlt}
                  className="w-20 h-20 rounded-2xl object-cover shrink-0"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-[#FF5A5F] text-white font-extrabold text-2xl flex items-center justify-center shrink-0">
                  {profileForm.name.trim()[0]?.toUpperCase() || 'A'}
                </div>
              )}
              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t.admin.profileTab.uploadPhoto}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {profileForm.photoUrl && (
                    <button
                      type="button"
                      onClick={() => setProfileForm((prev) => ({ ...prev, photoUrl: '' }))}
                      className="min-h-[38px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-rose-600 cursor-pointer"
                    >
                      {t.admin.profileTab.removePhoto}
                    </button>
                  )}
                </div>
                <input
                  type="url"
                  value={profileForm.photoUrl.startsWith('data:') ? '' : profileForm.photoUrl}
                  onChange={(e) => setProfileForm((prev) => ({ ...prev, photoUrl: e.target.value }))}
                  placeholder={t.admin.profileTab.photoUrlPlaceholder}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  {t.admin.profileTab.nameLabel}
                </label>
                <input
                  type="text"
                  value={profileForm.name}
                  onChange={(e) => setProfileForm((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  {t.admin.profileTab.instagramLabel}
                </label>
                <input
                  type="text"
                  value={profileForm.instagram}
                  onChange={(e) =>
                    setProfileForm((prev) => ({ ...prev, instagram: e.target.value }))
                  }
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  {t.admin.profileTab.addressLabel}
                </label>
                <input
                  type="text"
                  value={profileForm.studioAddress}
                  onChange={(e) =>
                    setProfileForm((prev) => ({ ...prev, studioAddress: e.target.value }))
                  }
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  {t.admin.profileTab.contactLabel}
                </label>
                <input
                  type="text"
                  value={profileForm.contactInfo}
                  onChange={(e) =>
                    setProfileForm((prev) => ({ ...prev, contactInfo: e.target.value }))
                  }
                  placeholder={t.admin.profileTab.contactPlaceholder}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">
                {t.admin.profileTab.bioLabel}
              </label>
              <textarea
                rows={3}
                value={profileForm.bio}
                onChange={(e) => setProfileForm((prev) => ({ ...prev, bio: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            {profileError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{profileError}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#FF5A5F] hover:bg-[#E14A4F] disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer"
              >
                {savingProfile ? t.admin.profileTab.savingBtn : t.admin.profileTab.saveBtn}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
};
