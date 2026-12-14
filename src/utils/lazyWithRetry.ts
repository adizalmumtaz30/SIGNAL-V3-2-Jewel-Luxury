import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface LazyRetryOptions {
  retries?: number;
  delayMs?: number;
}

function wait(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}

export async function retryDynamicImport<T>(
  importer: () => Promise<T>,
  options?: LazyRetryOptions,
): Promise<T> {
  const retries = Math.max(0, options?.retries ?? 2);
  const baseDelayMs = Math.max(0, options?.delayMs ?? 250);

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await importer();
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await wait(baseDelayMs * Math.pow(2, attempt));
      }
    }
  }
  throw lastError;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  options?: LazyRetryOptions,
): LazyExoticComponent<T> {
  return lazy(() => retryDynamicImport(importer, options));
}
