import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../core/unsaved/unsaved-changes';

/** The administration pages, under `/admin` behind `permissionGuard('administration', 'view')`. */
export const ADMIN_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'users' },
  { path: 'users', loadComponent: () => import('./users/users.page').then((m) => m.UsersPage) },
  {
    path: 'users/:id',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./users/user.page').then((m) => m.UserPage),
  },
  {
    path: 'tree',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./tree/tree-settings.page').then((m) => m.TreeSettingsPage),
  },
  { path: 'about', loadComponent: () => import('./about/about.page').then((m) => m.AboutPage) },
];
