import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { createInitialStudioState } from '../data/initialData';
import {
  Appointment,
  AppointmentStatus,
  ArtistProfile,
  CreateBookingInput,
  CreateBookingResult,
  NailService,
  ScheduleSettings,
} from '../types/booking';
import { calculateAvailableSlots } from '../utils/yerevanTime';
import { auth, db } from './firebase';

let seedAttemptedUnauthenticated = false;
let seedAttemptedAuthenticated = false;

export const FIRESTORE_PERMISSION_ERROR_MESSAGE =
  'Firestore-ի թույլտվությունները բավարար չեն։ Firebase Console-ում (aether-f14f1) հրապարակեք firestore.rules կանոնները։';

function timestampToISO(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function isPermissionDeniedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: string }).code;
  const msg = (error as { message?: string }).message || '';
  return (
    code === 'permission-denied' ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('Firestore-ի թույլտվությունները')
  );
}

function toUserFriendlyFirestoreError(error: unknown, fallbackMessage: string): Error {
  if (isPermissionDeniedError(error)) {
    return new Error(FIRESTORE_PERMISSION_ERROR_MESSAGE);
  }
  return new Error(fallbackMessage);
}

export interface ProfileSettingsPayload {
  profile: ArtistProfile;
  schedule: ScheduleSettings;
  existsInFirestore: boolean;
}

