<script setup lang="ts">
import axios from '@axios'
import { isAxiosError } from 'axios';
import { useRoute, useRouter } from 'vue-router';
import { VForm } from 'vuetify/components/VForm';
import { formatStamp } from '@/utils/dateOrder';
import { getUser } from '@/utils/auth'

// Corrective Maintenance request, following the ICT Troubleshooting Request Form (CHD12-ICT-SOP02-Form1)

const API_URL = 'http://127.0.0.1:8001/api'

interface Section { id: number; office: number | null; shortcode: string | null; station: string }
interface Employee { id: number; name: string; division_id: number | null; section_id?: number | null; high_priority?: boolean }

const router = useRouter()
const route = useRoute()
const formRef = ref<VForm>()
const required = (v: unknown) => !!v || 'This field is required'

// Started and accomplished times are set only by the Start and Complete buttons on the Requests list
// (server clock), so they are shown here but cannot be typed
const shownStamp = (date: string, time: string) => formatStamp(date, time) || 'Not yet'

// Shown only: set by the Start button
const startedDate = ref('')
const startedTime = ref('')

// The date and time requested is when the employee filed it: never edited (the server keeps it too)
const requestTimeLocked = ref(false)

// Editing when the address has an id, e.g. /requests/cm/2/edit
const editId = computed(() => route.params.id as string | undefined)
const isEdit = computed(() => !!editId.value)

const today = new Date()
const pad = (n: number) => String(n).padStart(2, '0')
const todayDate = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
const nowTime = `${pad(today.getHours())}:${pad(today.getMinutes())}`

const formNo = ref('Loading...')
const convertedFrom = ref('')
const isLocked = ref(false)
const sections = ref<Section[]>([])
const isSaving = ref(false)
const errorMessage = ref('')
const fieldErrors = ref<Record<string, string[]>>({})

// Set while a saved request is being put into the form, so the section auto-fill leaves it alone
let populating = false

// True until a saved request is in the form
const isLoading = ref(!!route.params.id)

const form = ref({
  // Blank while an existing request loads, so today's date and time do not flash first
  request_date: route.params.id ? '' : todayDate,
  request_time: route.params.id ? '' : nowTime,
  equipment: '',
  brand_model: '',
  section_id: null as number | null,
  complaint: '',
  action_remarks: '',
  completed_date: '',
  completed_time: '',
  findings: '',
})

// Employee pickers keep the whole {id, name} object
const requestingPersonnel = ref<Employee | null>(null)
const itPersonnel = ref<Employee | null>(null)
const notedBy = ref<Employee | null>(null)

const requestingItems = ref<Employee[]>([])
const itItems = ref<Employee[]>([])
const notedItems = ref<Employee[]>([])

let searchTimer: ReturnType<typeof setTimeout>

function searchRequesting(term: string | null) {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(async () => {
    // One letter is too broad, and the text of the selected person needs no search
    if (term && term.length === 1)
      return

    if (term && requestingPersonnel.value && term === requestingPersonnel.value.name)
      return

    try {
      const { data } = await axios.get<Employee[]>(`${API_URL}/employees`, {
        params: { q: term || undefined, scope: 'all' },
      })

      const selected = requestingPersonnel.value

      requestingItems.value = selected && !data.some(e => e.id === selected.id) ? [selected, ...data] : data
    }
    catch {
      errorMessage.value = 'Cannot load the employee list. Please try again.'
    }
  }, 350)
}

function firstError(field: string) {
  return fieldErrors.value[field]?.[0]
}

// Keeps a saved person in the dropdown list so the field shows the name
function withPerson(items: Ref<Employee[]>, person: Employee | null) {
  if (person && !items.value.some(e => e.id === person.id))
    items.value = [person, ...items.value]

  return person
}

// A new request is handled by the ICT staff who is logged in (the server sets this too)
const loggedIn = getUser()

function setLoggedInIctPersonnel() {
  if (!loggedIn?.emp_id)
    return

  itPersonnel.value = itItems.value.find(e => e.id === loggedIn.emp_id)
    ?? withPerson(itItems, { id: loggedIn.emp_id, name: loggedIn.full_name || loggedIn.username, division_id: null })
}

async function loadLookups() {
  try {
    // All dropdown lists in one request: the local API server answers requests one at a time
    const { data } = await axios.get<{ form_no: string | null; sections: Section[]; employees: Employee[]; ict: Employee[]; noted: Employee[] }>(
      `${API_URL}/form-data`,
      { params: { type: 'CM', edit: isEdit.value ? 1 : undefined } },
    )

    if (data.form_no)
      formNo.value = data.form_no
    sections.value = data.sections
    requestingItems.value = data.employees
    itItems.value = data.ict
    notedItems.value = data.noted
  }
  catch {
    errorMessage.value = 'Cannot load the form data. Please make sure the server is running.'
  }
}

