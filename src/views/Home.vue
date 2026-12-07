<script setup lang="ts">
import axios from '@axios'
import { useEventListener, useFullscreen } from '@vueuse/core'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import WellbeingChart from '@/components/WellbeingChart.vue'
import type { ChartDef } from '@/data/wellbeing'
import dohLogo from '@images/logos/doh-logo.png'
import doh12Logo from '@images/logos/doh12-logo.png'

// Home dashboard: TA and Corrective requests made within a date range, with a presentation mode

const API_URL = 'http://127.0.0.1:8001/api'
const REPORT_TITLE = 'ICT Service Request Report'

// Colors checked for color-blind safety and contrast (blue = TA, orange = Corrective)
const TA_COLOR = '#2a78d6'
const CM_COLOR = '#eb6834'
const GOOD = '#0ca30c'
const WARNING = '#eda100'

interface DashboardData {
  from: string
  to: string
  totals: {
    all: number
    ta: number
    cm: number
    completed: number
    pending: number
    reclassified: number
    avg_turnaround_minutes: number | null
    avg_turnaround_minutes_ta: number | null
    avg_turnaround_minutes_cm: number | null
    excluded_from_turnaround: number
  }
  timeline: { unit: 'day' | 'month'; labels: string[]; ta: number[]; cm: number[] }
  by_division: { labels: string[]; ta: number[]; cm: number[] }
  top_equipment: { labels: string[]; values: number[] }
  by_it_personnel: { labels: string[]; values: number[] }
  turnaround: { labels: string[]; ta: number[]; cm: number[] }
  turnaround_split: { all: SplitSummary; ta: SplitSummary; cm: SplitSummary; excluded: number }
}

// Turnaround split: waiting in the queue vs. ICT working on it
interface SplitSummary {
  count: number
  avg_waiting_minutes: number | null
  avg_service_minutes: number | null
  avg_total_minutes: number | null
}

interface Kpi { label: string; value: string | number; icon: string; color: string; sub?: string }

type Slide =
  | { kind: 'title' }
  | { kind: 'overview' }
  | { kind: 'chart'; chart: ChartDef }

// ---------- Data ----------
const data = ref<DashboardData | null>(null)

// Date requested range; empty = January 1 of this year to today (set by the server)
const dateFrom = ref('')
const dateTo = ref('')
const isLoading = ref(false)
const errorMessage = ref('')

async function loadDashboard() {
  isLoading.value = true
  errorMessage.value = ''

  try {
    const { data: res } = await axios.get<DashboardData>(`${API_URL}/dashboard`, {
      params: { from: dateFrom.value || undefined, to: dateTo.value || undefined },
    })

    data.value = res
    dateFrom.value = res.from
    dateTo.value = res.to
  }
  catch {
    errorMessage.value = 'Cannot load the dashboard data. Please make sure the server is running.'
  }
  finally {
    isLoading.value = false
  }
}

onMounted(() => loadDashboard())

// Reload when either date changes (the date inputs give a full date or nothing)
watch([dateFrom, dateTo], ([from, to], [oldFrom, oldTo]) => {
  if (!data.value || (from === data.value.from && to === data.value.to))
    return // the values the server just sent back

  if (from && to && (from !== oldFrom || to !== oldTo))
    loadDashboard()
})

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// "2026-01-01" -> "Jan 1, 2026"
function formatDate(value: string) {
  const [y, m, d] = value.split('-').map(Number)

  return `${MONTHS[m - 1]} ${d}, ${y}`
}

// "Jan 1 - Nov 19, 2026", or with both years when the range crosses a year
const rangeLabel = computed(() => {
  if (!data.value)
    return ''

  const { from, to } = data.value
  if (from === to)
    return formatDate(from)

  return from.slice(0, 4) === to.slice(0, 4)
    ? `${formatDate(from).replace(/, \d{4}$/, '')} - ${formatDate(to)}`
    : `${formatDate(from)} - ${formatDate(to)}`
})

const hasData = computed(() => !!data.value && data.value.totals.all > 0)

// 155 -> "2 hrs 35 mins"
function formatDuration(minutes: number | null) {
  if (minutes === null)
    return '-'

  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  const hrs = h ? `${h} hr${h > 1 ? 's' : ''}` : ''
  const mins = m || !h ? `${m} min${m === 1 ? '' : 's'}` : ''

  return [hrs, mins].filter(Boolean).join(' ')
}

