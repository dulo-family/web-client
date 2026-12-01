import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../core/unsaved/unsaved-changes';
import { AdminPlaceholderPage } from './admin-placeholder.page';

/** The administration pages, under `/admin` behind `permissionGuard('administration', 'view')`. */
export const ADMIN_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'users' },
  { path: 'users', component: AdminPlaceholderPage, data: { title: 'shell.nav.users' } },
  { path: 'roles', component: AdminPlaceholderPage, data: { title: 'shell.nav.roles' } },
  {
    path: 'tree',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./tree/tree-settings.page').then((m) => m.TreeSettingsPage),
  },
  { path: 'about', loadComponent: () => import('./about/about.page').then((m) => m.AboutPage) },
];
