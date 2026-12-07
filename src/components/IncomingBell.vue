<script setup lang="ts">
import { testChime, useIncomingRequests } from '@/composable/useIncomingRequests'
import { getEcho } from '@/utils/echo'

// Navbar bell for ICT staff: requests the employee turned back ("Not yet"), then new employee requests.
// Turned-back ones stay here until ICT presses Complete again.

const { items, count, returned } = useIncomingRequests()

const total = computed(() => count.value + returned.value.length)

// Pop-up on any ICT page when an employee confirms a request is fixed (or it confirms itself).
// No sound and no bell count: good news that needs no action.
const confirmedNotice = ref('')
const PROGRESS_EVENT = '.request-progress.changed'

function onProgress(e: { action: string; formNo: string; requester?: string | null }) {
  if (e.action === 'confirmed')
    confirmedNotice.value = `${e.requester ?? 'The employee'} confirmed ${e.formNo} is fixed.`
  else if (e.action === 'auto_confirmed')
    confirmedNotice.value = `${e.formNo} was confirmed automatically (no answer from ${e.requester ?? 'the employee'}).`
}

onMounted(() => {
  try {
    getEcho().private('ict.incoming-requests').listen(PROGRESS_EVENT, onProgress)
  }
  catch {}
})

onBeforeUnmount(() => {
  try {
    getEcho().private('ict.incoming-requests').stopListening(PROGRESS_EVENT, onProgress)
  }
  catch {}
})

// "5 mins ago", "2 hrs ago", "Nov 18"
function ago(iso: string) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1)
    return 'just now'
  if (minutes < 60)
    return `${minutes} min${minutes > 1 ? 's' : ''} ago`
  if (minutes < 1440)
    return `${Math.floor(minutes / 60)} hr${minutes >= 120 ? 's' : ''} ago`

  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
</script>

<template>
  <VBtn
    icon
    variant="text"
    class="me-2"
  >
    <VBadge
      :model-value="total > 0"
      :content="total > 99 ? '99+' : total"
      color="error"
    >
      <VIcon
        icon="mdi-bell-outline"
        size="26"
      />
    </VBadge>
    <VTooltip
      activator="parent"
      location="bottom"
    >
      Employee requests waiting for ICT, and requests sent back as not fixed
    </VTooltip>

    <VMenu
      activator="parent"
      width="380"
      location="bottom end"
      offset="12"
    >
      <VCard>
        <VCardTitle class="d-flex align-center pa-4">
          <span class="text-h6">Notifications</span>
          <VSpacer />
          <VChip
            v-if="total"
            size="small"
            color="error"
            class="me-1"
          >
            {{ total }} waiting
          </VChip>
          <VBtn
            icon="mdi-volume-high"
            variant="text"
            size="small"
            @click.stop="testChime"
          >
            <VIcon icon="mdi-volume-high" />
            <VTooltip
              activator="parent"
              location="top"
            >
              Test sound
            </VTooltip>
          </VBtn>
        </VCardTitle>
        <VDivider />

        <!-- Sent back by the employee: not fixed yet -->
        <template v-if="returned.length">
          <div class="px-4 pt-3 pb-1 text-caption font-weight-bold text-error text-uppercase">
            Not fixed yet ({{ returned.length }})
          </div>
          <VList
            lines="three"
            class="py-0"
            style="max-block-size: 260px; overflow-y: auto;"
          >
            <VListItem
              v-for="r in returned"
              :key="`returned-${r.id}`"
              :to="{ name: 'ta-requests' }"
              :active="false"
              class="returned-item"
            >
              <template #prepend>
                <VAvatar
                  color="error"
                  variant="tonal"
                  size="38"
                >
                  <VIcon icon="mdi-undo-variant" />
                </VAvatar>
              </template>
              <VListItemTitle class="font-weight-medium">
                {{ r.form_no }}
                <span class="text-error text-caption ms-1">{{ r.kind === 'rejected' ? 'Not yet' : 'Problem reported' }}</span>
              </VListItemTitle>
              <VListItemSubtitle>
                {{ r.requesting_personnel ?? 'Employee' }}: "{{ r.reason }}"
              </VListItemSubtitle>
              <template #append>
                <span class="text-caption text-medium-emphasis">{{ ago(r.returned_at) }}</span>
              </template>
            </VListItem>
          </VList>
          <VDivider />
          <div
            v-if="items.length"
            class="px-4 pt-3 pb-1 text-caption font-weight-bold text-medium-emphasis text-uppercase"
          >
            New requests ({{ count }})
          </div>
        </template>

        <VList
          v-if="items.length"
          lines="two"
          class="py-0"
          style="max-block-size: 360px; overflow-y: auto;"
        >
          <VListItem
            v-for="r in items.slice(0, 6)"
            :key="r.id"
            :to="{ name: 'ta-requests' }"
            :active="false"
          >
            <template #prepend>
              <VAvatar
                :color="r.priority === 'high' ? 'error' : 'primary'"
                variant="tonal"
                size="38"
              >
                <VIcon :icon="r.priority === 'high' ? 'mdi-flag' : 'mdi-clipboard-text-outline'" />
              </VAvatar>
            </template>
            <VListItemTitle class="font-weight-medium">
              {{ r.requesting_personnel?.name ?? 'Employee' }}
              <span
                v-if="r.priority === 'high'"
                class="text-error text-caption ms-1"
              >High priority</span>
            </VListItemTitle>
            <VListItemSubtitle>
              {{ r.reference }} · {{ r.equipment || r.complaint }}
            </VListItemSubtitle>
            <template #append>
              <span class="text-caption text-medium-emphasis">{{ ago(r.submitted_at) }}</span>
            </template>
          </VListItem>
        </VList>
        <VCardText
          v-else-if="!returned.length"
          class="text-center text-medium-emphasis py-6"
        >
          No new requests.
        </VCardText>

        <VDivider />
        <VCardActions>
          <VBtn
            block
            variant="tonal"
            color="primary"
            :to="{ name: 'ta-requests' }"
          >
            Open Requests
          </VBtn>
        </VCardActions>
      </VCard>
    </VMenu>
  </VBtn>

  <VSnackbar
    :model-value="!!confirmedNotice"
    color="success"
    location="top right"
    :timeout="6000"
    @update:model-value="confirmedNotice = ''"
  >
    <VIcon
      icon="mdi-check-circle-outline"
      class="me-2"
    />
    {{ confirmedNotice }}
  </VSnackbar>
</template>

<style lang="scss" scoped>
.returned-item {
  background: rgba(var(--v-theme-error), 0.04);
}
</style>