const kpis = computed<Kpi[]>(() => {
  if (!data.value)
    return []

  const t = data.value.totals

  return [
    { label: 'Total requests', value: t.all, icon: 'mdi-clipboard-text-outline', color: 'primary' },
    { label: 'Technical Assistance', value: t.ta, icon: 'mdi-laptop', color: 'info' },
    { label: 'Corrective Maintenance', value: t.cm, icon: 'mdi-wrench-outline', color: 'warning' },
    { label: 'Completed', value: t.completed, icon: 'mdi-check-circle-outline', color: 'success' },
    { label: 'Not yet completed', value: t.pending, icon: 'mdi-progress-clock', color: 'secondary' },
    {
      label: 'Average turnaround',
      value: formatDuration(t.avg_turnaround_minutes),
      icon: 'mdi-timer-outline',
      color: 'primary',
      // How fast each type is done
      sub: `TA: ${formatDuration(t.avg_turnaround_minutes_ta)}
Corrective: ${formatDuration(t.avg_turnaround_minutes_cm)}`,
    },
  ]
})

// One row per group for the "Where the time goes" card, with the share of waiting vs. service
const splitRows = computed(() => {
  const s = data.value?.turnaround_split
  if (!s)
    return []

  return [
    { label: 'All requests', ...s.all },
    { label: 'Technical Assistance', ...s.ta },
    { label: 'Corrective', ...s.cm },
  ].map((r) => {
    const total = (r.avg_waiting_minutes ?? 0) + (r.avg_service_minutes ?? 0)

    return {
      ...r,
      waitingPct: total ? Math.round(((r.avg_waiting_minutes ?? 0) / total) * 100) : 0,
    }
  })
})

const charts = computed<ChartDef[]>(() => {
  const d = data.value
  if (!d)
    return []

  return [
    {
      id: 'monthly',
      title: d.timeline.unit === 'day' ? 'Requests per day' : 'Requests per month',
      type: 'bar',
      stacked: true,
      labels: d.timeline.labels,
      series: [
        { name: 'TA', values: d.timeline.ta },
        { name: 'Corrective', values: d.timeline.cm },
      ],
      colors: [TA_COLOR, CM_COLOR],
      unit: 'requests',
    },
    {
      id: 'type',
      title: 'TA vs Corrective',
      type: 'pie',
      labels: ['TA', 'Corrective'],
      values: [d.totals.ta, d.totals.cm],
      colors: [TA_COLOR, CM_COLOR],
      unit: 'requests',
    },
    {
      id: 'status',
      title: 'Completion status',
      type: 'pie',
      labels: ['Completed', 'Not yet completed'],
      values: [d.totals.completed, d.totals.pending],
      colors: [GOOD, WARNING],
      unit: 'requests',
    },
    {
      id: 'division',
      title: 'Requests by division',
      type: 'bar',
      stacked: true,
      horizontal: true,
      labels: d.by_division.labels,
      series: [
        { name: 'TA', values: d.by_division.ta },
        { name: 'Corrective', values: d.by_division.cm },
      ],
      colors: [TA_COLOR, CM_COLOR],
      unit: 'requests',
    },
    {
      id: 'equipment',
      title: 'Most common equipment',
      type: 'bar',
      horizontal: true,
      labels: d.top_equipment.labels,
      values: d.top_equipment.values,
      colors: [TA_COLOR],
      unit: 'requests',
      note: 'Top 8 equipment named in the requests.',
    },
    {
      id: 'personnel',
      title: 'Requests handled per ICT personnel',
      type: 'bar',
      horizontal: true,
      labels: d.by_it_personnel.labels,
      values: d.by_it_personnel.values,
      colors: [TA_COLOR],
      unit: 'requests',
    },
    {
      id: 'turnaround',
      title: 'Turnaround time',
      type: 'bar',
      horizontal: true,
      stacked: true,
      labels: d.turnaround.labels,
      series: [
        { name: 'TA', values: d.turnaround.ta },
        { name: 'Corrective', values: d.turnaround.cm },
      ],
      colors: [TA_COLOR, CM_COLOR],
      unit: 'requests',
      note: `Time from the date and time requested to the date and time completed.${d.totals.excluded_from_turnaround
        ? ` ${d.totals.excluded_from_turnaround} completed request(s) are not included: no completion time, or the completion time is earlier than the request time.`
        : ''}`,
    },
  ]
})

