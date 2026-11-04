import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth.store'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    requiresSuperAdmin?: boolean
    guestOnly?: boolean
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { guestOnly: true }
  },
  {
    path: '/',
    component: () => import('@/components/AdminLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: '/dashboard' },
      { path: 'dashboard', name: 'dashboard', component: () => import('@/views/DashboardView.vue') },
      { path: 'users', name: 'users', component: () => import('@/views/UsersView.vue') },
      { path: 'users/:id', name: 'user-detail', component: () => import('@/views/UserDetailView.vue'), props: true },
      { path: 'profile-validation', name: 'profile-validation', component: () => import('@/views/ProfileValidationView.vue') },
      { path: 'reports', name: 'reports', component: () => import('@/views/ReportsView.vue') },
      { path: 'reports/:id', name: 'report-detail', component: () => import('@/views/ReportDetailView.vue'), props: true },
      { path: 'withdrawals', name: 'withdrawals', component: () => import('@/views/WithdrawalsView.vue') },
      { path: 'payments', name: 'payments', component: () => import('@/views/PaymentsView.vue') },
      { path: 'payments/:id', name: 'payments-detail', component: () => import('@/views/PaymentDetailView.vue'), props: true },
      { path: 'subscriptions', name: 'subscriptions', component: () => import('@/views/SubscriptionsView.vue') },
      {
        path: 'admins',
        name: 'admins',
        component: () => import('@/views/AdminsView.vue'),
        meta: { requiresSuperAdmin: true }
      }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 })
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (!auth.initialized) await auth.init()

  if (to.meta.guestOnly && auth.isAuthenticated && auth.isAdmin) {
    return { name: 'dashboard' }
  }

  if (to.meta.requiresAuth) {
    if (!auth.isAuthenticated || !auth.isAdmin) {
      return { name: 'login' }
    }
  }

  if (to.meta.requiresSuperAdmin && !auth.isSuperAdmin) {
    return { name: 'dashboard' }
  }
})

export default router
