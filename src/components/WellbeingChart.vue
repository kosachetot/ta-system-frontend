<script setup lang="ts">
import type { ApexOptions } from 'apexcharts'
import { computed } from 'vue'
import VueApexCharts from 'vue3-apexcharts'
import { useTheme } from 'vuetify'
import type { ChartDef } from '@/data/wellbeing'

const props = withDefaults(defineProps<{
  chart: ChartDef
  height?: number
  large?: boolean
}>(), {
  height: 300,
  large: false,
})

const theme = useTheme()
const isDark = computed(() => theme.current.value.dark)
const fontSize = computed(() => (props.large ? '18px' : '12px'))
const textColor = computed(() => (isDark.value ? '#e0e0e0' : '#37474f'))
const isBar = computed(() => props.chart.type === 'bar')

const colors = computed(
  () => props.chart.colors ?? ['#0a7ea4', '#12a58a', '#f9a825', '#e53935', '#7e57c2'],
)

// A chart with only zeros has nothing to draw
const hasData = computed(() => {
  const all = props.chart.series
    ? props.chart.series.flatMap(s => s.values)
    : (props.chart.values ?? [])

  return all.some(v => v > 0)
})

// Highest bar (stacked bars add up), so small counts get whole-number ticks: 0, 1, 2, 3
const maxValue = computed(() => {
  const c = props.chart
  if (c.series) {
    const sums = c.labels.map((_, i) => c.series!.reduce((sum, s) => sum + (c.stacked ? s.values[i] ?? 0 : 0), 0))
    const each = c.series.flatMap(s => s.values)

    return Math.max(0, ...(c.stacked ? sums : each))
  }

  return Math.max(0, ...(c.values ?? []))
})
// Only small counts need fixed ticks; larger ones keep the chart's own rounded scale
const smallScale = computed(() => (maxValue.value <= 5 ? { tickAmount: Math.max(maxValue.value, 1), max: Math.max(maxValue.value, 1) } : {}))

const series = computed<ApexOptions['series']>(() => {
  if (!isBar.value)
    return props.chart.values ?? []

  if (props.chart.series)
    return props.chart.series.map(s => ({ name: s.name, data: s.values }))

  return [{ name: props.chart.title, data: props.chart.values ?? [] }]
})

const options = computed<ApexOptions>(() => {
  const base: ApexOptions = {
    chart: {
      type: isBar.value ? 'bar' : 'pie',
      stacked: !!props.chart.stacked,
      toolbar: { show: false },
      fontFamily: 'inherit',
      foreColor: textColor.value,
      background: 'transparent',
    },
    colors: colors.value,
    theme: { mode: isDark.value ? 'dark' : 'light' },
    tooltip: { y: { formatter: (v: number) => `${v} ${props.chart.unit ?? 'employees'}` } },
  }

  if (isBar.value) {
    return {
      ...base,
      plotOptions: {
        bar: {
          borderRadius: 4,
          columnWidth: '55%',
          barHeight: '60%',
          horizontal: !!props.chart.horizontal,
          distributed: !!props.chart.distributed,
        },
      },
      dataLabels: { enabled: true, style: { fontSize: fontSize.value } },
      xaxis: {
        categories: props.chart.labels,
        labels: {
          style: { fontSize: fontSize.value },
          // On horizontal bars this axis holds the counts: whole numbers only
          ...(props.chart.horizontal ? { formatter: (v: string) => String(Math.round(Number(v))) } : {}),
        },
        ...(props.chart.horizontal ? smallScale.value : {}),
      },
      yaxis: {
        ...(props.chart.horizontal ? {} : smallScale.value),
        labels: {
          style: { fontSize: fontSize.value },
          // Horizontal bars show the category names on this axis, so leave them as text
          formatter: props.chart.horizontal
            ? (v: number | string) => String(v)
            : (v: number) => `${Math.round(v)}`,
          maxWidth: props.large ? 360 : 200,
        },
      },
      grid: { strokeDashArray: 4 },
      legend: { show: !!props.chart.series, position: 'bottom', fontSize: fontSize.value },
    }
  }

  return {
    ...base,
    labels: props.chart.labels,
    stroke: { width: 2, colors: [isDark.value ? '#1e1e1e' : '#ffffff'] },
    plotOptions: { pie: { expandOnClick: false } },
    // Show the real count inside each slice instead of a percentage
    dataLabels: {
      enabled: true,
      formatter: (_val: number | string | number[], opts?: any) =>
        String(opts.w.config.series[opts.seriesIndex]),
      style: { fontSize: props.large ? '24px' : '14px', fontWeight: 700 },
      dropShadow: { enabled: false },
    },
    legend: { position: 'bottom', fontSize: fontSize.value },
  }
})
</script>

<template>
  <VueApexCharts
    v-if="hasData"
    :type="isBar ? 'bar' : 'pie'"
    :height="height"
    :options="options"
    :series="series"
  />
  <div
    v-else
    class="d-flex align-center justify-center text-medium-emphasis"
    :style="{ blockSize: `${height}px` }"
  >
    No data yet
  </div>
</template>
