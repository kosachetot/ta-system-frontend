<script setup lang="ts">
import axios from '@axios'
import { isAxiosError } from 'axios'

// Who added, edited, converted or deleted a TA / Corrective request, and what changed

const API_URL = 'http://127.0.0.1:8001/api'

interface Change { field: string; old: string | null; new: string | null }

interface AuditLog {
  id: number
  user_name: string | null
  username: string | null
  action: 'add' | 'edit' | 'convert' | 'delete' | 'submit' | 'cancel' | 'start' | 'complete' | 'confirm' | 'auto_confirm' | 'reject' | 'reopen'
  form_no: string | null
  form_type: string | null
  description: string
  changes: Change[] | null
  ip_address: string | null
  created_at: string
}

const actionStyle: Record<string, { label: string; color: string; icon: string }> = {
  add: { label: 'Add', color: 'success', icon: 'mdi-plus-circle-outline' },
  edit: { label: 'Edit', color: 'info', icon: 'mdi-pencil-outline' },
  convert: { label: 'Convert', color: 'warning', icon: 'mdi-swap-horizontal' },
  delete: { label: 'Delete', color: 'error', icon: 'mdi-delete-outline' },
  submit: { label: 'Submit', color: 'primary', icon: 'mdi-send-outline' },
  cancel: { label: 'Cancel', color: 'secondary', icon: 'mdi-close-circle-outline' },
  start: { label: 'Start', color: 'info', icon: 'mdi-play-circle-outline' },
  complete: { label: 'Complete', color: 'success', icon: 'mdi-check-circle-outline' },
  confirm: { label: 'Confirmed', color: 'success', icon: 'mdi-thumb-up-outline' },
  auto_confirm: { label: 'Auto-confirm', color: 'secondary', icon: 'mdi-timer-check-outline' },
  reject: { label: 'Not yet', color: 'error', icon: 'mdi-undo-variant' },
  reopen: { label: 'Reopened', color: 'error', icon: 'mdi-alert-outline' },
}

const logs = ref<AuditLog[]>([])
const total = ref(0)
const page = ref(1)
const lastPage = ref(1)
const search = ref('')
const dateFrom = ref('')
const dateTo = ref('')
const isLoading = ref(false)
const errorMessage = ref('')
const expanded = ref<number[]>([])

async function loadLogs() {
  isLoading.value = true
  errorMessage.value = ''

  try {
    const { data } = await axios.get(`${API_URL}/audit-logs`, {
      params: {
        page: page.value,
        q: search.value || undefined,
        from: dateFrom.value || undefined,
        to: dateTo.value || undefined,
      },
    })

    logs.value = data.data
    total.value = data.total
    lastPage.value = data.last_page
  }
  catch (error) {
    errorMessage.value = isAxiosError(error) && error.response?.data?.message
      ? error.response.data.message
      : 'Cannot load the audit trail. Please make sure the server is running.'
  }
  finally {
    isLoading.value = false
  }
}

// Filters start again from page 1
function reload() {
  if (page.value !== 1)
    page.value = 1 // the page watcher loads
  else
    loadLogs()
}

let timer: ReturnType<typeof setTimeout>
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(reload, 400)
})
watch([dateFrom, dateTo], reload)
watch(page, loadLogs)

onMounted(loadLogs)