// ---------- Presentation mode ----------
const slides = computed<Slide[]>(() => [
  { kind: 'title' },
  { kind: 'overview' },
  ...charts.value.map(chart => ({ kind: 'chart' as const, chart })),
])

const stage = ref<HTMLElement | null>(null)
const { isFullscreen, enter, exit } = useFullscreen(stage)
const isPresenting = ref(false)
const current = ref(0)
const currentSlide = computed(() => slides.value[current.value])

async function startPresentation() {
  current.value = 0
  isPresenting.value = true
  await nextTick()
  await enter()
}

function stopPresentation() {
  isPresenting.value = false
  if (isFullscreen.value)
    exit()
}

const next = () => { current.value = Math.min(current.value + 1, slides.value.length - 1) }
const prev = () => { current.value = Math.max(current.value - 1, 0) }

// Pressing Esc exits fullscreen in the browser: stop the presentation too
watch(isFullscreen, value => {
  if (!value && isPresenting.value)
    isPresenting.value = false
})

useEventListener(window, 'keydown', (e: KeyboardEvent) => {
  if (!isPresenting.value)
    return

  if (['ArrowRight', 'PageDown', ' '].includes(e.key)) {
    e.preventDefault()
    next()
  }
  else if (['ArrowLeft', 'PageUp'].includes(e.key)) {
    e.preventDefault()
    prev()
  }
  else if (e.key === 'Home') {
    current.value = 0
  }
  else if (e.key === 'End') {
    current.value = slides.value.length - 1
  }
  else if (e.key === 'Escape') {
    stopPresentation()
  }
})

// Big numbers shown beside a chart in presentation mode
function keyFigures(chart: ChartDef) {
  const colors = chart.colors ?? []

  if (chart.series) {
    return chart.series.map((s, i) => ({
      label: s.name,
      value: s.values.reduce((a, b) => a + b, 0),
      color: colors[i],
      pct: '',
    }))
  }

  const values = chart.values ?? []
  const total = values.reduce((a, b) => a + b, 0)

  return chart.labels.map((label, i) => ({
    label,
    value: values[i],
    color: colors[i] ?? colors[0],
    pct: chart.type === 'pie' && total ? ` (${Math.round((values[i] / total) * 100)}%)` : '',
  }))
}
</script>

