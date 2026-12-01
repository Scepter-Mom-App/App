import { Route, Routes } from 'react-router-dom';
import { Layout } from './components';
import { Gate } from './pages/Gate';
import { DesignPreview } from './pages/DesignPreview';
import { NotFound } from './pages/NotFound';
import { Settings } from './pages/Settings';

export function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Gate />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/design" element={<DesignPreview />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}
