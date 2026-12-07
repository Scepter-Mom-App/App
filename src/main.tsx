import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { AuthProvider } from './auth/AuthProvider';
import { supabase } from './lib/supabase';
import { startUpdates } from './lib/pwa';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/pages.css';

// "/App/" while on the GitHub address, "/" once app.scepter.mom is connected.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

startUpdates();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={basename}>
      <AuthProvider client={supabase}>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
