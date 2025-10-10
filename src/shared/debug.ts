// Simple debug logging utility
// Toggle this flag to enable/disable all debug logs at runtime builds
export let DEBUG = true;

export function setDebug(enabled: boolean): void {
  DEBUG = enabled;
}

export function dbg(...args: unknown[]): void {
  if (DEBUG) console.log('[DBG]', ...args);
}


