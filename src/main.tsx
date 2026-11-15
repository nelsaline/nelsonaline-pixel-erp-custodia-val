import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import { CompetenciaProvider } from './context/CompetenciaContext.tsx';
import './index.css';
import './styles/PrintBase.css';
import './reports/report.css';
import * as Sentry from '@sentry/react';

const sentryDsn = (import.meta as any).env?.VITE_SENTRY_DSN;
const isValidSentryDsn = typeof sentryDsn === 'string' && /^https:\/\/[^@]+@[^/]+\/\d+$/.test(sentryDsn.trim());

if (isValidSentryDsn) {
  try {
    Sentry.init({
      dsn: sentryDsn.trim(),
      tracesSampleRate: 0.2,
      environment: 'production'
    });
  } catch (err) {
    console.warn('⚠️ Sentry não pôde ser inicializado com a DSN fornecida:', err);
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <CompetenciaProvider>
        <App />
      </CompetenciaProvider>
    </ErrorBoundary>
  </StrictMode>,
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((registration) => {
        registration.update();
      })
      .catch((error) => {
        console.error('ADBRAS PARAÍBA ServiceWorker registration failed: ', error);
      });
  });
}