async function loadRecord(request: Promise<{ data: any }>) {
  try {
    const { data } = await request

    // TA requests are edited on the TA form
    if (data.type !== 'CM') {
      await router.replace({ name: 'ta-requests-edit', params: { id: data.id } })

      return
    }

    populating = true
    savedPriority.value = data.priority ?? null
    savedRequesterId.value = data.requesting_personnel_id ?? null
    formNo.value = data.form_no
    convertedFrom.value = data.reclassified_from ? `Converted from ${data.reclassified_from.type ?? 'TA'} ${data.reclassified_from.form_no}` : ''
    isLocked.value = !!data.reclassified_to_id
    requestTimeLocked.value = !!data.from_employee_request
    startedDate.value = (data.action_taken_date ?? '').slice(0, 10)
    startedTime.value = (data.action_taken_time ?? '').slice(0, 5)

    if (isLocked.value)
      errorMessage.value = `This request was reclassified to ${data.reclassified_to?.form_no ?? 'a TA request'} and can no longer be edited.`

    form.value = {
      request_date: (data.request_date ?? '').slice(0, 10),
      request_time: (data.request_time ?? '').slice(0, 5),
      equipment: data.equipment ?? '',
      brand_model: data.brand_model ?? '',
      // Requests saved before sections existed have none yet: use the requesting personnel's HRIS section
      section_id: data.section_id ?? data.requesting_personnel?.section_id ?? null,
      complaint: data.complaint ?? '',
      action_remarks: data.action_remarks ?? '',
      completed_date: (data.completed_date ?? '').slice(0, 10),
      completed_time: (data.completed_time ?? '').slice(0, 5),
      findings: data.findings ?? '',
    }

    requestingPersonnel.value = withPerson(requestingItems, data.requesting_personnel)
    itPersonnel.value = withPerson(itItems, data.it_personnel)
    notedBy.value = withPerson(notedItems, data.noted_by)

    await nextTick()

    // Explain the empty Unit/Section when HRIS has none for this person either
    if (!form.value.section_id && requestingPersonnel.value)
      sectionNotice.value = 'No unit/section is on record for this person yet. Please select one.'
  }
  catch {
    errorMessage.value = 'Cannot load the request. It may have been deleted.'
  }
  finally {
    populating = false
    isLoading.value = false
  }
}

async function save() {
  errorMessage.value = ''
  fieldErrors.value = {}

  // Stop here and highlight the empty required fields
  const result = await formRef.value?.validate()
  if (!result?.valid) {
    errorMessage.value = 'Please check the highlighted fields.'

    return
  }

  isSaving.value = true

  // Empty optional fields are sent as null
  const nullable = (v: string) => v || null

  // Only the fields on this form are sent, so values carried over from a TA request
  // (action taken date/time, confirmed by) are kept as they are.
  const payload = {
    request_date: form.value.request_date,
    request_time: form.value.request_time,
    equipment: nullable(form.value.equipment),
    brand_model: nullable(form.value.brand_model),
    // The division is filled in by the server from the section
    section_id: form.value.section_id,
    requesting_personnel_id: requestingPersonnel.value?.id ?? null,
    it_personnel_id: itPersonnel.value?.id ?? null,
    complaint: form.value.complaint,
    action_remarks: nullable(form.value.action_remarks),
    findings: nullable(form.value.findings),
    noted_by_id: notedBy.value?.id ?? null,
  }

  try {
    if (isEdit.value)
      await axios.put(`${API_URL}/ta-forms/${editId.value}`, payload)
    else
      await axios.post(`${API_URL}/ta-forms`, { ...payload, type: 'CM', service_request_id: serviceRequestId.value })

    await router.push({ name: 'ta-requests' })
  }
  catch (error) {
    if (isAxiosError(error) && error.response?.status === 422) {
      fieldErrors.value = error.response.data?.errors ?? {}
      errorMessage.value = error.response.data?.errors
        ? 'Please check the highlighted fields.'
        : (error.response.data?.message ?? 'Cannot save the request.')
    }
    else {
      errorMessage.value = 'Cannot save the request. Please try again.'
    }
  }
  finally {
    isSaving.value = false
  }
}

const sectionNotice = ref('')

// Auto-fill the Unit/Section of the selected person (it stays editable)
watch(requestingPersonnel, (p) => {
  if (populating)
    return

  if (!p) {
    sectionNotice.value = ''

    return
  }

  if (p.section_id) {
    form.value.section_id = p.section_id
    sectionNotice.value = ''
  }
  else {
    form.value.section_id = null
    sectionNotice.value = 'No unit/section is on record for this person yet. Please select one.'
  }
})

