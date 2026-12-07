import axios from '@axios'
import { API_URL } from '@/utils/api'
import { getEcho } from '@/utils/echo'
import { playChime } from '@/utils/chime'

// Requests filed by employees that ICT has not accepted yet, plus requests the employee turned back
// ("Not yet" / "Report a problem") that ICT has not completed again. Shared by the navbar bell and the
// Requests page. Live: the backend pushes "incoming-requests.changed" over the WebSocket the moment
// a request is filed, cancelled or accepted, and the list reloads right away (with a chime for new ones).
// A slow poll stays on as a safety net in case the live connection is down.

const CHANNEL = 'ict.incoming-requests'
const FALLBACK_POLL_MS = 60000

export interface IncomingRequest {
  id: number
  reference: string
  status: string
  priority: 'high' | 'normal'
  equipment: string | null
  brand_model: string | null
  complaint: string
  attachments: { id: number; name: string; size: number }[]
  division_id: number | null
  section_id: number | null
  division_name: string | null
  section_name: string | null
  requesting_personnel: { id: number; name: string; full_name?: string; division_id: number | null; section_id?: number | null; high_priority?: boolean } | null
  submitted_at: string
}

// Back in progress because the employee said it is not fixed; stays until ICT presses Complete again
export interface ReturnedRequest {
  id: number
  return_id: number
  type: 'TA' | 'CM' | 'PM'
  form_no: string
  priority: 'high' | 'normal'
  equipment: string | null
  complaint: string
  kind: 'rejected' | 'reopened'
  reason: string
  returned_at: string
  requesting_personnel: string | null
  it_personnel: string | null
}

const items = ref<IncomingRequest[]>([])
const count = ref(0)
const returned = ref<ReturnedRequest[]>([])
const loaded = ref(false)
let latestSeen: number | null = null // highest request id already shown; null until the first load
let latestReturnSeen: number | null = null // same, for turned-back requests
let timer: ReturnType<typeof setInterval> | undefined
let users = 0

// Lets the ICT staff hear the chime (also unlocks sound for the page, since it starts from a click)
export const testChime = playChime

async function refresh() {
  try {
    const { data } = await axios.get<{
      count: number
      latest_id: number | null
      data: IncomingRequest[]
      returned?: ReturnedRequest[]
      latest_return_id?: number | null
    }>(`${API_URL}/incoming-requests`)

    items.value = data.data
    count.value = data.count
    returned.value = data.returned ?? []

    // Chime for a newly filed request or a newly turned-back one (not on the first load)
    const latest = data.latest_id ?? 0
    const latestReturn = data.latest_return_id ?? 0
    if ((latestSeen !== null && latest > latestSeen) || (latestReturnSeen !== null && latestReturn > latestReturnSeen))
      playChime()
    latestSeen = Math.max(latestSeen ?? 0, latest)
    latestReturnSeen = Math.max(latestReturnSeen ?? 0, latestReturn)
    loaded.value = true
  }
  catch {
    // Keep the last known list; the next poll tries again
  }
}

// Coming back to the tab: catch up at once (browsers slow down timers in hidden tabs)
function onVisible() {
  if (document.visibilityState === 'visible')
    refresh()
}

// Reload after the WebSocket reconnects, in case something changed while it was down
function onConnectionChange({ previous, current }: { previous: string; current: string }) {
  if (current === 'connected' && previous !== 'initialized' && previous !== 'connecting')
    refresh()
}

function start() {
  refresh()
  timer = setInterval(refresh, FALLBACK_POLL_MS)
  document.addEventListener('visibilitychange', onVisible)

  try {
    const echo = getEcho()

    echo.private(CHANNEL)
      .listen('.incoming-requests.changed', refresh)
      .listen('.request-progress.changed', refresh) // turned back, or completed again
    echo.connector.pusher.connection.bind('state_change', onConnectionChange)
  }
  catch {
    // No live connection: the fallback poll keeps the bell up to date
  }
}

function stop() {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', onVisible)

  try {
    const echo = getEcho()

    echo.leave(CHANNEL)
    echo.connector.pusher.connection.unbind('state_change', onConnectionChange)
  }
  catch {}
}

export function useIncomingRequests() {
  onMounted(() => {
    users++
    if (users === 1)
      start()
  })

  onBeforeUnmount(() => {
    users--
    if (users === 0)
      stop()
  })

  return { items, count, returned, loaded, refresh }
}
