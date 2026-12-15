import React from 'react';
import { ArrowLeft, Instagram } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { ArtistProfile } from '../types/booking';

interface ArtistHeaderProps {
  profile: ArtistProfile;
  isAdminRoute: boolean;
  onNavigateCustomer: () => void;
}

export const ArtistHeader: React.FC<ArtistHeaderProps> = ({
  profile,
  isAdminRoute,
  onNavigateCustomer,
}) => {
  const { language, setLanguage, t } = useLanguage();
  const cleanIg = profile.instagram.replace(/^@/, '').trim() || 'anahit.nails';

  return (
    <header className="sticky top-0 z-40 h-14 bg-[#0F172A]/95 backdrop-blur-md border-b border-white/10">
      <div className="max-w-[1160px] mx-auto px-3.5 sm:px-6 h-full flex items-center justify-between gap-2 sm:gap-4">
        <button
          type="button"
          onClick={
            isAdminRoute
              ? onNavigateCustomer
              : () => window.scrollTo({ top: 0, behavior: 'smooth' })
          }
          className="flex items-center gap-2 sm:gap-2.5 text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A5F] rounded-lg min-w-0"
        >
          <span className="w-7 h-7 rounded-lg bg-[#FF5A5F] text-white font-extrabold text-sm flex items-center justify-center shrink-0">
            {profile.name.trim()[0]?.toUpperCase() || 'A'}
          </span>
          <span className="font-bold text-sm sm:text-base tracking-tight truncate">
            {profile.name}
          </span>
        </button>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Compact Language Switcher Pill (Հայ | Рус) */}
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center p-0.5 rounded-full bg-white/10 border border-white/15"
          >
            <button
              type="button"
              onClick={() => setLanguage('hy')}
              aria-pressed={language === 'hy'}
              aria-label={t.header.switchToArmenian}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                language === 'hy'
                  ? 'bg-[#FF5A5F] text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Հայ
            </button>
            <button
              type="button"
              onClick={() => setLanguage('ru')}
              aria-pressed={language === 'ru'}
              aria-label={t.header.switchToRussian}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                language === 'ru'
                  ? 'bg-[#FF5A5F] text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Рус
            </button>
          </div>

          {!isAdminRoute ? (
            <a
              href={`https://www.instagram.com/${cleanIg}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
            >
              <Instagram className="w-3.5 h-3.5 text-[#FF5A5F]" />
              <span className="hidden min-[380px]:inline">@{cleanIg}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={onNavigateCustomer}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] sm:text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t.header.backToCustomer}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
