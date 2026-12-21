import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { permissionGuard } from './core/guards/permission.guard';
import { LayoutComponent } from './shared/components/layout/layout.component';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/login/login.component').then((m) => m.LoginComponent)
  },
  {
    path: '',
    component: LayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: 'dashboard',
        canActivate: [permissionGuard],
        data: { permission: 'dashboard:view' },
        loadComponent: () => import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent)
      },
      {
        path: 'fiches/standard',
        canActivate: [permissionGuard],
        data: { permission: 'fiches:standard:view', mode: 'standard' },
        loadComponent: () => import('./features/fiches/fiches.component').then((m) => m.FichesComponent)
      },
      {
        path: 'fiches/client',
        canActivate: [permissionGuard],
        data: { permission: 'fiches:client:view', mode: 'client' },
        loadComponent: () => import('./features/fiches/fiches.component').then((m) => m.FichesComponent)
      },
      {
        path: 'fiches/detail/:id',
        loadComponent: () => import('./features/fiche-detail/fiche-detail.component').then((m) => m.FicheDetailComponent)
      },
      {
        path: 'import-tc',
        canActivate: [permissionGuard],
        data: { permission: 'fiches:import_tc' },
        loadComponent: () => import('./features/import-tc/import-tc.component').then((m) => m.ImportTcComponent)
      },
      {
        path: 'audit',
        canActivate: [permissionGuard],
        data: { permission: 'history:view' },
        loadComponent: () => import('./features/audit-log/audit-log.component').then((m) => m.AuditLogComponent)
      },
      {
        path: 'admin',
        canActivate: [permissionGuard],
        data: { permission: 'admin:users' },
        loadComponent: () => import('./features/admin/admin.component').then((m) => m.AdminComponent)
      },
      {
        path: 'profile',
        loadComponent: () => import('./features/profile/profile.component').then((m) => m.ProfileComponent)
      },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' }
    ]
  },
  { path: '**', redirectTo: 'dashboard' }
];