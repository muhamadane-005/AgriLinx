import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
import { App } from './App';
import { AuthProvider } from './auth/AuthProvider';
import { createAuthService } from './auth/createAuthService';
import { I18nProvider } from './i18n/I18nProvider';
import { ConfigMissing } from './pages/Misc';

const setup = createAuthService();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      {setup.ok ? (
        <AuthProvider service={setup.service}>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </AuthProvider>
      ) : (
        <ConfigMissing />
      )}
    </I18nProvider>
  </StrictMode>,
);
