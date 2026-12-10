import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/permission.guard';
import { unsavedChangesGuard } from '../../core/unsaved/unsaved-changes';

/** The events pages, under `/events` behind `permissionGuard('events', 'view')`. */
export const EVENTS_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./events.page').then((m) => m.EventsPage) },
  {
    path: 'new',
    canActivate: [permissionGuard('events', 'create')],
    canDeactivate: [unsavedChangesGuard],
    // Asked again on every navigation, so a lost permission leads out (see ShellPage).
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./event-form.page').then((m) => m.EventFormPage),
  },
  { path: ':id', loadComponent: () => import('./event.page').then((m) => m.EventPage) },
  {
    path: ':id/edit',
    canActivate: [permissionGuard('events', 'edit')],
    canDeactivate: [unsavedChangesGuard],
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./event-form.page').then((m) => m.EventFormPage),
  },
];