watch(() => form.value.section_id, (id) => {
  if (id)
    sectionNotice.value = ''
})



// High priority comes from the requesting personnel's position (set by the server when saving).
// While editing, the saved priority stays as long as the requesting personnel is not changed.
const savedPriority = ref<string | null>(null)
const savedRequesterId = ref<number | null>(null)
const priority = computed(() => {
  const p = requestingPersonnel.value
  if (!p)
    return null

  if (savedPriority.value && p.id === savedRequesterId.value)
    return savedPriority.value

  return p.high_priority ? 'high' : 'normal'
})


// ---------- Accepting an employee's request (opened from Incoming requests) ----------
const serviceRequestId = ref<number | null>(null)
const fromReference = ref('')

// What the employee filed is read-only when accepting it. The unit stays editable
// only when HRIS had none for the employee, so ICT can still pick one.
const fromRequest = computed(() => !!serviceRequestId.value)
const requestHasSection = ref(false)
const requestTimeReadonly = computed(() => fromRequest.value || requestTimeLocked.value)

async function loadFromRequest(id: string) {
  try {
    const { data } = await axios.get(`${API_URL}/incoming-requests/${id}`)

    if (data.status !== 'pending') {
      errorMessage.value = data.status === 'accepted'
        ? `Request ${data.reference} was already accepted by another ICT staff.`
        : `Request ${data.reference} was cancelled by the employee.`

      return
    }

    populating = true
    serviceRequestId.value = data.id
    fromReference.value = data.reference

    // The date and time the employee sent it
    const sent = new Date(data.submitted_at)
    form.value.request_date = `${sent.getFullYear()}-${pad(sent.getMonth() + 1)}-${pad(sent.getDate())}`
    form.value.request_time = `${pad(sent.getHours())}:${pad(sent.getMinutes())}`
    form.value.equipment = data.equipment ?? ''
    form.value.complaint = data.complaint ?? ''
    form.value.brand_model = data.brand_model ?? ''
    form.value.section_id = data.section_id
    requestHasSection.value = !!data.section_id
    requestingPersonnel.value = withPerson(requestingItems, data.requesting_personnel)
    await nextTick()
  }
  catch {
    errorMessage.value = 'Cannot load the employee request. It may have been removed.'
  }
  finally {
    populating = false
  }
}

onMounted(async () => {
  // The record is requested at the same time as the dropdown lists instead of after them
  const recordRequest = isEdit.value ? axios.get(`${API_URL}/ta-forms/${editId.value}`) : null
  recordRequest?.catch(() => {}) // handled in loadRecord

  await loadLookups()

  if (!isEdit.value)
    setLoggedInIctPersonnel()

  if (!isEdit.value && route.query.from_request)
    await loadFromRequest(String(route.query.from_request))

  if (recordRequest)
    await loadRecord(recordRequest)
})
</script>