<template>
  <div>
    <!-- Page header -->
    <div class="d-flex flex-wrap align-center justify-space-between gap-4 mb-6">
      <div>
        <h4 class="text-h4 font-weight-bold text-primary">
          {{ REPORT_TITLE }}
        </h4>
        <p class="text-body-1 text-medium-emphasis mb-0">
          Technical Assistance and Corrective Maintenance requests
        </p>
      </div>

      <div class="d-flex align-center gap-3">
        <VTextField
          v-model="dateFrom"
          type="date"
          label="From"
          density="compact"
          hide-details
          :max="dateTo || undefined"
          style="inline-size: 170px;"
        />
        <VTextField
          v-model="dateTo"
          type="date"
          label="To"
          density="compact"
          hide-details
          :min="dateFrom || undefined"
          style="inline-size: 170px;"
        />
        <VBtn
          icon="mdi-refresh"
          variant="tonal"
          :loading="isLoading"
          @click="loadDashboard"
        />
        <VBtn
          color="primary"
          size="large"
          prepend-icon="mdi-presentation-play"
          :disabled="!hasData"
          @click="startPresentation"
        >
          Present
        </VBtn>
      </div>
    </div>

    <VProgressLinear
      v-if="isLoading"
      indeterminate
      class="mb-4"
    />

    <VAlert
      v-if="errorMessage"
      type="error"
      variant="tonal"
      class="mb-4"
    >
      {{ errorMessage }}
      <template #append>
        <VBtn
          variant="text"
          @click="loadDashboard"
        >
          Retry
        </VBtn>
      </template>
    </VAlert>

    <template v-if="data">
      <!-- Summary cards -->
      <VRow class="mb-2">
        <VCol
          v-for="kpi in kpis"
          :key="kpi.label"
          cols="12"
          sm="6"
          md="4"
          xl="2"
        >
          <VCard class="h-100">
            <VCardText class="d-flex align-center gap-4">
              <VAvatar
                :color="kpi.color"
                variant="tonal"
                rounded
                size="48"
              >
                <VIcon
                  :icon="kpi.icon"
                  size="28"
                />
              </VAvatar>
              <div>
                <p class="text-body-2 text-medium-emphasis mb-0">
                  {{ kpi.label }}
                </p>
                <h3
                  class="font-weight-bold text-no-wrap"
                  :class="String(kpi.value).length > 7 ? 'text-h5' : 'text-h4'"
                >
                  {{ kpi.value }}
                </h3>
                <p
                  v-if="kpi.sub"
                  class="text-caption text-medium-emphasis mb-0"
                  style="white-space: pre-line;"
                >
                  {{ kpi.sub }}
                </p>
              </div>
            </VCardText>
          </VCard>
        </VCol>
      </VRow>

      <!-- Turnaround split: waiting in the queue vs. ICT working on it -->
      <VCard class="mb-6">
        <VCardItem>
          <VCardTitle>Where the time goes</VCardTitle>
          <VCardSubtitle class="split-subtitle">
            Average turnaround split into <strong class="text-warning">waiting</strong> (requested until action was taken)
            and <strong class="text-success">service</strong> (action taken until completed)
          </VCardSubtitle>
        </VCardItem>

        <VCardText>
          <div
            v-for="row in splitRows"
            :key="row.label"
            class="split-row"
          >
            <div class="d-flex flex-wrap align-center justify-space-between gap-2 mb-2">
              <div>
                <span class="text-body-1 font-weight-medium">{{ row.label }}</span>
                <span class="text-caption text-medium-emphasis ms-2">{{ row.count }} completed request(s)</span>
              </div>
              <div
                v-if="row.count"
                class="text-body-2"
              >
                <span class="text-warning font-weight-medium">Waiting {{ formatDuration(row.avg_waiting_minutes) }}</span>
                <span class="text-medium-emphasis mx-1">+</span>
                <span class="text-success font-weight-medium">Service {{ formatDuration(row.avg_service_minutes) }}</span>
                <span class="text-medium-emphasis mx-1">=</span>
                <strong>{{ formatDuration(row.avg_total_minutes) }}</strong>
              </div>
              <div
                v-else
                class="text-body-2 text-medium-emphasis"
              >
                No completed requests with an action taken time yet
              </div>
            </div>

            <div
              v-if="row.count"
              class="split-bar"
              :aria-label="`${row.waitingPct}% waiting, ${100 - row.waitingPct}% service`"
            >
              <div
                class="split-waiting"
                :style="{ inlineSize: `${row.waitingPct}%` }"
              />
              <div
                class="split-service"
                :style="{ inlineSize: `${100 - row.waitingPct}%` }"
              />
            </div>
          </div>

          <p
            v-if="data.turnaround_split.excluded"
            class="text-caption text-medium-emphasis mt-2 mb-0"
          >
            {{ data.turnaround_split.excluded }} completed request(s) are not included: no action taken date and time, or the times are out of order.
          </p>
        </VCardText>
      </VCard>

      <p
        v-if="data.totals.reclassified"
        class="text-caption text-medium-emphasis mb-4"
      >
        {{ data.totals.reclassified }} reclassified request(s) are counted once, under the type they were converted to.
      </p>

      <VAlert
        v-if="!hasData"
        type="info"
        variant="tonal"
        class="mb-6"
      >
        No requests were made from {{ rangeLabel }}.
      </VAlert>

      <!-- Charts -->
      <VRow v-else>
        <VCol
          v-for="chart in charts"
          :key="chart.id"
          cols="12"
          :md="chart.id === 'monthly' ? 12 : 6"
          :xl="chart.id === 'monthly' ? 12 : 4"
        >
          <VCard
            :title="chart.title"
            class="h-100"
          >
            <VCardText>
              <WellbeingChart
                :chart="chart"
                :height="chart.id === 'monthly' ? 320 : 280"
              />
              <p
                v-if="chart.note"
                class="text-caption text-medium-emphasis mt-2 mb-0"
              >
                {{ chart.note }}
              </p>
            </VCardText>
          </VCard>
        </VCol>
      </VRow>
    </template>

    <!-- Presentation mode -->
    <div
      v-if="isPresenting && data"
      ref="stage"
      class="stage"
    >
      <div class="stage-top">
        <span class="text-body-1 text-medium-emphasis">{{ REPORT_TITLE }} · {{ rangeLabel }}</span>
        <div class="d-flex align-center gap-4">
          <span class="text-body-1">{{ current + 1 }} / {{ slides.length }}</span>
          <VBtn
            icon="mdi-close"
            variant="text"
            @click="stopPresentation"
          />
        </div>
      </div>

      <div class="stage-body">
        <!-- Title slide -->
        <div
          v-if="currentSlide.kind === 'title'"
          class="text-center"
        >
          <div class="d-flex justify-center gap-6 mb-8">
            <img
              :src="dohLogo"
              alt="DOH logo"
              height="120"
            >
            <img
              :src="doh12Logo"
              alt="DOH XII logo"
              height="120"
            >
          </div>
          <h1 class="text-h2 font-weight-bold text-primary mb-2">
            {{ REPORT_TITLE }}
          </h1>
          <h2 class="text-h3 text-medium-emphasis mb-2">
            {{ rangeLabel }}
          </h2>
          <p class="text-h6 text-medium-emphasis">
            DOH-CHD XII ICT Unit
          </p>
        </div>

        <!-- Overview slide -->
        <div
          v-else-if="currentSlide.kind === 'overview'"
          class="w-100"
        >
          <h2 class="text-h3 font-weight-bold text-primary text-center mb-8">
            At a glance: {{ rangeLabel }}
          </h2>
          <VRow justify="center">
            <VCol
              v-for="kpi in kpis"
              :key="kpi.label"
              cols="12"
              sm="6"
              md="4"
            >
              <VCard class="text-center pa-6">
                <VIcon
                  :icon="kpi.icon"
                  :color="kpi.color"
                  size="40"
                  class="mb-2"
                />
                <h3 class="text-h2 font-weight-bold">
                  {{ kpi.value }}
                </h3>
                <p class="text-h6 mb-0">
                  {{ kpi.label }}
                </p>
                <p
                  v-if="kpi.sub"
                  class="text-body-1 text-medium-emphasis mt-1 mb-0"
                  style="white-space: pre-line;"
                >
                  {{ kpi.sub }}
                </p>
              </VCard>
            </VCol>
          </VRow>
        </div>

        <!-- Chart slide -->
        <VRow
          v-else
          class="w-100 align-center"
        >
          <VCol
            cols="12"
            md="8"
          >
            <WellbeingChart
              :key="current"
              :chart="currentSlide.chart"
              :height="520"
              large
            />
          </VCol>
          <VCol
            cols="12"
            md="4"
          >
            <h2 class="text-h4 font-weight-bold mb-6">
              {{ currentSlide.chart.title }}
            </h2>
            <div
              v-for="figure in keyFigures(currentSlide.chart)"
              :key="figure.label"
              class="d-flex align-center gap-3 mb-3"
            >
              <span
                class="dot"
                :style="{ background: figure.color }"
              />
              <span class="text-h6">{{ figure.label }}: <strong>{{ figure.value }}</strong>{{ figure.pct }}</span>
            </div>
            <p
              v-if="currentSlide.chart.note"
              class="text-body-1 text-medium-emphasis mt-6"
            >
              {{ currentSlide.chart.note }}
            </p>
          </VCol>
        </VRow>
      </div>

      <div class="stage-bottom">
        <VBtn
          variant="tonal"
          prepend-icon="mdi-chevron-left"
          :disabled="current === 0"
          @click="prev"
        >
          Previous
        </VBtn>
        <span class="text-caption text-medium-emphasis">Arrow keys to navigate, Esc to exit</span>
        <VBtn
          variant="tonal"
          append-icon="mdi-chevron-right"
          :disabled="current === slides.length - 1"
          @click="next"
        >
          Next
        </VBtn>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.split-subtitle {
  white-space: normal;
}

.split-row + .split-row {
  margin-block-start: 1.25rem;
}

// Waiting (amber) and service (green) side by side, as a share of the average turnaround
.split-bar {
  display: flex;
  overflow: hidden;
  border-radius: 6px;
  background: rgba(var(--v-border-color), var(--v-border-opacity));
  block-size: 12px;
  gap: 2px;

  .split-waiting {
    background: rgb(var(--v-theme-warning));
  }

  .split-service {
    background: rgb(var(--v-theme-success));
  }
}

.stage {
  position: fixed;
  z-index: 2000;
  display: flex;
  flex-direction: column;
  background: rgb(var(--v-theme-background));
  color: rgb(var(--v-theme-on-background));
  inset: 0;
  padding-block: 24px;
  padding-inline: 40px;
}

.stage-top,
.stage-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.stage-body {
  display: flex;
  overflow: auto;
  flex: 1;
  align-items: center;
  justify-content: center;
}

.dot {
  flex-shrink: 0;
  border-radius: 50%;
  block-size: 18px;
  inline-size: 18px;
}
</style>
