import type { RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('layouts/MainLayout.vue'),
    children: [
      { path: '', component: () => import('pages/IndexPage.vue') },
      { path: 'history', component: () => import('pages/HistoryPage.vue') },
      { path: 'expenses', component: () => import('pages/ExpensesPage.vue') },
      { path: 'sales-history', component: () => import('pages/SalesHistoryPage.vue') },
    ],
  },
  {
    path: '/:catchAll(.*)*',
    component: () => import('pages/ErrorNotFound.vue'),
  },
];

export default routes;
