import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth.store'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    requiresSuperAdmin?: boolean
    guestOnly?: boolean
    title?: string
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { guestOnly: true, title: 'Iniciar sesión' }
  },
  {
    path: '/set-password',
    name: 'set-password',
    component: () => import('@/views/SetPasswordView.vue'),
    meta: { title: 'Creá tu contraseña' }
  },
  {
    path: '/',
    component: () => import('@/components/AdminLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: '/dashboard' },
      { path: 'dashboard', name: 'dashboard', component: () => import('@/views/DashboardView.vue'), meta: { title: 'Resumen' } },
      { path: 'users', name: 'users', component: () => import('@/views/UsersView.vue'), meta: { title: 'Usuarios' } },
      { path: 'users/:id', name: 'user-detail', component: () => import('@/views/UserDetailView.vue'), props: true, meta: { title: 'Detalle del usuario' } },
      { path: 'profile-validation', name: 'profile-validation', component: () => import('@/views/ProfileValidationView.vue'), meta: { title: 'Validación de perfil y certificaciones' } },
      { path: 'reports', name: 'reports', component: () => import('@/views/ReportsView.vue'), meta: { title: 'Denuncias' } },
      { path: 'reports/:id', name: 'report-detail', component: () => import('@/views/ReportDetailView.vue'), props: true, meta: { title: 'Detalle de la denuncia' } },
      { path: 'withdrawals', name: 'withdrawals', component: () => import('@/views/WithdrawalsView.vue'), meta: { title: 'Retiros' } },
      { path: 'payments', name: 'payments', component: () => import('@/views/PaymentsView.vue'), meta: { title: 'Pagos y comisiones' } },
      { path: 'payments/:id', name: 'payments-detail', component: () => import('@/views/PaymentDetailView.vue'), props: true, meta: { title: 'Detalle del pago' } },
      { path: 'subscriptions', name: 'subscriptions', component: () => import('@/views/SubscriptionsView.vue'), meta: { title: 'Premium' } },
      {
        path: 'admins',
        name: 'admins',
        component: () => import('@/views/AdminsView.vue'),
        meta: { requiresSuperAdmin: true, title: 'Administradores' }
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

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · Zapp Admin` : 'Zapp Admin'
})

export default router
