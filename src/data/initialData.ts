import { StudioState } from '../types/booking';

export function createInitialStudioState(): StudioState {
  return {
    profile: {
      name: 'Anahit',
      instagram: '@anahit.nails',
      photoUrl: '',
      studioAddress: 'Երևան, Կենտրոն',
      bio: 'Եղունգների խնամք, մանիկյուր, պեդիկյուր և գել-լաք ծածկույթ՝ մաքուր, ստերիլ գործիքներով և անհատական մոտեցմամբ։',
      contactInfo: '',
    },
    services: [
      {
        id: 'srv-classic',
        name: 'Դասական մանիկյուր',
        priceAMD: 4000,
        durationMin: 45,
      },
      {
        id: 'srv-gel',
        name: 'Գել-լաք ծածկույթ',
        priceAMD: 7000,
        durationMin: 60,
      },
      {
        id: 'srv-extension',
        name: 'Եղունգների լիցք / երկարացում',
        priceAMD: 12000,
        durationMin: 120,
      },
      {
        id: 'srv-pedicure',
        name: 'Պեդիկյուր + գել-լաք',
        priceAMD: 10000,
        durationMin: 90,
      },
      {
        id: 'srv-design',
        name: 'Դիզայն / ֆրենչ հավելում',
        priceAMD: 2000,
        durationMin: 20,
      },
    ],
    schedule: {
      workingDays: [
        { dayIndex: 1, label: 'Երկուշաբթի', shortLabel: 'Երկ', isOpen: true, start: '10:00', end: '21:00' },
        { dayIndex: 2, label: 'Երեքշաբթի', shortLabel: 'Երք', isOpen: true, start: '10:00', end: '21:00' },
        { dayIndex: 3, label: 'Չորեքշաբթի', shortLabel: 'Չրք', isOpen: true, start: '10:00', end: '21:00' },
        { dayIndex: 4, label: 'Հինգշաբթի', shortLabel: 'Հնգ', isOpen: true, start: '10:00', end: '21:00' },
        { dayIndex: 5, label: 'Ուրբաթ', shortLabel: 'Ուրբ', isOpen: true, start: '10:00', end: '21:00' },
        { dayIndex: 6, label: 'Շաբաթ', shortLabel: 'Շբթ', isOpen: true, start: '10:00', end: '20:30' },
        { dayIndex: 0, label: 'Կիրակի', shortLabel: 'Կիր', isOpen: false, start: '11:00', end: '18:00' },
      ],
      timeSlots: ['10:00', '11:30', '13:00', '15:00', '17:00', '18:30'],
      blockedDates: [],
    },
    appointments: [],
  };
}
