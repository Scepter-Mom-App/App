import { Route, Routes } from 'react-router-dom';
import { Layout } from './components';
import { Gate } from './pages/Gate';
import { DesignPreview } from './pages/DesignPreview';
import { NotFound } from './pages/NotFound';
import { Settings } from './pages/Settings';
import { CrisisSupport } from './pages/CrisisSupport';
import { SavedPrayers } from './pages/SavedPrayers';
import { Membership } from './pages/Membership';
import { Journal } from './pages/journal/Journal';
import { EntryPage } from './pages/journal/EntryPage';
import { Answered } from './pages/journal/Answered';
import { JournalExport } from './pages/journal/JournalExport';
import { Consent } from './pages/Consent';

export function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Gate />} />
        <Route path="/journal" element={<Journal />} />
        <Route path="/journal/export" element={<JournalExport />} />
        <Route path="/journal/answered" element={<Answered />} />
        <Route path="/journal/:date" element={<EntryPage />} />
        <Route path="/membership" element={<Membership />} />
        <Route path="/prayers" element={<SavedPrayers />} />
        <Route path="/support" element={<CrisisSupport />} />
        <Route path="/consent" element={<Consent />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/design" element={<DesignPreview />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}
