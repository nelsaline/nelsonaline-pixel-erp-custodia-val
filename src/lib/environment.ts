import { detectProductionEnvironment } from '../../shared/environment';

export function isProductionEnvironment(): boolean {
  const hostname =
    typeof window !== 'undefined' && window.location ? window.location.hostname : undefined;
  const viteProd =
    typeof import.meta !== 'undefined' && Boolean((import.meta as any).env?.PROD);
  const nodeEnv =
    typeof process !== 'undefined' ? process.env?.NODE_ENV : undefined;
  const vercelEnv =
    (typeof process !== 'undefined' ? process.env?.VERCEL_ENV : undefined) ||
    (typeof import.meta !== 'undefined' ? (import.meta as any).env?.VERCEL_ENV : undefined);
  const appEnv =
    (typeof process !== 'undefined'
      ? process.env?.APP_ENV || process.env?.VITE_APP_ENV
      : undefined) ||
    (typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_APP_ENV : undefined);

  return detectProductionEnvironment({
    hostname,
    nodeEnv,
    vercelEnv,
    appEnv,
    viteProd,
  });
}
