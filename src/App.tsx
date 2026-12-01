import { Route, Routes } from 'react-router-dom';
import { Layout } from './components';
import { Home } from './pages/Home';
import { DesignPreview } from './pages/DesignPreview';
import { NotFound } from './pages/NotFound';

export function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/design" element={<DesignPreview />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}
