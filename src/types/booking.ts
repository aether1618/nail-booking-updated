export interface ArtistProfile {
  name: string;
  instagram: string;
  photoUrl: string;
  studioAddress: string;
  bio: string;
  contactInfo: string;
}

export interface NailService {
  id: string;
  name: string;
  priceAMD: number;
  durationMin: number;
  order?: number;
}

export interface WorkingDay {
  dayIndex: number; // 0 = Sun, 1 = Mon, ... 6 = Sat
  label: string;
  shortLabel: string;
  isOpen: boolean;
  start: string; // HH:mm
  end: string; // HH:mm
}

export interface ScheduleSettings {
  workingDays: WorkingDay[];
  timeSlots: string[]; // Configured start times e.g. ["10:00", "11:30", ...]
  blockedDates: string[]; // YYYY-MM-DD
}

export type AppointmentStatus = 'confirmed' | 'cancelled';

export interface AppointmentServiceItem {
  id: string;
  name: string;
  priceAMD: number;
  durationMin: number;
}

export interface Appointment {
  id: string;
  referenceCode: string;
  customerName: string;
  customerPhone: string;
  customerInstagram?: string;
  services: AppointmentServiceItem[];
  totalPriceAMD: number;
  totalDurationMin: number;
  date: string; // YYYY-MM-DD (Asia/Yerevan)
  time: string; // HH:mm (Asia/Yerevan)
  status: AppointmentStatus;
  createdAt: string;
}

export interface StudioState {
  profile: ArtistProfile;
  services: NailService[];
  schedule: ScheduleSettings;
  appointments: Appointment[];
}

export interface CreateBookingInput {
  customerName: string;
  customerPhone: string;
  customerInstagram?: string;
  serviceIds: string[];
  date: string;
  time: string;
}

export interface CreateBookingResult {
  ok: boolean;
  appointment?: Appointment;
  error?: string;
}
