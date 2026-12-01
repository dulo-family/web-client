import { Routes } from '@angular/router';
import { AdminPlaceholderPage } from './admin-placeholder.page';

/** The administration pages, under `/admin` behind `permissionGuard('administration', 'view')`. */
export const ADMIN_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'users' },
  { path: 'users', component: AdminPlaceholderPage, data: { title: 'shell.nav.users' } },
  { path: 'roles', component: AdminPlaceholderPage, data: { title: 'shell.nav.roles' } },
  { path: 'tree', component: AdminPlaceholderPage, data: { title: 'shell.nav.tree' } },
  { path: 'about', component: AdminPlaceholderPage, data: { title: 'shell.nav.about' } },
];
