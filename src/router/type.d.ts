type LayoutOptions = 'content' | 'blank'

declare module 'vue-router' {
  interface RouteMeta {
    layout: LayoutOptions
    redirectIfLoggedIn?: boolean
    requiresAuth?: boolean
    employee?: boolean // open to employees outside ICT (other app pages are for ICT staff)
  }
}

export interface VerticalNav {
  path: string
  name: string
  component: () => Promise<unknown>
  meta: {
    layout: LayoutOptions
    redirectIfLoggedIn?: boolean
    requiresAuth?: boolean
  }

}
