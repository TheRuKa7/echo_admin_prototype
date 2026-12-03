import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { MockStoreService } from './data/mock-store.service';

export const authGuard: CanActivateFn = () => {
  const store = inject(MockStoreService);
  if (store.signedIn()) return true;
  return inject(Router).createUrlTree(['/login']);
};
