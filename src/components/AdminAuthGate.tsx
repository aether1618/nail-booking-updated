import React, { useEffect, useState } from 'react';
import { signInWithEmailAndPassword, signOut, User as FirebaseUser } from 'firebase/auth';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock, LogIn, ShieldAlert, X } from 'lucide-react';
import { auth } from '../services/firebase';

interface AdminAuthGateProps {
  authReady: boolean;
  authUser: FirebaseUser | null;
  isAuthorizedAdmin: boolean;
  onBackToBooking: () => void;
  variant?: 'page' | 'modal';
  onClose?: () => void;
  onLoginSuccess?: () => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Խնդրում ենք մուտքագրել վավեր էլ. փոստի հասցե։';
    case 'auth/user-disabled':
      return 'Այս հաշիվը արգելափակված է։';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Սխալ էլ. փոստ կամ գաղտնաբառ։ Ստուգեք տվյալները և փորձեք կրկին։';
    case 'auth/too-many-requests':
      return 'Չափազանց շատ անհաջող փորձեր։ Խնդրում ենք փորձել մի փոքր ուշ։';
    case 'auth/network-request-failed':
      return 'Ցանցային խնդիր։ Ստուգեք ինտերնետ կապը և փորձեք կրկին։';
    case 'auth/operation-not-allowed':
      return 'Էլ. փոստով և գաղտնաբառով մուտքը դեռ միացված չէ Firebase-ում։';
    default:
      return 'Չհաջողվեց մուտք գործել։ Խնդրում ենք ստուգել տվյալները և փորձել կրկին։';
  }
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  authReady,
  authUser,
  isAuthorizedAdmin,
  onBackToBooking,
  variant = 'page',
  onClose,
  onLoginSuccess,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const isModal = variant === 'modal';

  useEffect(() => {
    if (!isModal || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModal, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (signingIn) return;
    setAuthError('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setAuthError('Խնդրում ենք լրացնել էլ. փոստը և գաղտնաբառը։');
      return;
    }

    setSigningIn(true);
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
      onLoginSuccess?.();
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOutOther = async () => {
    setAuthError('');
    await signOut(auth);
  };

  const card = (
    <div
      className={`w-full max-w-[460px] bg-white rounded-3xl border border-slate-200 p-7 sm:p-8 space-y-6 relative ${
        isModal ? 'shadow-2xl' : 'shadow-sm'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {isModal && onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Փակել մուտքի պատուհանը"
          className="absolute right-4 top-4 w-9 h-9 rounded-xl text-slate-400 hover:text-[#0F172A] hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      <div className="text-center space-y-3">
        <div className="w-14 h-14 rounded-2xl bg-[#0F172A] text-[#FACC15] flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-extrabold text-[#0F172A]">Մասնագետի մուտք</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Մուտք գործեք Ձեր Firebase էլ. փոստով և գաղտնաբառով՝ ծառայությունները, գրաֆիկը և
          գրանցումները կառավարելու համար։
        </p>
      </div>

      {!authReady ? (
        <div className="py-4 text-center text-xs font-semibold text-slate-500">
          Ստուգվում է մուտքի կարգավիճակը...
        </div>
      ) : authUser && !isAuthorizedAdmin ? (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1.5 leading-relaxed">
            <div className="font-bold flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Մուտքը մերժված է</span>
            </div>
            <p>
              Անանուն կամ չհաստատված սեսիայով ադմին վահանակը հասանելի չէ։ Խնդրում ենք դուրս գալ և
              մուտք գործել սեփականատիրոջ հաշվով։
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOutOther}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-sm transition-colors cursor-pointer"
          >
            Դուրս գալ և փոխել հաշիվը
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="admin-email" className="block text-xs font-bold text-slate-700">
              Էլ. փոստ
            </label>
            <input
              id="admin-email"
              type="email"
              autoComplete="email"
              autoFocus={isModal}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setAuthError('');
              }}
              placeholder="name@example.com"
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#FF5A5F]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="admin-password" className="block text-xs font-bold text-slate-700">
              Գաղտնաբառ
            </label>
            <div className="relative">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setAuthError('');
                }}
                placeholder="Մուտքագրեք գաղտնաբառը"
                className="w-full min-h-[46px] pl-4 pr-11 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#FF5A5F]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Թաքցնել գաղտնաբառը' : 'Ցուցադրել գաղտնաբառը'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={signingIn}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#FF5A5F] hover:bg-[#E14A4F] disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>{signingIn ? 'Մուտք գործելիս...' : 'Մուտք գործել'}</span>
          </button>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pt-1">
            <Lock className="w-3 h-3" />
            <span>Պաշտպանված է Firebase Authentication-ով</span>
          </div>
        </form>
      )}

      {!isModal && (
        <button
          type="button"
          onClick={onBackToBooking}
          className="w-full min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#0F172A] font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Վերադառնալ գրանցման էջ</span>
        </button>
      )}
    </div>
  );

  if (isModal) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Մասնագետի մուտք"
        onClick={onClose}
        className="fixed inset-0 z-50 bg-[#0F172A]/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      >
        {card}
      </div>
    );
  }

  return (
    <main className="min-h-[calc(100vh-56px)] bg-[#FFF8F3] py-12 sm:py-20 px-4 flex items-center justify-center">
      {card}
    </main>
  );
};
