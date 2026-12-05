import { Routes } from '@angular/router';

export const rentersRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/property-list/property-list.component').then((m) => m.PropertyListComponent),
  },
  {
    path: 'property/:propertyId',
    loadComponent: () =>
      import('./pages/renter-list/renter-list.component').then((m) => m.RenterListComponent),
  },
  {
    path: 'renter/:renterId',
    loadComponent: () =>
      import('./pages/renter-detail/renter-detail.component').then((m) => m.RenterDetailComponent),
  },

  {
    path: 'renter/:renterId/payment/new',
    loadComponent: () =>
      import('./pages/payment-form/payment-form.component').then((m) => m.PaymentFormComponent),
  },
  {
    path: 'renter/:renterId/payment/:paymentId',
    loadComponent: () =>
      import('./pages/payment-form/payment-form.component').then((m) => m.PaymentFormComponent),
  },

  // We will add this later when we build the global Payments tab
  // {
  //   path: 'payments',
  //   loadComponent: () =>
  //     import('./pages/global-payments/global-payments.component')
  //       .then((m) => m.GlobalPaymentsComponent),
  // },
];
