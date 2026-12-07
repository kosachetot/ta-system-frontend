import { ensureRole, homeRouteName, isIct } from '@/utils/auth'
import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => {
    // always scroll to top
    return { top: 0, behavior: 'smooth' }
  },
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/Home.vue'),
      meta: {
        layout: 'content',
      },
    },
    {
      path: '/blank',
      name: 'blank',
      component: () => import('@/views/Blank.vue'),
      meta: {
        layout: 'blank',
      },
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/Login.vue'),
      meta: {
        layout: 'blank',
      },
    },
    {
      path: '/register',
      name: 'register',
      component: () => import('@/views/Register.vue'),
      meta: {
        layout: 'blank',
      },
    },
    {
      path: '/forgot-password',
      name: 'forgot-password',
      component: () => import('@/views/ForgotPassword.vue'),
      meta: {
        layout: 'blank',
      },
    },
    {
      path: '/requests',
      name: 'ta-requests',
      component: () => import('@/views/TaRequests.vue'),
      meta: {
        layout: 'content',
      },
    },
    {
      path: '/requests/new',
      name: 'ta-requests-new',
      component: () => import('@/views/TaRequestForm.vue'),
      meta: {
        layout: 'content',
      },
    },
    {
      path: '/requests/:id/edit',
      name: 'ta-requests-edit',
      component: () => import('@/views/TaRequestForm.vue'),
      meta: {
        layout: 'content',
      },
    },
    // Employees outside ICT: file and track their own requests
    {
      path: '/my-requests',
      name: 'my-requests',
      component: () => import('@/views/MyRequests.vue'),
      meta: {
        layout: 'content',
        employee: true,
      },
    },
    {
      path: '/audit-trail',
      name: 'audit-trail',
      component: () => import('@/views/AuditTrail.vue'),
      meta: {
        layout: 'content',
      },
    },
    // Corrective Maintenance has its own form (CHD12-ICT-SOP02-Form1)
    {
      path: '/requests/cm/new',
      name: 'cm-requests-new',
      component: () => import('@/views/CmRequestForm.vue'),
      meta: {
        layout: 'content',
      },
    },
    {
      path: '/requests/cm/:id/edit',
      name: 'cm-requests-edit',
      component: () => import('@/views/CmRequestForm.vue'),
      meta: {
        layout: 'content',
      },
    },
    // Old address, so saved bookmarks still work
    {
      path: '/ta-requests',
      redirect: '/requests',
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'NotFound',
      component: () => import('@/views/NotFound.vue'),
      meta: {
        layout: 'blank',
      },
    },
  ],
})

router.beforeEach(async to => {
  const isLoggedIn = !!localStorage.getItem('token')

  if (!isLoggedIn && to.name !== 'login')
    return { name: 'login' }

  if (!isLoggedIn)
    return

  await ensureRole()

  if (to.name === 'login')
    return { name: homeRouteName() }

  // Pages in the app layout are for ICT staff, except the ones marked for employees
  // (the server refuses their data anyway; this only avoids showing empty pages)
  if (!isIct() && to.meta.layout === 'content' && !to.meta.employee)
    return { name: 'my-requests' }
})

export default router
