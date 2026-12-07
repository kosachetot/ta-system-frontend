import router from '@/router'
import axios from 'axios'

const axiosIns = axios.create({})

function setupInterceptors(instance) {
  // Ilagay ang token sa bawat request
  instance.interceptors.request.use(config => {
    const token = localStorage.getItem('token')

    if (token)
      config.headers.Authorization = `Bearer ${token}`

    // "View as employee" testing switch (the server honours it only in local development)
    if (localStorage.getItem('viewAs') === 'employee')
      config.headers['X-View-As'] = 'employee'

    return config
  })

  // Kapag 401, balik sa login
  instance.interceptors.response.use(
    response => response,
    error => {
      const isLoginRequest = error.config?.url?.endsWith('/login')

      if (error.response?.status === 401 && !isLoginRequest) {
        localStorage.removeItem('token')
        localStorage.removeItem('user')

        if (router.currentRoute.value.name !== 'login')
          router.push({ name: 'login' })
      }

      return Promise.reject(error)
    },
  )
}

setupInterceptors(axiosIns)
setupInterceptors(axios)

export default axiosIns
