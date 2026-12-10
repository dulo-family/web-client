import { Routes } from '@angular/router';
import { activeAccountGuard, inactiveAccountGuard } from './core/auth/account-status.guards';
import { signedInGuard } from './core/auth/auth.guard';
import { permissionGuard } from './core/auth/permission.guard';
import { setupCompletedGuard, setupPendingGuard } from './core/setup/setup-status.guards';
import { setupJustFinishedGuard } from './features/setup/setup.guards';

export const routes: Routes = [
  {
    path: 'sign-in',
    loadComponent: () => import('./features/sign-in/sign-in.page').then((m) => m.SignInPage),
  },
  {
    path: 'auth/callback',
    loadComponent: () =>
      import('./features/sign-in/auth-callback.page').then((m) => m.AuthCallbackPage),
  },
  {
    path: 'setup/done',
    canActivate: [setupJustFinishedGuard],
    loadComponent: () => import('./features/setup/done.page').then((m) => m.SetupDonePage),
  },
  {
    path: 'setup',
    canActivate: [setupPendingGuard],
    loadComponent: () => import('./features/setup/setup.page').then((m) => m.SetupPage),
    loadChildren: () => import('./features/setup/setup.routes').then((m) => m.SETUP_ROUTES),
  },
  {
    // Accounts that wait for approval or are disabled: why they can't go on.
    path: 'account-status',
    canActivate: [setupCompletedGuard, signedInGuard, inactiveAccountGuard],
    loadComponent: () =>
      import('./features/account-status/account-status.page').then((m) => m.AccountStatusPage),
  },
  {
    // The app itself, in its shell: only after the setup, with a session and an active account.
    path: '',
    canActivateChild: [setupCompletedGuard, signedInGuard, activeAccountGuard],
    loadComponent: () => import('./features/shell/shell.page').then((m) => m.ShellPage),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
      },
      {
        // Every active user's own account.
        path: 'account',
        loadComponent: () => import('./features/account/account.page').then((m) => m.AccountPage),
      },
      {
        path: 'people',
        canActivate: [permissionGuard('people', 'view')],
        // Asked again on every navigation, so a lost permission leads out (see ShellPage).
        runGuardsAndResolvers: 'always',
        loadChildren: () => import('./features/people/people.routes').then((m) => m.PEOPLE_ROUTES),
      },
      {
        path: 'places',
        canActivate: [permissionGuard('places', 'view')],
        runGuardsAndResolvers: 'always',
        loadChildren: () => import('./features/places/places.routes').then((m) => m.PLACES_ROUTES),
      },
      {
        path: 'events',
        canActivate: [permissionGuard('events', 'view')],
        runGuardsAndResolvers: 'always',
        loadChildren: () => import('./features/events/events.routes').then((m) => m.EVENTS_ROUTES),
      },
      {
        path: 'admin',
        canActivate: [permissionGuard('administration', 'view')],
        // Asked again on every navigation, so a lost permission leads out (see ShellPage).
        runGuardsAndResolvers: 'always',
        loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
