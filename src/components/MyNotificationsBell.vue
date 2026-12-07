<script setup lang="ts">
import { useMyNotifications } from '@/composable/useMyNotifications'
import { playChime } from '@/utils/chime'
import { isoStamp } from '@/utils/requestStatus'

// Navbar bell for employees: requests ICT marked as done that wait for their answer, and the latest updates

const { needsAnswer, updates, unseen, markSeen } = useMyNotifications()

const total = computed(() => needsAnswer.value.length + unseen.value)

const isOpen = ref(false)

// Opening the bell marks the updates as seen
watch(isOpen, open => {
  if (open)
    markSeen()
})

const updateIcon: Record<string, { icon: string; color: string }> = {
  add: { icon: 'mdi-account-check-outline', color: 'deep-purple' },
  start: { icon: 'mdi-progress-wrench', color: 'info' },
  complete: { icon: 'mdi-help-circle-outline', color: 'orange-darken-2' },
  auto_confirm: { icon: 'mdi-timer-check-outline', color: 'success' },
}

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
      Updates on your requests
    </VTooltip>

    <VMenu
      v-model="isOpen"
      activator="parent"
      width="380"
      location="bottom end"
      offset="12"
    >
      <VCard>
        <VCardTitle class="d-flex align-center pa-4">
          <span class="text-h6">Notifications</span>
          <VSpacer />
          <VBtn
            icon="mdi-volume-high"
            variant="text"
            size="small"
            @click.stop="playChime"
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

        <!-- ICT says it is done: waiting for the employee's answer -->
        <template v-if="needsAnswer.length">
          <div class="px-4 pt-3 pb-1 text-caption font-weight-bold text-orange-darken-2 text-uppercase">
            Is it fixed? ({{ needsAnswer.length }})
          </div>
          <VList
            lines="three"
            class="py-0"
          >
            <VListItem
              v-for="r in needsAnswer"
              :key="`ask-${r.id}`"
              :to="{ name: 'my-requests' }"
              :active="false"
              class="needs-answer"
            >
              <template #prepend>
                <VAvatar
                  color="orange-darken-2"
                  variant="tonal"
                  size="38"
                >
                  <VIcon icon="mdi-help-circle-outline" />
                </VAvatar>
              </template>
              <VListItemTitle class="font-weight-medium">
                {{ r.form_no }} is done
              </VListItemTitle>
              <VListItemSubtitle>
                {{ r.equipment ? `${r.equipment}: ` : '' }}{{ r.complaint }}.
                Please answer by {{ isoStamp(r.confirm_due_at) }}.
              </VListItemSubtitle>
            </VListItem>
          </VList>
          <VDivider />
        </template>

        <div class="px-4 pt-3 pb-1 text-caption font-weight-bold text-medium-emphasis text-uppercase">
          Updates
        </div>
        <VList
          v-if="updates.length"
          lines="two"
          class="py-0"
          style="max-block-size: 320px; overflow-y: auto;"
        >
          <VListItem
            v-for="u in updates"
            :key="u.id"
            :to="{ name: 'my-requests' }"
            :active="false"
          >
            <template #prepend>
              <VAvatar
                :color="updateIcon[u.action]?.color ?? 'primary'"
                variant="tonal"
                size="38"
              >
                <VIcon :icon="updateIcon[u.action]?.icon ?? 'mdi-information-outline'" />
              </VAvatar>
            </template>
            <VListItemTitle
              class="text-wrap"
              style="font-size: 0.875rem;"
            >
              {{ u.text }}
            </VListItemTitle>
            <VListItemSubtitle>{{ ago(u.at) }}</VListItemSubtitle>
          </VListItem>
        </VList>
        <VCardText
          v-else
          class="text-center text-medium-emphasis py-6"
        >
          No updates yet.
        </VCardText>

        <VDivider />
        <VCardActions>
          <VBtn
            block
            variant="tonal"
            color="primary"
            :to="{ name: 'my-requests' }"
          >
            Open My Requests
          </VBtn>
        </VCardActions>
      </VCard>
    </VMenu>
  </VBtn>
</template>

<style lang="scss" scoped>
.needs-answer {
  background: rgba(var(--v-theme-warning), 0.06);
}
</style>