<template>
  <VCard>
    <VCardText>
      <h4 class="text-h4 font-weight-bold mb-1">
        {{ isEdit ? 'Edit Corrective Request' : 'New Corrective Request' }}
      </h4>
      <p class="text-body-2 text-medium-emphasis mb-0">
        ICT Troubleshooting Request Form (Corrective Maintenance)
        <span v-if="convertedFrom"> · {{ convertedFrom }}</span>
        <span v-if="fromReference"> · From employee request {{ fromReference }}</span>
      </p>
      <VChip
        v-if="priority === 'high'"
        color="error"
        prepend-icon="mdi-flag"
        label
        class="mt-3"
      >
        High priority
      </VChip>
    </VCardText>

    <VAlert
      v-if="errorMessage"
      color="error"
      variant="tonal"
      class="mx-4 mb-4"
    >
      {{ errorMessage }}
    </VAlert>

    <VProgressLinear
      v-if="isLoading"
      indeterminate
      color="primary"
      class="mb-2"
    />

    <VForm
      ref="formRef"
      :disabled="isLoading"
      class="pa-4"
      @submit.prevent="save"
    >
      <VRow>
        <VCol
          cols="12"
          md="4"
        >
          <VTextField
            :model-value="formNo"
            label="Job Order No."
            readonly
          />
        </VCol>
        <VCol
          cols="6"
          md="4"
        >
          <VTextField
            v-model="form.request_date"
            type="date"
            label="Date requested *"
            :readonly="requestTimeReadonly"
            :hint="requestTimeReadonly ? 'When the employee filed it' : ''"
            persistent-hint
            :rules="[required]"
            :error-messages="firstError('request_date')"
          />
        </VCol>
        <VCol
          cols="6"
          md="4"
        >
          <VTextField
            v-model="form.request_time"
            type="time"
            label="Time requested *"
            :readonly="requestTimeReadonly"
            :hint="requestTimeReadonly ? 'When the employee filed it' : ''"
            persistent-hint
            :rules="[required]"
            :error-messages="firstError('request_time')"
          />
        </VCol>

        <VCol
          cols="12"
          md="6"
        >
          <VAutocomplete
            v-model="requestingPersonnel"
            :items="requestingItems"
            item-title="name"
            return-object
            no-filter
            label="Requesting personnel *"
            :rules="[required]"
            :readonly="fromRequest"
            :hint="fromRequest ? `From employee request ${fromReference}` : sectionNotice"
            persistent-hint
            placeholder="Type a surname to search"
            :error-messages="firstError('requesting_personnel_id')"
            @update:search="searchRequesting"
          />
        </VCol>
        <VCol
          cols="12"
          md="6"
        >
          <VAutocomplete
            v-model="form.section_id"
            :items="sections"
            item-title="station"
            item-value="id"
            label="Unit / Section *"
            :rules="[required]"
            :readonly="fromRequest && requestHasSection"
            placeholder="Selected automatically from the requesting personnel"
            :error-messages="firstError('section_id') || firstError('division_id')"
          />
        </VCol>

        <VCol
          cols="12"
          md="6"
        >
          <VTextField
            v-model="form.equipment"
            label="Equipment (optional)"
            :readonly="fromRequest"
            :error-messages="firstError('equipment')"
          />
        </VCol>
        <VCol
          cols="12"
          md="6"
        >
          <VTextField
            v-model="form.brand_model"
            label="Brand / Model (optional)"
            :readonly="fromRequest"
            :error-messages="firstError('brand_model')"
          />
        </VCol>

        <VCol cols="12">
          <VTextarea
            v-model="form.complaint"
            label="Nature of complaint *"
            rows="3"
            auto-grow
            :rules="[required]"
            :readonly="fromRequest"
            :error-messages="firstError('complaint')"
          />
        </VCol>
      </VRow>

      <h6 class="text-h6 mt-6 mb-1">
        Action taken
      </h6>
      <p class="text-body-2 text-medium-emphasis mb-4">
        The times are recorded by the <strong>Start</strong> and <strong>Complete</strong> buttons on the Requests list and cannot be edited.
      </p>

      <VRow>
        <VCol
          cols="12"
          md="6"
        >
          <VAutocomplete
            v-model="itPersonnel"
            :items="itItems"
            item-title="name"
            return-object
            label="IT personnel *"
            :rules="[required]"
            :readonly="!isEdit"
            :hint="!isEdit ? 'You, as the ICT staff logged in' : ''"
            persistent-hint
            placeholder="Select IT personnel"
            :error-messages="firstError('it_personnel_id')"
          />
        </VCol>
        <VCol
          cols="6"
          md="3"
        >
          <VTextField
            :model-value="shownStamp(startedDate, startedTime)"
            label="Started (Start)"
            prepend-inner-icon="mdi-lock-outline"
            readonly
          />
        </VCol>
        <VCol
          cols="6"
          md="3"
        >
          <VTextField
            :model-value="shownStamp(form.completed_date, form.completed_time)"
            label="Accomplished (Complete)"
            prepend-inner-icon="mdi-lock-outline"
            readonly
          />
        </VCol>

        <VCol cols="12">
          <VTextarea
            v-model="form.action_remarks"
            label="Action taken"
            rows="2"
            auto-grow
            :error-messages="firstError('action_remarks')"
          />
        </VCol>
        <VCol cols="12">
          <VTextarea
            v-model="form.findings"
            label="Findings / Recommendation"
            rows="2"
            auto-grow
            :error-messages="firstError('findings')"
          />
        </VCol>

        <VCol
          cols="12"
          md="6"
        >
          <VAutocomplete
            v-model="notedBy"
            :items="notedItems"
            item-title="name"
            return-object
            clearable
            label="Noted by"
            placeholder="Select CMT-III or CMT-II"
            :error-messages="firstError('noted_by_id')"
          />
        </VCol>
      </VRow>

      <div class="d-flex gap-3 mt-6">
        <VBtn
          type="submit"
          color="primary"
          :loading="isSaving"
          :disabled="isLocked"
          prepend-icon="mdi-content-save-outline"
        >
          {{ isEdit ? 'Save Changes' : 'Save Request' }}
        </VBtn>
        <VBtn
          variant="flat"
          color="error"
          :to="{ name: 'ta-requests' }"
        >
          Cancel
        </VBtn>
      </div>
    </VForm>
  </VCard>
</template>
