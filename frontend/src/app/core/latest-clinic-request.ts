import { EMPTY, type MonoTypeOperatorFunction, catchError, filter, throwError } from 'rxjs';

export class LatestClinicRequest {
  private requestNumber = 0;

  constructor(private readonly clinicRevision: () => number) {}

  begin(): () => boolean {
    const request = ++this.requestNumber;
    const clinic = this.clinicRevision();
    return () => request === this.requestNumber && clinic === this.clinicRevision();
  }
}

export function whileCurrent<T>(isCurrent: () => boolean): MonoTypeOperatorFunction<T> {
  return source => source.pipe(
    filter(isCurrent),
    catchError(error => isCurrent() ? throwError(() => error) : EMPTY)
  );
}
