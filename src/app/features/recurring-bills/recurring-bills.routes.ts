import { Routes } from '@angular/router';

export const recurringBillRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/bill-list/bill-list.component').then((m) => m.BillListComponent),
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./pages/bill-form/bill-form.component').then((m) => m.BillFormComponent),
  },
  {
    path: ':id/edit',
    loadComponent: () =>
      import('./pages/bill-form/bill-form.component').then((m) => m.BillFormComponent),
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/bill-detail/bill-detail.component').then((m) => m.BillDetailComponent),
  },
];
