// Set by the isolated partner preview on its own HTML entries only.
// An arbitrary query parameter must never change the reception message origin.
export function previewMode(): boolean {
  return typeof window !== 'undefined' && window.location?.protocol === 'https:' &&
    typeof document !== 'undefined' && document.documentElement?.dataset?.gastrone === 'partner';
}

export const routes = {
  8083: '/', 8084: '/team-app/', 5174: '/kassen-web/', 5175: '/team-web/',
  5176: '/reservierungen/', 5187: '/schicht/',
} as const;

export function previewOrigin(port: 8083 | 5176): string {
  if (previewMode()) return window.location.origin;
  return port === 8083 ? 'http://127.0.0.1:8083' : 'http://127.0.0.1:5176';
}

export function previewLink(port: keyof typeof routes): string {
  if (previewMode()) return window.location.origin + routes[port];
  const host = typeof window !== 'undefined' && window.location?.hostname || '127.0.0.1';
  return 'http://' + host + ':' + port + '/';
}
