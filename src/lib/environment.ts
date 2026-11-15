export function isProductionEnvironment(): boolean {
  const viteProd =
    typeof import.meta !== 'undefined' && Boolean((import.meta as any).env?.PROD);
  const nodeProd =
    typeof process !== 'undefined' &&
    (process.env?.NODE_ENV === 'production' ||
      process.env?.PROD === 'true' ||
      process.env?.VERCEL_ENV === 'production');
  return viteProd || nodeProd;
}
