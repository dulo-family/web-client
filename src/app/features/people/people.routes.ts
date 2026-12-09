import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/permission.guard';
import { unsavedChangesGuard } from '../../core/unsaved/unsaved-changes';

/** The people pages, under `/people` behind `permissionGuard('people', 'view')`. */
export const PEOPLE_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./people.page').then((m) => m.PeoplePage) },
  {
    path: 'new',
    canActivate: [permissionGuard('people', 'create')],
    canDeactivate: [unsavedChangesGuard],
    // Asked again on every navigation, so a lost permission leads out (see ShellPage).
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./person-form.page').then((m) => m.PersonFormPage),
  },
  { path: ':id', loadComponent: () => import('./person.page').then((m) => m.PersonPage) },
  {
    path: ':id/edit',
    canActivate: [permissionGuard('people', 'edit')],
    canDeactivate: [unsavedChangesGuard],
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./person-form.page').then((m) => m.PersonFormPage),
  },
];
