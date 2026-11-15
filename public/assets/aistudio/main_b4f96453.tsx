import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import { CompetenciaProvider } from './context/CompetenciaContext.tsx';
import './index.css';
import './styles/PrintBase.css';
import './reports/report.css';
import * as Sentry from '@sentry/react';

// Initialize Sentry only if a valid HTTP/HTTPS DSN is provided in the environment configuration
const sentryDsn = (import.meta as any).env?.VITE_SENTRY_DSN;
const isValidSentryDsn = typeof sentryDsn === 'string' && /^https:\/\/[^@]+@[^/]+\/\d+$/.test(sentryDsn.trim());

if (isValidSentryDsn) {
  try {
    Sentry.init({
      dsn: sentryDsn.trim(),
      tracesSampleRate: 0.2,
      environment: 'production'
    });
    console.log('📡 MONITORAMENTO: Telemetria de erros (Sentry) inicializada com sucesso.');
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

// Register the PWA Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((registration) => {
        console.log('ADBRAS PARAÍBA ServiceWorker registered successfully with scope: ', registration.scope);
        // Garante checagem e atualização do cache em PWA e dispositivos móveis
        registration.update();
      })
      .catch((error) => {
        console.error('ADBRAS PARAÍBA ServiceWorker registration failed: ', error);
      });
  });
}