function toggle(id: number) {
  expanded.value = expanded.value.includes(id)
    ? expanded.value.filter(x => x !== id)
    : [...expanded.value, id]
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')

// "Nov 19, 2026" and "04:15 PM" in local time
function formatDate(iso: string) {
  const d = new Date(iso)

  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
}

function formatTime(iso: string) {
  const d = new Date(iso)
  const h = d.getHours()

  return `${pad(h % 12 || 12)}:${pad(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`
}

function clearFilters() {
  search.value = ''
  dateFrom.value = ''
  dateTo.value = ''
}

const hasFilters = computed(() => !!(search.value || dateFrom.value || dateTo.value))
</script>

<template>
  <VCard>
    <VCardText class="d-flex flex-wrap align-center justify-space-between gap-4">
      <div>
        <h4 class="text-h4 font-weight-bold mb-1">
          Audit Trail
        </h4>
        <p class="text-body-2 text-medium-emphasis mb-0">
          {{ total }} record(s) of requests added, edited, converted and deleted
        </p>
      </div>

      <div class="d-flex flex-wrap align-center gap-3">
        <VTextField
          v-model="search"
          prepend-inner-icon="mdi-magnify"
          placeholder="Search form no., user, details"
          density="compact"
          hide-details
          clearable
          style="inline-size: 300px;"
        />
        <VTextField
          v-model="dateFrom"
          type="date"
          label="From"
          density="compact"
          hide-details
          style="inline-size: 170px;"
        />
        <VTextField
          v-model="dateTo"
          type="date"
          label="To"
          density="compact"
          hide-details
          style="inline-size: 170px;"
        />
        <VBtn
          v-if="hasFilters"
          variant="text"
          @click="clearFilters"
        >
          Clear
        </VBtn>
      </div>
    </VCardText>

    <VProgressLinear
      v-if="isLoading"
      indeterminate
      color="primary"
    />

    <VAlert
      v-if="errorMessage"
      color="error"
      variant="tonal"
      class="ma-4"
    >
      {{ errorMessage }}
    </VAlert>

    <VTable class="text-no-wrap">
      <thead>
        <tr>
          <th>Date and time</th>
          <th>User</th>
          <th>Action</th>
          <th>Form No.</th>
          <th>Details</th>
          <th />
        </tr>
      </thead>
      <tbody>
        <tr v-if="!logs.length && !isLoading">
          <td
            colspan="6"
            class="text-center text-medium-emphasis py-6"
          >
            No records found.
          </td>
        </tr>

        <template
          v-for="log in logs"
          :key="log.id"
        >
          <tr>
            <td>
              <div>{{ formatDate(log.created_at) }}</div>
              <div class="text-caption text-medium-emphasis">
                {{ formatTime(log.created_at) }}
              </div>
            </td>
            <td>
              <div>{{ log.user_name ?? '-' }}</div>
              <div
                v-if="log.username"
                class="text-caption text-medium-emphasis"
              >
                {{ log.username }}
              </div>
            </td>
            <td>
              <VChip
                :color="actionStyle[log.action]?.color"
                :prepend-icon="actionStyle[log.action]?.icon"
                size="small"
                label
              >
                {{ actionStyle[log.action]?.label ?? log.action }}
              </VChip>
            </td>
            <td>{{ log.form_no ?? '-' }}</td>
            <td
              class="text-wrap"
              style="min-inline-size: 260px;"
            >
              {{ log.description }}
            </td>
            <td class="text-end">
              <VBtn
                v-if="log.changes?.length"
                variant="text"
                size="small"
                :append-icon="expanded.includes(log.id) ? 'mdi-chevron-up' : 'mdi-chevron-down'"
                @click="toggle(log.id)"
              >
                {{ log.action === 'edit' ? 'Changes' : 'Details' }}
              </VBtn>
            </td>
          </tr>

          <!-- What changed: old value to new value -->
          <tr
            v-if="expanded.includes(log.id) && log.changes?.length"
            class="changes-row"
          >
            <td colspan="6">
              <VTable
                density="compact"
                class="changes-table"
              >
                <thead>
                  <tr>
                    <th>Field</th>
                    <th v-if="log.action === 'edit' || log.action === 'convert'">
                      Before
                    </th>
                    <th>{{ log.action === 'edit' || log.action === 'convert' ? 'After' : 'Value' }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="change in log.changes"
                    :key="change.field"
                  >
                    <td class="font-weight-medium">
                      {{ change.field }}
                    </td>
                    <td
                      v-if="log.action === 'edit' || log.action === 'convert'"
                      class="text-wrap text-medium-emphasis"
                    >
                      <span :class="{ 'text-decoration-line-through': change.old }">{{ change.old ?? '(empty)' }}</span>
                    </td>
                    <td class="text-wrap">
                      {{ change.new ?? '(empty)' }}
                    </td>
                  </tr>
                </tbody>
              </VTable>
            </td>
          </tr>
        </template>
      </tbody>
    </VTable>

    <VCardText
      v-if="lastPage > 1"
      class="d-flex justify-center"
    >
      <VPagination
        v-model="page"
        :length="lastPage"
        :total-visible="5"
      />
    </VCardText>
  </VCard>
</template>

<style lang="scss" scoped>
.changes-row > td {
  background: rgba(var(--v-theme-on-surface), 0.03);
  padding-block: 8px 16px !important;
}

.changes-table {
  background: transparent !important;
  max-inline-size: 960px;
}
</style>
