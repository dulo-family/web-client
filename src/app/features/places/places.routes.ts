import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/permission.guard';
import { unsavedChangesGuard } from '../../core/unsaved/unsaved-changes';

/** The places pages, under `/places` behind `permissionGuard('places', 'view')`. */
export const PLACES_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./places.page').then((m) => m.PlacesPage) },
  {
    path: 'new',
    canActivate: [permissionGuard('places', 'create')],
    canDeactivate: [unsavedChangesGuard],
    // Asked again on every navigation, so a lost permission leads out (see ShellPage).
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./place-form.page').then((m) => m.PlaceFormPage),
  },
  { path: ':id', loadComponent: () => import('./place.page').then((m) => m.PlacePage) },
  {
    path: ':id/edit',
    canActivate: [permissionGuard('places', 'edit')],
    canDeactivate: [unsavedChangesGuard],
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./place-form.page').then((m) => m.PlaceFormPage),
  },
];
