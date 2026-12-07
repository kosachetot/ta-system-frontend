<script lang="ts" setup>
import Logo from '@/components/Logo.vue'
import IncomingBell from '@/components/IncomingBell.vue'
import MyNotificationsBell from '@/components/MyNotificationsBell.vue'
import NavUserProfileMenu from '@/components/NavUserProfileMenu.vue'
import { isIct, isViewingAsEmployee, setViewAsEmployee } from '@/utils/auth'
import ThemeSwitcher from '@/components/ThemeSwitcher.vue'
import { useAppConfig } from '@/composable/useAppConfig'
import { appConfig } from '@appConfig'

interface Emit {
  (e: 'update:isDrawerOpen', value: boolean): void
}

const props = defineProps<{
  isDrawerOpen: boolean
}>()

const emit = defineEmits<Emit>()
const { navigationMenu, isNavbarFixed } = useAppConfig()

// The navbar is created after login, so the role is known here
const showBell = isIct()
const viewingAsEmployee = isViewingAsEmployee()
</script>

<template>
  <VAppBar
    class="layout-navbar"
    :absolute="!isNavbarFixed"
  >
    <div class="navbar-wrapper">
      <!-- small screen navigation drawer toggler -->
      <VAppBarNavIcon
        v-show="$vuetify.display.mdAndDown"
        class="ms-n2"
        @click="emit('update:isDrawerOpen', !props.isDrawerOpen)"
      />

      <RouterLink
        v-if="navigationMenu === 'horizontal' && $vuetify.display.lgAndUp"
        to="/"
        class="text-primary d-flex align-center gap-1"
      >
        <Logo />
        <h6 class="text-h6 font-weight-bold text-gradient">
          {{ appConfig.title.value }}
        </h6>
      </RouterLink>

      <template v-if="navigationMenu === 'vertical'">
        <!-- ThemeSwitcher -->
        <ThemeSwitcher />
      </template>

      <VSpacer />

      <template v-if="navigationMenu === 'horizontal'">
        <!-- ThemeSwitcher -->
        <ThemeSwitcher />
      </template>

      <!-- Reminder that the testing switch is on -->
      <VChip
        v-if="viewingAsEmployee"
        color="warning"
        prepend-icon="mdi-account-switch-outline"
        append-icon="mdi-close"
        class="me-3"
        @click="setViewAsEmployee(false)"
      >
        Testing: viewing as employee
      </VChip>

      <!-- New employee requests (ICT staff only) -->
      <IncomingBell v-if="showBell" />

      <!-- Updates on the employee's own requests (everyone else) -->
      <MyNotificationsBell v-else />

      <!-- user menu -->
      <NavUserProfileMenu />
    </div>
  </VAppBar>
</template>
