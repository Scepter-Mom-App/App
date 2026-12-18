import { useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { refreshTheme } from './lib/theme';
import { Layout } from './components';
import { Gate } from './pages/Gate';
import { DesignPreview } from './pages/DesignPreview';
import { NotFound } from './pages/NotFound';
import { Goodbye } from './pages/DeleteAccount';
import { AdminOverview } from './pages/admin/AdminOverview';
import { AdminPrayers } from './pages/admin/AdminPrayers';
import { AdminVerses } from './pages/admin/AdminVerses';
import { AdminFeedback } from './pages/admin/AdminFeedback';
import { AdminSafety } from './pages/admin/AdminSafety';
import { Feedback } from './pages/Feedback';
import { Terms } from './pages/legal/Terms';
import { Privacy } from './pages/legal/Privacy';
import { Safety } from './pages/legal/Safety';
import { FounderNote } from './pages/about/FounderNote';
import { HowPrayersAreWritten } from './pages/about/HowPrayersAreWritten';
import { Settings } from './pages/Settings';
import { CrisisSupport } from './pages/CrisisSupport';
import { SavedPrayers } from './pages/SavedPrayers';
import { Membership } from './pages/Membership';
import { Journal } from './pages/journal/Journal';
import { EntryPage } from './pages/journal/EntryPage';
import { Answered } from './pages/journal/Answered';
import { JournalExport } from './pages/journal/JournalExport';
import { JournalWrite } from './pages/journal/JournalWrite';
import { PrayerRequests } from './pages/journal/PrayerRequests';
import { Words } from './pages/journal/Words';
import { Consent } from './pages/Consent';
import { Recap } from './pages/recap/Recap';
import { Gift } from './pages/gift/Gift';
import { GiftThanks } from './pages/gift/GiftThanks';
import { Redeem } from './pages/gift/Redeem';
import { ChurchCards } from './pages/church/ChurchCards';
import { ChurchReport } from './pages/church/ChurchReport';
import { Join } from './pages/Join';
import { Admin } from './pages/gift/Admin';
import { Wisdom } from './pages/wisdom/Wisdom';
import { SavedWisdom } from './pages/wisdom/SavedWisdom';
import { NightPrayer } from './pages/night/NightPrayer';
import { HomeScreenGuide } from './pages/HomeScreenGuide';
import { MaintenanceGate } from './pages/Maintenance';
import { AdminSwitches } from './pages/admin/AdminSwitches';

/**
 * Night theme: decided when the app opens, then checked again only on her next screen change or when she
 * comes back to the app, so it never flips while she is reading or writing (Barbara, 2026-12-07).
 */
function useThemeBetweenScreens() {
  const { pathname } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    refreshTheme();
  }, [pathname]);
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === 'visible') refreshTheme();
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);
}

export function App() {
  useThemeBetweenScreens();
  return (
    <Layout>
      <MaintenanceGate>
        <Routes>
          <Route path="/" element={<Gate />} />
          <Route path="/journal" element={<Journal />} />
          <Route path="/journal/export" element={<JournalExport />} />
          <Route path="/journal/answered" element={<Answered />} />
          <Route path="/journal/requests" element={<PrayerRequests />} />
          <Route path="/journal/words" element={<Words />} />
          <Route path="/journal/new/:mode" element={<JournalWrite />} />
          <Route path="/journal/e/:id" element={<EntryPage />} />
          {/* Old links by date (one entry a day): there can now be several, so open the journal. */}
          <Route path="/journal/:date" element={<Navigate to="/journal" replace />} />
          <Route path="/recap/:week" element={<Recap />} />
          <Route path="/membership" element={<Membership />} />
          <Route path="/join" element={<Join />} />
          <Route path="/gift" element={<Gift />} />
          <Route path="/gift/thanks" element={<GiftThanks />} />
          <Route path="/redeem" element={<Redeem />} />
          <Route path="/church/cards" element={<ChurchCards />} />
          <Route path="/church/report" element={<ChurchReport />} />
          <Route path="/admin" element={<AdminOverview />} />
          <Route path="/admin/prayers" element={<AdminPrayers />} />
          <Route path="/admin/verses" element={<AdminVerses />} />
          <Route path="/admin/codes" element={<Admin />} />
          <Route path="/admin/feedback" element={<AdminFeedback />} />
          <Route path="/admin/safety" element={<AdminSafety />} />
          <Route path="/admin/switches" element={<AdminSwitches />} />
          <Route path="/feedback" element={<Feedback />} />
          <Route path="/wisdom" element={<Wisdom />} />
          <Route path="/wisdom/saved" element={<SavedWisdom />} />
          <Route path="/night" element={<NightPrayer />} />
          <Route path="/home-screen" element={<HomeScreenGuide />} />
          <Route path="/prayers" element={<SavedPrayers />} />
          <Route path="/support" element={<CrisisSupport />} />
          <Route path="/consent" element={<Consent />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/goodbye" element={<Goodbye />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/safety" element={<Safety />} />
          <Route path="/note" element={<FounderNote />} />
          <Route path="/how-prayers-are-written" element={<HowPrayersAreWritten />} />
          <Route path="/design" element={<DesignPreview />} />
          <Route path="*" element={<NotFound refresh />} />
        </Routes>
      </MaintenanceGate>
    </Layout>
  );
}
