export interface ProductionEnvironmentInput {
  hostname?: string | null;
  nodeEnv?: string | null;
  vercelEnv?: string | null;
  appEnv?: string | null;
  viteProd?: boolean;
}

const NON_PROD_HOST_EXACT = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  '[::1]',
  '0.0.0.0',
]);

const NON_PROD_HOST_SUFFIXES = [
  '.local',
  '.localhost',
  '.internal',
  '.test',
  '.run.app',
  '.aistudio.google.com',
];

const NON_PROD_HOST_PREFIXES = [
  'localhost.',
  'dev.',
  'hml.',
  'homolog.',
  'staging.',
  'preview.',
  'local.',
];

function normalizeValue(value?: string | null): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isNonProductionHost(rawHostname?: string | null): boolean {
  const host = normalizeValue(rawHostname).split(':')[0];
  if (!host) return true;
  if (NON_PROD_HOST_EXACT.has(host)) return true;
  if (NON_PROD_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) return true;
  if (NON_PROD_HOST_PREFIXES.some((prefix) => host.startsWith(prefix))) return true;
  if (host.endsWith('.vercel.app') && host.includes('-git-')) return true;
  return false;
}

export function detectProductionEnvironment(input: ProductionEnvironmentInput = {}): boolean {
  const nodeEnv = normalizeValue(input.nodeEnv);
  const vercelEnv = normalizeValue(input.vercelEnv);
  const appEnv = normalizeValue(input.appEnv);

  if (input.viteProd === true) return true;
  if (vercelEnv === 'production' || vercelEnv === 'prod') return true;
  if (appEnv === 'production' || appEnv === 'prod') return true;
  if (nodeEnv === 'production') return true;

  // Em preview/dev/test explícitos com host não-produção, manter desabilitado como produção
  if (vercelEnv === 'preview' || vercelEnv === 'development' || nodeEnv === 'test') {
    return false;
  }

  // Domínios personalizados (ex.: erp.adbraspb.com) são tratados como produção mesmo sem NODE_ENV
  const host = normalizeValue(input.hostname).split(':')[0];
  if (host && !isNonProductionHost(host)) {
    return true;
  }

  return false;
}
