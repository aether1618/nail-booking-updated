/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { AdminAuthGate } from './components/AdminAuthGate';
import { AdminDashboard } from './components/AdminDashboard';
import { ArtistHeader } from './components/ArtistHeader';
import { CustomerBookingPage } from './components/CustomerBookingPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { createInitialStudioState } from './data/initialData';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import { bookingRepository, isPermissionDeniedError } from './services/bookingRepository';
import { auth } from './services/firebase';
import {
  enableOwnerWebPushToken,
  getBrowserNotificationPermission,
  notifyOwnerNewAppointment,
  playGentleChime,
  showNativeNotification,
  subscribeForegroundPushMessages,
} from './services/notifications';
import {
  Appointment,
  ArtistProfile,
  CreateBookingInput,
  NailService,
  ScheduleSettings,
} from './types/booking';

function checkIsAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '');
  const hash = window.location.hash;
  return path === '/admin' || hash === '#/admin';
}

function AppContent() {
  const { language, t } = useLanguage();
  const languageRef = useRef(language);
  languageRef.current = language;
  const tRef = useRef(t);
  tRef.current = t;

  const initial = useMemo(() => createInitialStudioState(), []);
  const [profile, setProfile] = useState<ArtistProfile>(initial.profile);
  const [schedule, setSchedule] = useState<ScheduleSettings>(initial.schedule);
  const [services, setServices] = useState<NailService[]>([]);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [servicesLoaded, setServicesLoaded] = useState(false);
  const [slotsLoaded, setSlotsLoaded] = useState(false);
  const hadFirestoreServicesRef = useRef(false);

  const [publicConfirmedSlots, setPublicConfirmedSlots] = useState<Appointment[]>([]);
  const [adminAppointments, setAdminAppointments] = useState<Appointment[]>([]);
  const [adminAppointmentsLoaded, setAdminAppointmentsLoaded] = useState(false);

  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => checkIsAdminRoute());
  const [isAdminLoginModalOpen, setIsAdminLoginModalOpen] = useState(false);
  const [firestorePermissionError, setFirestorePermissionError] = useState(false);
  const [ownerPushEnabled, setOwnerPushEnabled] = useState(false);
  const [liveNewAppointmentAlert, setLiveNewAppointmentAlert] = useState<Appointment | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);

  const isAuthorizedAdmin = Boolean(authUser && !authUser.isAnonymous);

  // Sync /admin or #/admin route
  useEffect(() => {
    const syncRoute = () => setIsAdminRoute(checkIsAdminRoute());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  // Real-time Firebase Authentication state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Real-time public Firestore listeners (settings/profile, services, non-PII bookedSlots)
  useEffect(() => {
    bookingRepository.seedInitialServicesIfEmpty(false);

    const unsubSettings = bookingRepository.subscribeSettingsProfile(
      (payload) => {
        setProfile(payload.profile);
        setSchedule(payload.schedule);
        setSettingsLoaded(true);
      },
      (err) => {
        if (isPermissionDeniedError(err)) setFirestorePermissionError(true);
        setSettingsLoaded(true);
      }
    );

    const unsubServices = bookingRepository.subscribeServices(
      (list) => {
        if (list.length > 0) {
          hadFirestoreServicesRef.current = true;
        }
        setServices(list);
        setServicesLoaded(true);
      },
      (err) => {
        if (isPermissionDeniedError(err)) setFirestorePermissionError(true);
        setServicesLoaded(true);
      }
    );

    const unsubSlots = bookingRepository.subscribePublicConfirmedSlots(
      (slots) => {
        setPublicConfirmedSlots(slots);
        setSlotsLoaded(true);
      },
      (err) => {
        if (isPermissionDeniedError(err)) setFirestorePermissionError(true);
        setSlotsLoaded(true);
      }
    );

    return () => {
      unsubSettings();
      unsubServices();
      unsubSlots();
    };
  }, []);

  // Real-time private Admin listener & initial Firestore provisioning when authenticated
  useEffect(() => {
    if (!isAdminRoute || !authReady || !isAuthorizedAdmin) {
      setAdminAppointments([]);
      setAdminAppointmentsLoaded(false);
      setLiveNewAppointmentAlert(null);
      return;
    }

    bookingRepository.ensureSettingsProfileExists(profile, schedule).then((res) => {
      if (res.permissionDenied) {
        setFirestorePermissionError(true);
      }
    });
    bookingRepository.seedInitialServicesIfEmpty(true).then((status) => {
      if (status === 'permission_denied') {
        setFirestorePermissionError(true);
      }
    });
    bookingRepository.getOwnerNotificationStatus().then((status) => {
      setOwnerPushEnabled(status.enabled && getBrowserNotificationPermission() === 'granted');
    });

    const unsubAppointments = bookingRepository.subscribeAdminAppointments(
      (apts) => {
        setAdminAppointments(apts);
        setAdminAppointmentsLoaded(true);
        setFirestorePermissionError(false);
      },
      (err) => {
        if (isPermissionDeniedError(err)) setFirestorePermissionError(true);
        setAdminAppointmentsLoaded(true);
      },
      (added) => {
        if (added.length > 0) {
          setLiveNewAppointmentAlert(added[0]);
          added.forEach((apt) => {
            notifyOwnerNewAppointment(apt, languageRef.current);
          });
        }
      }
    );

    let unsubForegroundPush = () => {};
    let disposed = false;
    subscribeForegroundPushMessages((payload) => {
      const notifCopy = tRef.current.notifications;
      const title =
        payload.notification?.title || payload.data?.title || notifCopy.foregroundFallbackTitle;
      const body =
        payload.notification?.body || payload.data?.body || notifCopy.foregroundFallbackBody;
      playGentleChime();
      showNativeNotification(title, {
        body,
        tag: payload.data?.appointmentId || 'fcm-owner-alert',
      });
    }).then((unsub) => {
      if (disposed) {
        unsub();
      } else {
        unsubForegroundPush = unsub;
      }
    });

    return () => {
      disposed = true;
      unsubAppointments();
      unsubForegroundPush();
    };
  }, [isAdminRoute, authReady, isAuthorizedAdmin]);

  // If Firestore `services` hasn't been seeded yet before first admin login, keep default catalog visible to customers
  const activeServices = useMemo(() => {
    if (services.length > 0) return services;
    if (!hadFirestoreServicesRef.current && !isAuthorizedAdmin) {
      return initial.services;
    }
    return services;
  }, [services, isAuthorizedAdmin, initial.services]);

  const isLoadingPublic = !(settingsLoaded && servicesLoaded && slotsLoaded);
  const isLoadingAdmin = !adminAppointmentsLoaded;

  const navigateToCustomer = () => {
    if (window.location.pathname.replace(/\/+$/, '') === '/admin') {
      window.history.pushState({}, '', '/');
    }
    if (window.location.hash === '#/admin') {
      window.history.pushState({}, '', window.location.pathname || '/');
    }
    setIsAdminRoute(false);
    setIsAdminLoginModalOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToAdmin = () => {
    if (window.location.hash !== '#/admin' && window.location.pathname.replace(/\/+$/, '') !== '/admin') {
      window.history.pushState({}, '', '#/admin');
    }
    setIsAdminLoginModalOpen(false);
    setIsAdminRoute(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAdminLogin = () => {
    if (authReady && isAuthorizedAdmin) {
      navigateToAdmin();
    } else {
      setIsAdminLoginModalOpen(true);
    }
  };

  const handleSaveProfile = async (nextProfile: ArtistProfile) => {
    try {
      await bookingRepository.saveSettingsProfile(nextProfile, schedule);
      setProfile(nextProfile);
      setFirestorePermissionError(false);
    } catch (err) {
      if (isPermissionDeniedError(err)) setFirestorePermissionError(true);
      throw err;
    }
  };

  const handleSaveSchedule = async (nextSchedule: ScheduleSettings) => {
    try {
      await bookingRepository.saveSettingsProfile(profile, nextSchedule);
      setSchedule(nextSchedule);
      setFirestorePermissionError(false);
    } catch (err) {
      if (isPermissionDeniedError(err)) setFirestorePermissionError(true);
      throw err;
    }
  };

  const handleAddService = async (service: {
    name: string;
    priceAMD: number;
    durationMin: number;
  }) => {
    const nextOrder =
      services.length > 0 ? Math.max(...services.map((s, i) => s.order ?? i)) + 1 : 0;
    await bookingRepository.addService(service, nextOrder);
  };

  const handleUpdateService = async (
    serviceId: string,
    patch: { name: string; priceAMD: number; durationMin: number }
  ) => {
    await bookingRepository.updateService(serviceId, patch);
  };

  const handleDeleteService = async (serviceId: string) => {
    await bookingRepository.deleteService(serviceId);
  };

  const handleCreateBooking = async (input: CreateBookingInput) => {
    return bookingRepository.createBooking(input, activeServices, schedule);
  };

  const handleCancelAppointment = async (appointmentId: string) => {
    await bookingRepository.updateAppointmentStatus(appointmentId, 'cancelled');
  };

  const handleConfirmAppointment = async (appointmentId: string) => {
    const target = adminAppointments.find((a) => a.id === appointmentId);
    return bookingRepository.updateAppointmentStatus(
      appointmentId,
      'confirmed',
      target,
      schedule
    );
  };

  const handleDeleteAppointment = async (appointmentId: string) => {
    await bookingRepository.deleteAppointment(appointmentId);
  };

  const handleEnableOwnerPush = async (): Promise<{ ok: boolean; error?: string }> => {
    const res = await enableOwnerWebPushToken(languageRef.current);
    if (!res.ok || !res.token) {
      return { ok: false, error: res.error };
    }
    try {
      await bookingRepository.saveOwnerNotificationToken(res.token);
      setOwnerPushEnabled(true);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : tRef.current.repository.saveTokenGenericError,
      };
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setAdminAppointments([]);
    setLiveNewAppointmentAlert(null);
    navigateToCustomer();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF8F3]">
      <ArtistHeader
        profile={profile}
        isAdminRoute={isAdminRoute}
        onNavigateCustomer={navigateToCustomer}
      />

      {isAdminRoute ? (
        authReady && isAuthorizedAdmin ? (
          isLoadingAdmin ? (
            <main className="flex-1 flex items-center justify-center py-20 text-sm font-semibold text-slate-500">
              {t.loading.admin}
            </main>
          ) : (
            <AdminDashboard
              profile={profile}
              services={services}
              schedule={schedule}
              appointments={adminAppointments}
              firestorePermissionError={firestorePermissionError}
              ownerPushEnabled={ownerPushEnabled}
              liveNewAppointmentAlert={liveNewAppointmentAlert}
              onDismissLiveAlert={() => setLiveNewAppointmentAlert(null)}
              onEnableOwnerPush={handleEnableOwnerPush}
              onSaveProfile={handleSaveProfile}
              onAddService={handleAddService}
              onUpdateService={handleUpdateService}
              onDeleteService={handleDeleteService}
              onSaveSchedule={handleSaveSchedule}
              onCancelAppointment={handleCancelAppointment}
              onConfirmAppointment={handleConfirmAppointment}
              onDeleteAppointment={handleDeleteAppointment}
              onLogout={handleLogout}
            />
          )
        ) : (
          <AdminAuthGate
            authReady={authReady}
            authUser={authUser}
            isAuthorizedAdmin={isAuthorizedAdmin}
            onBackToBooking={navigateToCustomer}
          />
        )
      ) : isLoadingPublic ? (
        <main className="flex-1 flex items-center justify-center py-20 text-sm font-semibold text-slate-500">
          {t.loading.public}
        </main>
      ) : (
        <>
          <CustomerBookingPage
            profile={profile}
            services={activeServices}
            schedule={schedule}
            appointments={publicConfirmedSlots}
            onCreateBooking={handleCreateBooking}
            onOpenAdminLogin={handleOpenAdminLogin}
          />
          {isAdminLoginModalOpen && (
            <AdminAuthGate
              variant="modal"
              authReady={authReady}
              authUser={authUser}
              isAuthorizedAdmin={isAuthorizedAdmin}
              onBackToBooking={navigateToCustomer}
              onClose={() => setIsAdminLoginModalOpen(false)}
              onLoginSuccess={navigateToAdmin}
            />
          )}
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AppContent />
      </LanguageProvider>
    </ErrorBoundary>
  );
}
