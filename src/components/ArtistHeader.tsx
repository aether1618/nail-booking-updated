import React from 'react';
import { ArrowLeft, Instagram } from 'lucide-react';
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
  const cleanIg = profile.instagram.replace(/^@/, '').trim() || 'anahit.nails';

  return (
    <header className="sticky top-0 z-40 h-14 bg-[#0F172A]/95 backdrop-blur-md border-b border-white/10">
      <div className="max-w-[1160px] mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={
            isAdminRoute
              ? onNavigateCustomer
              : () => window.scrollTo({ top: 0, behavior: 'smooth' })
          }
          className="flex items-center gap-2.5 text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A5F] rounded-lg"
        >
          <span className="w-7 h-7 rounded-lg bg-[#FF5A5F] text-white font-extrabold text-sm flex items-center justify-center">
            {profile.name.trim()[0]?.toUpperCase() || 'A'}
          </span>
          <span className="font-bold text-base tracking-tight">{profile.name}</span>
        </button>

        <div className="flex items-center gap-3 shrink-0">
          {!isAdminRoute ? (
            <a
              href={`https://www.instagram.com/${cleanIg}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
            >
              <Instagram className="w-3.5 h-3.5 text-[#FF5A5F]" />
              <span>@{cleanIg}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={onNavigateCustomer}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Հաճախորդի էջ</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
