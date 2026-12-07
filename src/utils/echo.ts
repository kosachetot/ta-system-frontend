import Echo from 'laravel-echo'
import Pusher from 'pusher-js'
import axios from '@axios'
import { API_URL } from '@/utils/api'

// Live connection to the backend's own WebSocket server (php artisan websockets:serve, port 6001).
// The key must match PUSHER_APP_KEY in the backend .env. It is not a secret.
// Set VITE_PUSHER_* in .env to change these when the system moves to the server.

const env = import.meta.env

const WS_HOST = env.VITE_PUSHER_HOST || '127.0.0.1'
const WS_PORT = Number(env.VITE_PUSHER_PORT || 6001)
const WS_TLS = (env.VITE_PUSHER_SCHEME || 'http') === 'https'
const APP_KEY = env.VITE_PUSHER_APP_KEY || 'c9be0c3a7af8e2219d53'

let echo: Echo | null = null

export function getEcho(): Echo {
  if (echo)
    return echo

  ;(window as any).Pusher = Pusher

  echo = new Echo({
    broadcaster: 'pusher',
    key: APP_KEY,
    cluster: 'mt1',
    wsHost: WS_HOST,
    wsPort: WS_PORT,
    wssPort: WS_PORT,
    forceTLS: WS_TLS,
    enabledTransports: ['ws', 'wss'],
    disableStats: true,

    // Private channels are checked by the backend with the same login token as the API
    authorizer: (channel: { name: string }) => ({
      authorize: (socketId: string, callback: (error: Error | null, data: any) => void) => {
        axios.post(`${API_URL}/broadcasting/auth`, { socket_id: socketId, channel_name: channel.name })
          .then(response => callback(null, response.data))
          .catch(error => callback(error, null))
      },
    }),
  })

  return echo
}

// Called after logout so the next account starts with a fresh connection
export function closeEcho() {
  echo?.disconnect()
  echo = null
}
