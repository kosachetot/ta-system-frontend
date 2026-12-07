// Who is logged in. The server decides the role from the HRIS section and also enforces it;
// the app only uses it to show the right pages and menus.

const API_URL = 'http://127.0.0.1:8001/api'

export interface StoredUser {
  id: number
  emp_id: number | null
  username: string
  email?: string | null
  level?: string
  role?: 'ict' | 'employee'
  full_name?: string | null
  can_view_as_employee?: boolean
  position?: string | null
}

export function getUser(): StoredUser | null {
  try {
    const stored = localStorage.getItem('user')

    return stored ? JSON.parse(stored) : null
  }
  catch {
    return null
  }
}

// Testing switch: an ICT account viewing the app as an employee (local development only;
// the axios plugin sends "X-View-As: employee" so the server applies the same limits)
export const VIEW_AS_KEY = 'viewAs'
export const isViewingAsEmployee = () => localStorage.getItem(VIEW_AS_KEY) === 'employee'
export const canViewAsEmployee = () => import.meta.env.DEV && !!getUser()?.can_view_as_employee

export function setViewAsEmployee(on: boolean) {
  on ? localStorage.setItem(VIEW_AS_KEY, 'employee') : localStorage.removeItem(VIEW_AS_KEY)
  window.location.href = '/' // reload so the menus, navbar and start page follow the new view
}

export const isIct = () => getUser()?.role === 'ict' && !isViewingAsEmployee()

// Where each kind of user starts after logging in
export const homeRouteName = () => (isIct() ? 'home' : 'my-requests')

// Sessions saved before roles (or the testing switch) existed lack those fields: ask the server once
export async function ensureRole(): Promise<void> {
  const user = getUser()
  if (!user || (user.role && user.can_view_as_employee !== undefined))
    return

  // fetch instead of the axios plugin: the plugin imports the router, which imports this file
  try {
    const res = await fetch(`${API_URL}/me`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
    })

    if (res.ok)
      localStorage.setItem('user', JSON.stringify({ ...user, ...(await res.json()) }))
  }
  catch {
    // Server not reachable: the pages will show their own error
  }
}

// Menu items for the logged-in user: ictOnly items for ICT staff, employeeOnly items for everyone else
export function visibleMenu<T extends { ictOnly?: boolean; employeeOnly?: boolean }>(items: T[]): T[] {
  const ict = isIct()

  return items.filter(item => (item.ictOnly ? ict : item.employeeOnly ? !ict : true))
}