export const bookingRepository = {
  subscribeSettingsProfile(
    onData: (payload: ProfileSettingsPayload) => void,
    onError?: (err: unknown) => void
  ): Unsubscribe {
    const fallback = createInitialStudioState();
    const docRef = doc(db, 'settings', 'profile');
    return onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          onData({
            profile: (data.profile as ArtistProfile) || fallback.profile,
            schedule: (data.schedule as ScheduleSettings) || fallback.schedule,
            existsInFirestore: true,
          });
        } else {
          onData({
            profile: fallback.profile,
            schedule: fallback.schedule,
            existsInFirestore: false,
          });
        }
      },
      (error) => {
        if (onError) onError(error);
      }
    );
  },

  async ensureSettingsProfileExists(
    profile: ArtistProfile,
    schedule: ScheduleSettings
  ): Promise<{ ok: boolean; permissionDenied?: boolean }> {
    try {
      const snap = await getDoc(doc(db, 'settings', 'profile'));
      if (!snap.exists()) {
        await setDoc(doc(db, 'settings', 'profile'), {
          profile,
          schedule,
          updatedAt: serverTimestamp(),
        });
      }
      return { ok: true };
    } catch (error) {
      if (isPermissionDeniedError(error)) {
        return { ok: false, permissionDenied: true };
      }
      return { ok: false };
    }
  },

  async saveSettingsProfile(profile: ArtistProfile, schedule: ScheduleSettings): Promise<void> {
    try {
      await setDoc(doc(db, 'settings', 'profile'), {
        profile,
        schedule,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      throw toUserFriendlyFirestoreError(
        error,
        'Չհաջողվեց պահպանել տվյալները։ Ստուգեք կապը և փորձեք կրկին։'
      );
    }
  },

  async saveOwnerNotificationToken(token: string): Promise<void> {
    try {
      await setDoc(
        doc(db, 'settings', 'ownerNotification'),
        {
          token,
          fcmToken: token,
          enabled: true,
          ownerUid: auth.currentUser?.uid || null,
          ownerEmail: auth.currentUser?.email || null,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (error) {
      throw toUserFriendlyFirestoreError(
        error,
        'Չհաջողվեց պահպանել ծանուցումների կարգավորումը Firestore-ում։'
      );
    }
  },

  async getOwnerNotificationStatus(): Promise<{ enabled: boolean; hasToken: boolean }> {
    try {
      const snap = await getDoc(doc(db, 'settings', 'ownerNotification'));
      if (!snap.exists()) return { enabled: false, hasToken: false };
      const data = snap.data();
      const token = data.fcmToken || data.token;
      return {
        enabled: Boolean(data.enabled && token),
        hasToken: Boolean(token),
      };
    } catch {
      return { enabled: false, hasToken: false };
    }
  },

  subscribeServices(
    onData: (services: NailService[]) => void,
    onError?: (err: unknown) => void
  ): Unsubscribe {
    const q = query(collection(db, 'services'), orderBy('order', 'asc'), limit(50));
    return onSnapshot(
      q,
      (snap) => {
        const list: NailService[] = snap.docs.map((d, idx) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || ''),
            priceAMD: Number(data.priceAMD) || 0,
            durationMin: Number(data.durationMin) || 60,
            order: typeof data.order === 'number' ? data.order : idx,
          };
        });
        onData(list);
      },
      (error) => {
        if (onError) onError(error);
      }
    );
  },

  /**
   * Seeds the initial 5 services ONLY if the Firestore `services` collection is completely empty.
   * Uses deterministic document IDs so concurrent clients never create duplicate entries.
   */
  async seedInitialServicesIfEmpty(
    isAuthenticated: boolean
  ): Promise<'seeded' | 'already_exists' | 'permission_denied' | 'skipped' | 'error'> {
    if (isAuthenticated && seedAttemptedAuthenticated) return 'skipped';
    if (!isAuthenticated && seedAttemptedUnauthenticated) return 'skipped';

    if (isAuthenticated) seedAttemptedAuthenticated = true;
    else seedAttemptedUnauthenticated = true;

    try {
      const existingSnap = await getDocs(query(collection(db, 'services'), limit(1)));
      if (!existingSnap.empty) {
        return 'already_exists';
      }

      const initialServices = createInitialStudioState().services;
      const batch = writeBatch(db);
      initialServices.forEach((srv, index) => {
        batch.set(doc(db, 'services', srv.id), {
          name: srv.name,
          priceAMD: Math.round(srv.priceAMD),
          durationMin: Math.round(srv.durationMin),
          order: index,
          createdAt: serverTimestamp(),
        });
      });
      await batch.commit();
      return 'seeded';
    } catch (error) {
      if (isPermissionDeniedError(error)) {
        return 'permission_denied';
      }
      return 'error';
    }
  },

  async addService(
    service: { name: string; priceAMD: number; durationMin: number },
    order: number
  ): Promise<void> {
    try {
      await addDoc(collection(db, 'services'), {
        name: service.name.trim(),
        priceAMD: Math.round(Number(service.priceAMD)),
        durationMin: Math.round(Number(service.durationMin)),
        order: Math.round(order),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      throw toUserFriendlyFirestoreError(
        error,
        'Չհաջողվեց ավելացնել ծառայությունը։ Ստուգեք կապը և փորձեք կրկին։'
      );
    }
  },

  async updateService(
    serviceId: string,
    patch: { name: string; priceAMD: number; durationMin: number }
  ): Promise<void> {
    try {
      await updateDoc(doc(db, 'services', serviceId), {
        name: patch.name.trim(),
        priceAMD: Math.round(Number(patch.priceAMD)),
        durationMin: Math.round(Number(patch.durationMin)),
      });
    } catch (error) {
      throw toUserFriendlyFirestoreError(
        error,
        'Չհաջողվեց թարմացնել ծառայությունը։ Ստուգեք կապը և փորձեք կրկին։'
      );
    }
  },

  async deleteService(serviceId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'services', serviceId));
    } catch (error) {
      throw toUserFriendlyFirestoreError(
        error,
        'Չհաջողվեց ջնջել ծառայությունը։ Ստուգեք կապը և փորձեք կրկին։'
      );
    }
  },

  subscribePublicConfirmedSlots(
    onData: (slots: Appointment[]) => void,
    onError?: (err: unknown) => void
  ): Unsubscribe {
    const q = query(
      collection(db, 'bookedSlots'),
      where('status', '==', 'confirmed'),
      limit(200)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list: Appointment[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            referenceCode: '',
            customerName: '',
            customerPhone: '',
            services: [],
            totalPriceAMD: 0,
            totalDurationMin: Number(data.totalDurationMin) || 60,
            date: String(data.date || ''),
            time: String(data.time || ''),
            status: (data.status as AppointmentStatus) || 'confirmed',
            createdAt: timestampToISO(data.createdAt),
          };
        });
        onData(list);
      },
      (error) => {
        if (onError) onError(error);
      }
    );
  },

  subscribeAdminAppointments(
    onData: (appointments: Appointment[]) => void,
    onError?: (err: unknown) => void,
    onAddedAppointments?: (added: Appointment[]) => void
  ): Unsubscribe {
    const q = query(collection(db, 'appointments'), orderBy('createdAt', 'desc'), limit(200));
    let isInitialSnapshot = true;

    const mapDoc = (d: { id: string; data: () => Record<string, unknown> }): Appointment => {
      const data = d.data();
      return {
        id: d.id,
        referenceCode: String(data.referenceCode || ''),
        customerName: String(data.customerName || ''),
        customerPhone: String(data.customerPhone || ''),
        customerInstagram: data.customerInstagram ? String(data.customerInstagram) : undefined,
        services: Array.isArray(data.services) ? data.services : [],
        totalPriceAMD: Number(data.totalPriceAMD) || 0,
        totalDurationMin: Number(data.totalDurationMin) || 60,
        date: String(data.date || ''),
        time: String(data.time || ''),
        status: (data.status as AppointmentStatus) || 'confirmed',
        createdAt: timestampToISO(data.createdAt),
      };
    };

    return onSnapshot(
      q,
      (snap) => {
        const list: Appointment[] = snap.docs.map((d) => mapDoc(d));
        onData(list);

        if (!isInitialSnapshot && onAddedAppointments) {
          const added = snap
            .docChanges()
            .filter((change) => change.type === 'added')
            .map((change) => mapDoc(change.doc));
          if (added.length > 0) {
            onAddedAppointments(added);
          }
        }
        isInitialSnapshot = false;
      },
      (error) => {
        if (onError) onError(error);
      }
    );
  },

  async loadPublicConfirmedSlotsOnce(): Promise<Appointment[]> {
    try {
      const q = query(
        collection(db, 'bookedSlots'),
        where('status', '==', 'confirmed'),
        limit(200)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          referenceCode: '',
          customerName: '',
          customerPhone: '',
          services: [],
          totalPriceAMD: 0,
          totalDurationMin: Number(data.totalDurationMin) || 60,
          date: String(data.date || ''),
          time: String(data.time || ''),
          status: (data.status as AppointmentStatus) || 'confirmed',
          createdAt: timestampToISO(data.createdAt),
        };
      });
    } catch (error) {
      if (isPermissionDeniedError(error)) {
        return [];
      }
      throw toUserFriendlyFirestoreError(
        error,
        'Չհաջողվեց ստուգել ազատ ժամերը։ Փորձեք կրկին։'
      );
    }
  },

  async createBooking(
    input: CreateBookingInput,
    services: NailService[],
    schedule: ScheduleSettings
  ): Promise<CreateBookingResult> {
    const selectedServices = services.filter((s) => input.serviceIds.includes(s.id));
    if (selectedServices.length === 0) {
      return { ok: false, error: 'Խնդրում ենք ընտրել առնվազն մեկ ծառայություն։' };
    }

    const totalPriceAMD = Math.round(selectedServices.reduce((sum, s) => sum + s.priceAMD, 0));
    const totalDurationMin = Math.round(
      selectedServices.reduce((sum, s) => sum + s.durationMin, 0)
    );

    let liveSlots: Appointment[] = [];
    try {
      liveSlots = await this.loadPublicConfirmedSlotsOnce();
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Չհաջողվեց ստուգել ազատ ժամերը։ Խնդրում ենք փորձել կրկին։',
      };
    }

    const availableSlots = calculateAvailableSlots(
      input.date,
      totalDurationMin,
      schedule,
      liveSlots
    );

    if (!availableSlots.includes(input.time)) {
      return {
        ok: false,
        error:
          'Ընտրված ժամը այլևս հասանելի չէ կամ համընկնում է այլ գրանցման հետ։ Խնդրում ենք ընտրել մեկ այլ ազատ ժամ։',
      };
    }

    const cleanName = input.customerName.trim().slice(0, 120);
    const cleanPhone = input.customerPhone.trim().slice(0, 32);
    const cleanIg = input.customerInstagram?.trim().slice(0, 64);
    const referenceCode = `AN-${Math.floor(1000 + Math.random() * 9000)}`;
    const bookingId = `apt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const serviceSnapshots = selectedServices.map((s) => ({
      id: s.id,
      name: s.name,
      priceAMD: s.priceAMD,
      durationMin: s.durationMin,
    }));

    const appointmentDoc: Record<string, unknown> = {
      referenceCode,
      customerName: cleanName,
      customerPhone: cleanPhone,
      services: serviceSnapshots,
      totalPriceAMD,
      totalDurationMin,
      date: input.date,
      time: input.time,
      status: 'confirmed',
      createdAt: serverTimestamp(),
    };
    if (cleanIg) {
      appointmentDoc.customerInstagram = cleanIg;
    }

    const bookedSlotDoc = {
      date: input.date,
      time: input.time,
      totalDurationMin,
      status: 'confirmed',
      createdAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'appointments', bookingId), appointmentDoc);
      batch.set(doc(db, 'bookedSlots', bookingId), bookedSlotDoc);
      await batch.commit();
    } catch (error) {
      return {
        ok: false,
        error: isPermissionDeniedError(error)
          ? FIRESTORE_PERMISSION_ERROR_MESSAGE
          : 'Չհաջողվեց պահպանել գրանցումը։ Խնդրում ենք ստուգել կապը և փորձել կրկին։',
      };
    }

    const createdAppointment: Appointment = {
      id: bookingId,
      referenceCode,
      customerName: cleanName,
      customerPhone: cleanPhone,
      customerInstagram: cleanIg || undefined,
      services: serviceSnapshots,
      totalPriceAMD,
      totalDurationMin,
      date: input.date,
      time: input.time,
      status: 'confirmed',
      createdAt: new Date().toISOString(),
    };

    return { ok: true, appointment: createdAppointment };
  },

  async updateAppointmentStatus(
    appointmentId: string,
    status: AppointmentStatus,
    appointment?: Appointment,
    schedule?: ScheduleSettings
  ): Promise<{ error?: string }> {
    if (status === 'confirmed' && appointment && schedule) {
      const liveSlots = await this.loadPublicConfirmedSlotsOnce();
      const others = liveSlots.filter((s) => s.id !== appointmentId);
      const availableSlots = calculateAvailableSlots(
        appointment.date,
        appointment.totalDurationMin,
        schedule,
        others
      );
      if (!availableSlots.includes(appointment.time)) {
        return {
          error: 'Հնարավոր չէ հաստատել․ այդ ժամը արդեն զբաղված է կամ անցել է։',
        };
      }
    }

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'appointments', appointmentId), { status });
      batch.update(doc(db, 'bookedSlots', appointmentId), { status });
      await batch.commit();
      return {};
    } catch (error) {
      throw toUserFriendlyFirestoreError(
        error,
        'Չհաջողվեց թարմացնել գրանցման կարգավիճակը։'
      );
    }
  },

  async deleteAppointment(appointmentId: string): Promise<void> {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'appointments', appointmentId));
      batch.delete(doc(db, 'bookedSlots', appointmentId));
      await batch.commit();
    } catch (error) {
      throw toUserFriendlyFirestoreError(
        error,
        'Չհաջողվեց ջնջել գրանցումը։'
      );
    }
  },
};
