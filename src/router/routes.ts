import type { RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('layouts/MainLayout.vue'),
    children: [
      { path: '', component: () => import('pages/IndexPage.vue') },
      { path: 'dashboard', component: () => import('pages/DashboardPage.vue') },
      { path: 'pos', component: () => import('pages/PosPage.vue') },
      { path: 'history', component: () => import('pages/HistoryPage.vue') },
      { path: 'expenses', component: () => import('pages/ExpensesPage.vue') },
      { path: 'sales-history', component: () => import('pages/SalesHistoryPage.vue') },
      { path: 'customers', component: () => import('pages/CustomersPage.vue') },
      { path: 'cash-closing', component: () => import('pages/CashClosingPage.vue') },
      { path: 'account', component: () => import('pages/AccountPage.vue') },
      { path: 'settings', component: () => import('pages/SettingsPage.vue') },
    ],
  },
  {
    path: '/:catchAll(.*)*',
    component: () => import('pages/ErrorNotFound.vue'),
  },
];

export default routes;
