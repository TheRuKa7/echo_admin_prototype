import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { MockStoreService } from './data/mock-store.service';

/** Blocks Full-only routes while the app runs in MVP release mode. */
export const releaseGuard: CanActivateChildFn = (_route, state) => {
  const store = inject(MockStoreService);
  if (store.routeEnabled(state.url)) return true;
  return inject(Router).createUrlTree(['/overview']);
};
