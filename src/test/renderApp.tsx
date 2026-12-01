import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { App } from '../App';
import { AuthProvider } from '../auth/AuthProvider';

export function renderAt(path: string, client: SupabaseClient | null = null) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider client={client}>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}
