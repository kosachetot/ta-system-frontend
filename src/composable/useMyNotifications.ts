import axios from '@axios'
import { API_URL } from '@/utils/api'
import { getUser } from '@/utils/auth'
import { playChime } from '@/utils/chime'
import { getEcho } from '@/utils/echo'

// The employee's bell: requests waiting for their "Is it fixed?" answer, and the latest updates from ICT
// (accepted, started, done). Live: the backend pushes "request-progress.changed" on the employee's own
// channel the moment ICT moves one of their requests. A slow poll stays on in case the connection is down.

const FALLBACK_POLL_MS = 60000

// id of the newest update the employee has already opened the bell for, per account
const seenKey = () => `myNotificationsSeen.${getUser()?.id ?? 0}`
const PROGRESS_EVENT = '.request-progress.changed'

export interface NeedsAnswer {
  id: number
  form_no: string
  equipment: string | null
  complaint: string
  confirm_due_at: string | null
}

export interface MyUpdate {
  id: number
  request_id: number
  action: 'add' | 'start' | 'complete' | 'auto_confirm'
  text: string
  at: string
}

const needsAnswer = ref<NeedsAnswer[]>([])
const updates = ref<MyUpdate[]>([])
const seenId = ref(0)
let latestSeen: number | null = null // newest update id at the last load; null until the first load
let timer: ReturnType<typeof setInterval> | undefined
let channel = ''
let users = 0

// Updates newer than the last time the bell was opened
const unseen = computed(() => updates.value.filter(u => u.id > seenId.value).length)

async function refresh() {
  try {
    const { data } = await axios.get<{ needs_answer: NeedsAnswer[]; updates: MyUpdate[] }>(`${API_URL}/my-requests/notifications`)

    needsAnswer.value = data.needs_answer
    updates.value = data.updates

    const latest = data.updates[0]?.id ?? 0
    if (latestSeen !== null && latest > latestSeen)
      playChime()
    latestSeen = Math.max(latestSeen ?? 0, latest)
  }
  catch {
    // Keep the last known list; the next poll tries again
  }
}

// Opening the bell marks the updates as seen (requests waiting for an answer stay until answered)
function markSeen() {
  const latest = updates.value[0]?.id ?? 0
  if (latest > seenId.value) {
    seenId.value = latest
    localStorage.setItem(seenKey(), String(latest))
  }
}

function onVisible() {
  if (document.visibilityState === 'visible')
    refresh()
}

function start() {
  seenId.value = Number(localStorage.getItem(seenKey()) ?? 0)
  refresh()
  timer = setInterval(refresh, FALLBACK_POLL_MS)
  document.addEventListener('visibilitychange', onVisible)

  const user = getUser()
  if (!user)
    return

  channel = `employee.${user.id}`
  try {
    getEcho().private(channel).listen(PROGRESS_EVENT, refresh)
  }
  catch {
    // No live connection: the fallback poll keeps the bell up to date
  }
}

function stop() {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', onVisible)

  try {
    if (channel)
      getEcho().private(channel).stopListening(PROGRESS_EVENT, refresh)
  }
  catch {}
}

export function useMyNotifications() {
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

  return { needsAnswer, updates, unseen, refresh, markSeen }
}
