import { Route, Routes } from 'react-router-dom';
import { Layout } from './components';
import { Gate } from './pages/Gate';
import { DesignPreview } from './pages/DesignPreview';
import { NotFound } from './pages/NotFound';
import { Settings } from './pages/Settings';
import { CrisisSupport } from './pages/CrisisSupport';
import { SavedPrayers } from './pages/SavedPrayers';

export function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Gate />} />
        <Route path="/prayers" element={<SavedPrayers />} />
        <Route path="/support" element={<CrisisSupport />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/design" element={<DesignPreview />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}
