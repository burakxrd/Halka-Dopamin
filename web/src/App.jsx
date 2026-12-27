import { Suspense, lazy, useCallback, useLayoutEffect, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { useAuth } from './core/AuthContext.jsx';
import { tokenStore } from './core/api.js';
import { PageErrorBoundary, withReload } from './core/chunkReload.jsx';
import { isIosApp } from './core/screenTime.js';
import { Screen, Skeleton, Splash } from './ui/components.jsx';
import OfflineBanner from './ui/OfflineBanner.jsx';
import Intro, { introPending } from './ui/Intro.jsx';
import IntroStory from './ui/IntroStory.jsx';
import QuoteSplash from './ui/QuoteSplash.jsx';
import TabsLayout from './features/tabs/TabsLayout.jsx';
import { ReminderPopup } from './features/reminder/Reminder.jsx';
import PokeBanner from './features/friends/PokeBanner.jsx';
import { FocusProvider } from './features/focus/FocusProvider.jsx';
import TodayPage from './features/tabs/TodayPage.jsx';
import { HabitReminders } from './features/habits/HabitReminders.jsx';
import { GlowBackground } from './ui/glass.jsx';
import { localDay } from './core/localTime.js';

// Ilk acilista yalnizca giris ekranlari ve Bugun yuklenir; diger sayfalar (oyunlar, arkadaslar...)
// acildiklari an ayri dosya olarak indirilir. Inerken sayfanin yerinde iskelet gorunur.
function lazyPage(load, fallback) {
  const Page = lazy(withReload(load)); // yeni surum yayina ciktiysa eski dosya yerine sayfa yenilenir
  return function LazyPage(props) {
    return (
      <PageErrorBoundary ground={<GlowBackground flow />}>
        <Suspense
          fallback={
            fallback ?? (
              <Screen>
                <Skeleton height={44} />
                <Skeleton height={96} count={3} />
              </Screen>
            )
          }
        >
          <Page {...props} />
        </Suspense>
      </PageErrorBoundary>
    );
  };
}

// Giris ekranlari yalnizca oturumsuz acilista gerekir; oturum acik kullanicinin ilk indirmesine girmez
const loadLogin = () => import('./features/auth/AuthPage.jsx');
const AuthPage = lazyPage(loadLogin, <GlowBackground flow />); // inerken yalnizca zemin durur, iskelet parlamasin
const ForgotPasswordPage = lazyPage(() => import('./features/auth/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazyPage(() => import('./features/auth/ResetPasswordPage.jsx'));
// Oturumsuz acilista giris ekrani acilis animasyonu oynarken iner; ekran gelince bekletmez
if (!tokenStore.get()) loadLogin().catch(() => {}); // inemezse ekran acilinca lazyPage yeniden dener ve hatayi gosterir
const ProgressPage = lazyPage(() => import('./features/tabs/ProgressPage.jsx'));
const FocusPage = lazyPage(() => import('./features/focus/FocusPage.jsx'));
const HabitsPage = lazyPage(() => import('./features/habits/HabitsPage.jsx'));
const HabitFormPage = lazyPage(() => import('./features/habits/HabitFormPage.jsx'));
const HabitDetailPage = lazyPage(() => import('./features/habits/HabitDetailPage.jsx'));
const ArchivePage = lazyPage(() => import('./features/habits/ArchivePage.jsx'));
const LibraryPage = lazyPage(() => import('./features/habits/LibraryPage.jsx'));
const CelebrationPage = lazyPage(() => import('./features/moments/CelebrationPage.jsx'));
const StreakBrokenPage = lazyPage(() => import('./features/moments/StreakBrokenPage.jsx'));
const ProfilePage = lazyPage(() => import('./features/profile/ProfilePage.jsx'));
const NotificationsPage = lazyPage(() => import('./features/profile/NotificationsPage.jsx'));
const ProgramPage = lazyPage(() => import('./features/calm/ProgramPage.jsx'));
const ScreenTimePage = lazyPage(() => import('./features/calm/ScreenTimePage.jsx'));
const LegalPage = lazyPage(() => import('./features/legal/LegalPage.jsx'));
const PausePreviewPage = lazyPage(() => import('./features/calm/PausePreviewPage.jsx'));
const FriendsPage = lazyPage(() => import('./features/friends/FriendsPage.jsx'));
const GroupsPage = lazyPage(() => import('./features/friends/GroupsPage.jsx'));
const InvitePage = lazyPage(() => import('./features/friends/InvitePage.jsx'));
const GamePage = lazyPage(() => import('./features/games/GamePage.jsx'));
const ActivityPage = lazyPage(() => import('./features/workspace/ActivityPage.jsx'));
const ClassPage = lazyPage(() => import('./features/classes/ClassPage.jsx'));
const PackagesPage = lazyPage(() => import('./features/packages/PackagesPage.jsx'));
const PaymentsPage = lazyPage(() => import('./features/payments/PaymentsPage.jsx'));
const PlannedPage = lazyPage(() => import('./features/profile/PlannedPage.jsx'));
const GuidePage = lazyPage(() => import('./features/onboarding/GuidePage.jsx'));
const OnboardingPage = lazyPage(() => import('./features/onboarding/OnboardingPage.jsx'));
const ChainPage = lazyPage(() => import('./features/progress/ChainPage.jsx'));
const FocusTestPage = lazyPage(() => import('./features/focusTest/FocusTestPage.jsx'));

// Oturumsuz biri korumali bir sayfaya (or. davet baglantisi) gelirse, giris/kayit sonrasi oraya doner
const RETURN_TO = 'halka.returnTo';

// Oturum bilinmiyor (baglanti yok, sunucu yanit vermedi): kayitli oturumla girise atmak yerine yeniden dener (UI-21)
function SessionRetry() {
  const { sessionError, checking, retrySession } = useAuth();
  return (
    <Screen>
      <div className="card empty" role="alert">
        <h1 className="h1" style={{ fontSize: 'var(--fs-20)' }}>
          Sunucuya ulaşamadık
        </h1>
        <div className="sub">{sessionError} Oturumun açık kalıyor; bağlantı gelince tekrar dene.</div>
        <button className="btn btn-primary" disabled={checking} onClick={retrySession}>
          {checking ? 'Deneniyor…' : 'Tekrar dene'}
        </button>
      </div>
    </Screen>
  );
}

function Private() {
  const { user, sessionError } = useAuth();
  const location = useLocation();
  if (user)
    return (
      <FocusProvider>
        <Outlet />
        <ReminderPopup />
        <HabitReminders />
        {/* Okunmamis dürtü: hangi ekranda olunursa olsun ustten iner */}
        <PokeBanner />
      </FocusProvider>
    );
  if (sessionError && tokenStore.get()) return <SessionRetry />;
  if (location.pathname !== '/') sessionStorage.setItem(RETURN_TO, location.pathname + location.search);
  return <Navigate to="/giris" replace />;
}

function GuestOnly() {
  if (!useAuth().user) return <Outlet />;
  const to = sessionStorage.getItem(RETURN_TO) || '/';
  sessionStorage.removeItem(RETURN_TO);
  return <Navigate to={to} replace />;
}

// Yeni sayfa en ustten acilir; geri tusunda tarayicinin hatirladigi konum korunur
function ScrollToTop() {
  const { pathname } = useLocation();
  const type = useNavigationType();
  useLayoutEffect(() => {
    if (type !== 'POP') window.scrollTo(0, 0);
  }, [pathname, type]);
  return null;
}

// Acilis sozu gunde bir kez gosterilir. Soz oturum ve sunucu verisi gelmeden once acildigi icin gun,
// sunucunun "today" degerinden degil cihazin yerel takviminden alinir (toISOString degil; yanlis gun yalnizca
// sozun bir kez fazla ya da eksik cikmasina yol acar).
const QUOTE_DAY = 'halka.quoteDay';
const quoteSeenToday = () => {
  try {
    return localStorage.getItem(QUOTE_DAY) === localDay();
  } catch {
    return false; // depolama kapaliysa soz her acilista cikar, uygulama bozulmaz
  }
};

// Acilis animasyonu: 'play' halkalar hareketli, altta hicbir sey kurulmaz (kurulum animasyonu takiltiyor);
// 'settled' logo duruyor, Bugun gizlice yuklenir; 'leave' animasyon kaybolur, alttaki ekran gorunur.
// Animasyonun oynadigi acilista gunun sozu cikmaz (ve gorulmus sayilmaz): sonraki yenilemede gelir
export default function App() {
  const { ready } = useAuth();
  const [animated] = useState(introPending);
  const [story] = useState(() => document.documentElement.classList.contains('story')); // oturumsuz acilis: uzun hikaye
  const [intro, setIntro] = useState(animated ? 'play' : null);
  const settleIntro = useCallback(() => setIntro('settled'), []);
  const leaveIntro = useCallback(() => setIntro('leave'), []);
  const endIntro = useCallback(() => setIntro(null), []);
  return (
    <>
      {intro && story && <IntroStory onLeave={leaveIntro} onDone={endIntro} />}
      {intro && !story && <Intro ready={ready} onSettled={settleIntro} onLeave={leaveIntro} onDone={endIntro} />}
      {intro !== 'play' && <AppContent ready={ready} covered={intro === 'settled'} skipQuote={animated} />}
    </>
  );
}

function AppContent({ ready, covered, skipQuote }) {
  const { user } = useAuth();
  const [quote, setQuote] = useState(() => !skipQuote && !quoteSeenToday());
  const endQuote = useCallback(() => {
    try {
      localStorage.setItem(QUOTE_DAY, localDay());
    } catch {
      // depolama kapaliysa yalnizca bu acilista gecilir; yazilamamasi zararsiz
    }
    setQuote(false);
  }, []);

  if (covered && !ready) return null;
  if (quote) return <QuoteSplash ready={ready} onDone={endQuote} />;
  if (!ready) return <Splash />;

  return (
    <>
    <ScrollToTop />
    <OfflineBanner signedIn={Boolean(user)} />
    <Routes>
      <Route element={<GuestOnly />}>
        {/* Ikisi ayni sahne: sekme degisince ekran yeniden kurulmaz */}
        <Route element={<AuthPage />}>
          <Route path="/giris" element={null} />
          <Route path="/kayit" element={null} />
        </Route>
        <Route path="/sifremi-unuttum" element={<ForgotPasswordPage />} />
      </Route>
      <Route path="/sifre-yenile" element={<ResetPasswordPage />} />
      {/* Hukuki metinler girissiz de acilir */}
      <Route path="/kvkk" element={<LegalPage doc="kvkk" />} />
      <Route path="/gizlilik" element={<LegalPage doc="gizlilik" />} />
      <Route path="/kosullar" element={<LegalPage doc="kosullar" />} />
      {/* Google Play'e verilen adres: uygulamayi kurmadan hesap silme yolu */}
      <Route path="/hesap-silme" element={<LegalPage doc="hesap-silme" />} />

      <Route element={<Private />}>
        {/* Sekme cubugu her ekranda (odak testinin olcum ekrani kendisi ustunu kaplar) */}
        <Route element={<TabsLayout />}>
          <Route index element={<TodayPage />} />
                    <Route path="/odak-seansi" element={<FocusPage />} />
          <Route path="/arkadaslar" element={<GroupsPage />} />
          <Route path="/arkadaslar/grup/:id" element={<FriendsPage />} />
          <Route path="/gelisim" element={<ProgressPage />} />
                    <Route path="/aliskanliklar" element={<HabitsPage />} />
          <Route path="/aliskanliklar/arsiv" element={<ArchivePage />} />
          <Route path="/aliskanlik/:id" element={<HabitDetailPage />} />
          <Route path="/kutuphane" element={<LibraryPage />} />
          <Route path="/kutlama" element={<CelebrationPage />} />
          <Route path="/seri" element={<StreakBrokenPage />} />
          <Route path="/profil" element={<ProfilePage />} />
          <Route path="/bildirimler" element={<NotificationsPage />} />
          <Route path="/program" element={<ProgramPage />} />
          <Route path="/ekran-suresi" element={<ScreenTimePage />} />
          {!isIosApp && <Route path="/duraklama" element={<PausePreviewPage />} />}
          <Route path="/arkadaslar/davet/:code" element={<InvitePage />} />
          <Route path="/oyun/:id" element={<GamePage />} />
          <Route path="/arkadaslar/aktivite/:id" element={<ActivityPage />} />
          <Route path="/siniflar/:id" element={<ClassPage />} />
          {!isIosApp && <Route path="/paketler" element={<PackagesPage />} />}
          <Route path="/rehber" element={<GuidePage />} />
          <Route path="/odemeler" element={<PaymentsPage />} />
          {!isIosApp && <Route path="/planlananlar" element={<PlannedPage />} />}
          <Route path="/bahce" element={<ChainPage />} />
          <Route path="/odak-testi" element={<FocusTestPage />} />
        </Route>
        {/* Form: sekme cubugu yok; yanlislikla sekmeye dokunup yazilanlar kaybolmasin, Kaydet altta dursun */}
        <Route path="/aliskanlik/yeni" element={<HabitFormPage />} />
        <Route path="/aliskanlik/:id/duzenle" element={<HabitFormPage />} />
        {/* Ilk kurulum: sekme cubugu yok, bitmeden uygulamaya gecilmez */}
        <Route path="/baslangic" element={<OnboardingPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}
