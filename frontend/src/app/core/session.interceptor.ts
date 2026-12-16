import { HttpInterceptorFn } from '@angular/common/http';
import { API_BASE_URL } from './api-config';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(API_BASE_URL)) return next(request);

  let headers = request.headers;
  if (!SAFE_METHODS.has(request.method)) {
    const csrfToken = readCookie('XSRF-TOKEN');
    if (csrfToken) headers = headers.set('X-XSRF-TOKEN', csrfToken);
  }

  return next(request.clone({ withCredentials: true, headers }));
};

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const encodedName = `${name}=`;
  const cookie = document.cookie.split(';').map(part => part.trim()).find(part => part.startsWith(encodedName));
  if (!cookie) return null;
  const value = cookie.slice(encodedName.length);
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
