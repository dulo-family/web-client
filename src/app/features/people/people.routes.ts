import { Routes } from '@angular/router';

/** The people pages, under `/people` behind `permissionGuard('people', 'view')`. */
export const PEOPLE_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./people.page').then((m) => m.PeoplePage) },
];
