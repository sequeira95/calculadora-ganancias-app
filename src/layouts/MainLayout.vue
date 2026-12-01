<template>
  <q-layout view="lHh Lpr lFf">
    <!-- Header Moderno (v2): limpio, blanco/slate con borde sutil -->
    <!-- Header Clásico (v1): barra de color tradicional -->
    <q-header
      :elevated="!isModernMode"
      :bordered="isModernMode"
      :class="
        isModernMode
          ? $q.dark.isActive
            ? 'bg-dark text-grey-2'
            : 'bg-white text-grey-9'
          : 'bg-primary text-white'
      "
    >
      <q-toolbar>
        <q-btn
          flat
          dense
          round
          icon="menu"
          aria-label="Menu"
          @click="toggleLeftDrawer"
          :class="isModernMode ? 'lt-md' : 'lt-md'"
        />

        <q-toolbar-title class="row items-center no-wrap q-gutter-x-sm">
          <div
            v-if="isModernMode"
            class="soft-icon-box bg-primary text-white"
            style="width: 32px; height: 32px; border-radius: 9px"
          >
            <q-icon name="trending_up" size="18px" />
          </div>
          <span class="ellipsis text-weight-bold">
            {{ settings.businessName || 'Calculadora de Ganancias' }}
          </span>
        </q-toolbar-title>

        <!-- Píldora rápida de Tasa de Cambio (escritorio/tablet) -->
        <q-btn
          v-if="settings.enableMultiCurrency && $q.screen.gt.xs"
          flat
          dense
          no-caps
          icon="currency_exchange"
          :label="`1 = ${settings.exchangeRate} ${settings.secondaryCurrencySymbol}`"
          class="q-mr-xs"
        >
          <q-tooltip>Haz clic para actualizar la tasa de cambio rápidamente</q-tooltip>
          <q-popup-proxy cover transition-show="scale" transition-hide="scale">
            <q-card style="min-width: 240px" class="q-pa-sm">
              <div class="text-subtitle2 q-mb-xs">Actualizar Tasa del Día</div>
              <q-input
                v-model.number="settings.exchangeRate"
                type="number"
                step="0.01"
                min="0.0001"
                :suffix="settings.secondaryCurrencySymbol"
                outlined
                dense
                autofocus
                @update:model-value="
                  (val) => saveSettings({ exchangeRate: Math.max(0.0001, Number(val) || 1) })
                "
              />
              <div class="text-right q-mt-xs">
                <q-btn flat dense no-caps color="primary" :label="$t('common.done')" v-close-popup />
              </div>
            </q-card>
          </q-popup-proxy>
        </q-btn>

        <!-- Botón rápido de vista (solo escritorio/tablet) -->
        <q-btn
          v-if="$q.screen.gt.xs"
          flat
          dense
          no-caps
          :color="isModernMode ? 'primary' : 'white'"
          :icon="isModernMode ? 'auto_awesome' : 'layers'"
          :label="isModernMode ? 'Vista v2' : 'Vista Clásica v1'"
          class="q-mr-xs"
          @click="toggleUIMode"
        >
          <q-tooltip>
            Alternar entre Vista Clásica (v1) y Vista Comercial Moderna (v2)
          </q-tooltip>
        </q-btn>

        <q-btn
          v-if="updateState.availableUpdate"
          flat
          dense
          no-caps
          color="warning"
          icon="system_update"
          :label="$q.screen.gt.xs ? `Actualizar a v${updateState.availableUpdate.latestVersion}` : ''"
          class="q-mr-xs"
          @click="isUpdateDialogVisible = true"
        />

        <!-- Idioma y Tema directos solo en escritorio/tablet -->
        <q-btn-dropdown
          v-if="$q.screen.gt.xs"
          flat
          dense
          round
          icon="translate"
          aria-label="Cambiar idioma"
        >
          <q-list style="min-width: 150px">
            <q-item-label header>{{ $t('language.label') }}</q-item-label>
            <q-item
              clickable
              v-close-popup
              v-ripple
              :active="currentLanguage === 'es'"
              @click="setLanguage('es')"
            >
              <q-item-section>Español</q-item-section>
              <q-item-section side v-if="currentLanguage === 'es'">
                <q-icon name="check" color="primary" />
              </q-item-section>
            </q-item>
            <q-item
              clickable
              v-close-popup
              v-ripple
              :active="currentLanguage === 'en'"
              @click="setLanguage('en')"
            >
              <q-item-section>English</q-item-section>
              <q-item-section side v-if="currentLanguage === 'en'">
                <q-icon name="check" color="primary" />
              </q-item-section>
            </q-item>
          </q-list>
        </q-btn-dropdown>

        <q-btn-dropdown
          v-if="$q.screen.gt.xs"
          flat
          dense
          round
          icon="palette"
          aria-label="Cambiar tema"
        >
          <q-list style="min-width: 170px">
            <q-item-label header>{{ $t('themes.title') }}</q-item-label>
            <q-item
              clickable
              v-close-popup
              v-ripple
              :active="currentTheme === 'light'"
              @click="applyTheme('light')"
            >
              <q-item-section avatar>
                <q-icon name="wb_sunny" />
              </q-item-section>
              <q-item-section>
                <q-item-label>{{ $t('themes.light') }}</q-item-label>
              </q-item-section>
              <q-item-section side v-if="currentTheme === 'light'">
                <q-icon name="check" color="primary" />
              </q-item-section>
            </q-item>

            <q-item
              clickable
              v-close-popup
              v-ripple
              :active="currentTheme === 'dark'"
              @click="applyTheme('dark')"
            >
              <q-item-section avatar>
                <q-icon name="nights_stay" />
              </q-item-section>
              <q-item-section>
                <q-item-label>{{ $t('themes.dark') }}</q-item-label>
              </q-item-section>
              <q-item-section side v-if="currentTheme === 'dark'">
                <q-icon name="check" color="primary" />
              </q-item-section>
            </q-item>

            <q-item
              clickable
              v-close-popup
              v-ripple
              :active="currentTheme === 'pastel'"
              @click="applyTheme('pastel')"
            >
              <q-item-section avatar>
                <q-icon name="filter_vintage" />
              </q-item-section>
              <q-item-section>
                <q-item-label>{{ $t('themes.pastel') }}</q-item-label>
              </q-item-section>
              <q-item-section side v-if="currentTheme === 'pastel'">
                <q-icon name="check" color="primary" />
              </q-item-section>
            </q-item>
          </q-list>
        </q-btn-dropdown>

        <q-btn
          v-if="$q.screen.gt.xs"
          flat
          dense
          round
          icon="settings"
          aria-label="Configuración"
          to="/settings"
        >
          <q-tooltip>{{ $t('nav.settings') }}</q-tooltip>
        </q-btn>

        <!-- Acceso directo de Sesión / Cuenta en Escritorio/Web -->
        <q-btn
          v-if="$q.screen.gt.xs && !isAuthenticated"
          outline
          dense
          rounded
          no-caps
          :color="isModernMode ? 'primary' : 'white'"
          icon="login"
          :label="$t('app.signIn')"
          to="/account"
          class="q-ml-sm q-px-sm"
        />

        <q-btn-dropdown
          v-else-if="$q.screen.gt.xs && isAuthenticated"
          outline
          dense
          rounded
          no-caps
          :color="isModernMode ? 'primary' : 'white'"
          class="q-ml-sm q-px-xs"
        >
          <template v-slot:label>
            <div class="row items-center no-wrap q-gutter-x-xs">
              <q-avatar
                size="22px"
                :color="isModernMode ? 'primary' : 'white'"
                :text-color="isModernMode ? 'white' : 'primary'"
                class="text-weight-bold"
                style="font-size: 11px"
              >
                {{ userInitial }}
              </q-avatar>
              <span class="ellipsis" style="max-width: 110px">
                {{ session?.user?.name || $t('app.myAccount') }}
              </span>
            </div>
          </template>

          <q-list style="min-width: 220px">
            <q-item-label header class="q-py-xs">
              <div class="text-weight-bold text-body2 ellipsis">
                {{ activeBusiness?.business_name || $t('app.myAccount') }}
              </div>
              <div class="text-caption text-positive row items-center q-gutter-x-xs">
                <q-icon name="cloud_done" size="14px" />
                <span>{{ $t('app.cloudActive') }}</span>
              </div>
            </q-item-label>
            <q-separator />
            <q-item clickable v-close-popup to="/account">
              <q-item-section avatar><q-icon name="manage_accounts" color="primary" /></q-item-section>
              <q-item-section>{{ $t('app.myAccount') }}</q-item-section>
            </q-item>
            <q-item clickable v-close-popup @click="handleHeaderSync" :disable="isHeaderSyncing">
              <q-item-section avatar><q-icon name="sync" color="positive" /></q-item-section>
              <q-item-section>{{ $t('app.syncNow') }}</q-item-section>
            </q-item>
            <q-separator />
            <q-item clickable v-close-popup @click="handleHeaderLogout">
              <q-item-section avatar><q-icon name="logout" color="negative" /></q-item-section>
              <q-item-section class="text-negative">{{ $t('account.logoutBtn') }}</q-item-section>
            </q-item>
          </q-list>
        </q-btn-dropdown>

        <!-- En Móvil: un único menú compacto para dejar espacio limpio al título -->
        <q-btn-dropdown
          v-if="$q.screen.lt.sm"
          flat
          dense
          round
          dropdown-icon="more_vert"
          no-icon-animation
          aria-label="Opciones"
        >
          <q-list style="min-width: 210px">
            <q-item clickable v-close-popup @click="toggleUIMode">
              <q-item-section avatar>
                <q-icon :name="isModernMode ? 'layers' : 'auto_awesome'" color="primary" />
              </q-item-section>
              <q-item-section>
                {{ isModernMode ? 'Cambiar a Vista Clásica v1' : 'Cambiar a Vista Moderna v2' }}
              </q-item-section>
            </q-item>

            <q-item clickable v-close-popup to="/account">
              <q-item-section avatar>
                <q-icon :name="isAuthenticated ? 'cloud_done' : 'account_circle'" />
              </q-item-section>
              <q-item-section>{{ $t('nav.account') }}</q-item-section>
            </q-item>

            <q-item clickable v-close-popup to="/settings">
              <q-item-section avatar>
                <q-icon name="settings" />
              </q-item-section>
              <q-item-section>{{ $t('nav.settings') }}</q-item-section>
            </q-item>

            <q-separator />
            <q-item-label header class="q-py-xs">{{ $t('language.label') }}</q-item-label>
            <q-item clickable v-close-popup :active="currentLanguage === 'es'" @click="setLanguage('es')">
              <q-item-section avatar><q-icon name="translate" size="xs" /></q-item-section>
              <q-item-section>Español</q-item-section>
              <q-item-section side v-if="currentLanguage === 'es'">
                <q-icon name="check" color="primary" size="xs" />
              </q-item-section>
            </q-item>
            <q-item clickable v-close-popup :active="currentLanguage === 'en'" @click="setLanguage('en')">
              <q-item-section avatar><q-icon name="translate" size="xs" /></q-item-section>
              <q-item-section>English</q-item-section>
              <q-item-section side v-if="currentLanguage === 'en'">
                <q-icon name="check" color="primary" size="xs" />
              </q-item-section>
            </q-item>

            <q-separator />
            <q-item-label header class="q-py-xs">{{ $t('themes.title') }}</q-item-label>
            <q-item clickable v-close-popup :active="currentTheme === 'light'" @click="applyTheme('light')">
              <q-item-section avatar><q-icon name="wb_sunny" size="xs" /></q-item-section>
              <q-item-section>{{ $t('themes.light') }}</q-item-section>
              <q-item-section side v-if="currentTheme === 'light'">
                <q-icon name="check" color="primary" size="xs" />
              </q-item-section>
            </q-item>
            <q-item clickable v-close-popup :active="currentTheme === 'dark'" @click="applyTheme('dark')">
              <q-item-section avatar><q-icon name="nights_stay" size="xs" /></q-item-section>
              <q-item-section>{{ $t('themes.dark') }}</q-item-section>
              <q-item-section side v-if="currentTheme === 'dark'">
                <q-icon name="check" color="primary" size="xs" />
              </q-item-section>
            </q-item>
            <q-item clickable v-close-popup :active="currentTheme === 'pastel'" @click="applyTheme('pastel')">
              <q-item-section avatar><q-icon name="filter_vintage" size="xs" /></q-item-section>
              <q-item-section>{{ $t('themes.pastel') }}</q-item-section>
              <q-item-section side v-if="currentTheme === 'pastel'">
                <q-icon name="check" color="primary" size="xs" />
              </q-item-section>
            </q-item>
          </q-list>
        </q-btn-dropdown>
      </q-toolbar>

      <!-- Pestañas superiores solo en Modo Clásico (v1) en Escritorio -->
      <q-tabs v-if="!isModernMode" inline-label class="bg-primary text-white gt-sm">
        <q-route-tab to="/" icon="inventory" :label="$t('nav.inventory')" />
        <q-route-tab to="/expenses" icon="receipt_long" :label="$t('nav.expenses')" />
        <q-route-tab to="/history" icon="history" :label="$t('nav.transactions')" />
        <q-route-tab to="/sales-history" icon="receipt" :label="$t('nav.salesHistory')" />
        <q-route-tab to="/settings" icon="settings" :label="$t('nav.settings')" />
      </q-tabs>
    </q-header>

    <!-- Sidebar SaaS permanente en PC cuando está en Modo Moderno v2, o Drawer móvil -->
    <q-drawer
      v-model="leftDrawerOpen"
      :show-if-above="isModernMode"
      side="left"
      bordered
      :width="245"
      :class="$q.dark.isActive ? 'bg-dark text-grey-2' : 'bg-white text-grey-9'"
    >
      <div class="column no-wrap full-height q-py-sm">
        <q-list padding class="col scroll">
          <q-item-label header class="text-caption text-uppercase text-grey-6 q-px-md">
            {{ isModernMode ? $t('app.mainMenu') : $t('app.classicNav') }}
          </q-item-label>

          <q-item
            v-if="isModernMode && canViewCostsAndProfits"
            clickable
            v-ripple
            to="/dashboard"
            exact
            class="nav-item-modern"
          >
            <q-item-section avatar>
              <q-icon name="dashboard" />
            </q-item-section>
            <q-item-section>{{ $t('nav.dashboardFull') }}</q-item-section>
          </q-item>

          <q-item
            v-if="isModernMode"
            clickable
            v-ripple
            to="/pos"
            exact
            class="nav-item-modern"
          >
            <q-item-section avatar>
              <q-icon name="point_of_sale" />
            </q-item-section>
            <q-item-section>{{ $t('nav.pos') }}</q-item-section>
          </q-item>

          <q-item
            v-if="canViewCostsAndProfits"
            clickable
            v-ripple
            to="/"
            exact
            class="nav-item-modern"
          >
            <q-item-section avatar>
              <q-icon name="inventory_2" />
            </q-item-section>
            <q-item-section>{{ $t('nav.inventory') }}</q-item-section>
          </q-item>

          <q-item
            v-if="canViewCostsAndProfits"
            clickable
            v-ripple
            to="/expenses"
            exact
            class="nav-item-modern"
          >
            <q-item-section avatar>
              <q-icon name="receipt_long" />
            </q-item-section>
            <q-item-section>{{ $t('nav.expenses') }}</q-item-section>
          </q-item>

          <q-item
            v-if="canViewCostsAndProfits"
            clickable
            v-ripple
            to="/history"
            exact
            class="nav-item-modern"
          >
            <q-item-section avatar>
              <q-icon name="history" />
            </q-item-section>
            <q-item-section>{{ $t('nav.transactions') }}</q-item-section>
          </q-item>

          <q-item clickable v-ripple to="/sales-history" exact class="nav-item-modern">
            <q-item-section avatar>
              <q-icon name="receipt" />
            </q-item-section>
            <q-item-section>{{ $t('nav.salesHistory') }}</q-item-section>
          </q-item>

          <q-item v-if="isModernMode" clickable v-ripple to="/customers" exact class="nav-item-modern">
            <q-item-section avatar>
              <q-icon name="groups" />
            </q-item-section>
            <q-item-section>{{ $t('nav.customers') }}</q-item-section>
          </q-item>

          <q-item
            v-if="isModernMode && canViewCostsAndProfits"
            clickable
            v-ripple
            to="/cash-closing"
            exact
            class="nav-item-modern"
          >
            <q-item-section avatar>
              <q-icon name="point_of_sale" />
            </q-item-section>
            <q-item-section>{{ $t('nav.cashClosing') }}</q-item-section>
          </q-item>

          <q-separator class="q-my-sm q-mx-md" />

          <q-item clickable v-ripple to="/settings" exact class="nav-item-modern">
            <q-item-section avatar>
              <q-icon name="settings" />
            </q-item-section>
            <q-item-section>{{ $t('nav.settings') }}</q-item-section>
          </q-item>
        </q-list>

        <!-- Pie del Sidebar: tarjeta de Cuenta/Sesión + estado Local/Nube y versión -->
        <div
          class="q-px-md q-pt-xs"
          style="flex-shrink: 0; padding-bottom: max(14px, env(safe-area-inset-bottom))"
        >
          <!-- Sin sesión: invitación clara a Iniciar sesión / Crear cuenta -->
          <div
            v-if="!isAuthenticated"
            class="q-pa-sm q-mb-sm rounded-borders"
            :class="$q.dark.isActive ? 'bg-grey-9 text-grey-2' : 'bg-blue-1 text-grey-9'"
            style="border-radius: 12px; border: 1px solid rgba(37, 99, 235, 0.18)"
          >
            <div class="row items-center no-wrap q-gutter-x-sm q-mb-xs">
              <q-icon name="cloud_queue" color="primary" size="20px" />
              <div class="col">
                <div class="text-caption text-weight-bold" style="line-height: 1.2">
                  {{ $t('app.cloudSyncTitle') }}
                </div>
                <div class="text-caption text-grey-6" style="font-size: 11px; line-height: 1.2">
                  {{ $t('app.cloudSyncHint') }}
                </div>
              </div>
            </div>
            <q-btn
              unelevated
              dense
              no-caps
              color="primary"
              icon="login"
              :label="$t('app.signIn')"
              to="/account"
              class="full-width q-mt-xs"
              style="border-radius: 8px"
            />
          </div>

          <!-- Con sesión: tarjeta de perfil compacta -->
          <q-item
            v-else
            clickable
            v-ripple
            to="/account"
            class="rounded-borders q-pa-sm q-mb-sm"
            :class="$q.dark.isActive ? 'bg-grey-9 text-grey-2' : 'bg-green-1 text-grey-9'"
            style="border-radius: 12px; border: 1px solid rgba(22, 163, 74, 0.22)"
          >
            <q-item-section avatar style="min-width: 38px">
              <q-avatar size="30px" color="positive" text-color="white" class="text-weight-bold">
                {{ userInitial }}
              </q-avatar>
            </q-item-section>
            <q-item-section>
              <q-item-label class="text-caption text-weight-bold ellipsis">
                {{ session?.user?.name }}
              </q-item-label>
              <q-item-label caption class="ellipsis" style="font-size: 11px">
                {{ activeBusiness?.business_name || $t('app.cloudActive') }}
              </q-item-label>
            </q-item-section>
            <q-item-section side>
              <q-icon name="chevron_right" size="18px" color="grey-6" />
            </q-item-section>
          </q-item>

          <!-- Píldora de estado Local / Nube + versión -->
          <div
            class="q-pa-sm rounded-borders text-caption"
            :class="$q.dark.isActive ? 'bg-grey-9 text-grey-4' : 'bg-grey-2 text-grey-7'"
            style="border-radius: 10px"
          >
            <div class="row items-center justify-between">
              <span class="row items-center">
                <q-icon
                  :name="isAuthenticated ? 'cloud_done' : 'offline_bolt'"
                  color="positive"
                  size="16px"
                  class="q-mr-xs"
                />
                {{ isAuthenticated ? $t('app.cloudActive') : $t('app.localMode') }}
              </span>
              <span class="text-weight-bold">v{{ effectiveVersion }}</span>
            </div>
          </div>
        </div>
      </div>
    </q-drawer>

    <q-page-container>
      <router-view />
    </q-page-container>

    <!-- Bottom Navigation Bar para Móvil (activa en Modo Moderno v2) -->
    <q-footer
      v-if="isModernMode"
      bordered
      class="lt-md"
      :class="$q.dark.isActive ? 'bg-dark text-white' : 'bg-white text-grey-8'"
    >
      <q-tabs
        dense
        no-caps
        active-color="primary"
        indicator-color="primary"
        class="text-caption"
        align="justify"
      >
        <q-route-tab to="/dashboard" icon="dashboard" :label="$t('nav.dashboard')" />
        <q-route-tab to="/pos" icon="point_of_sale" :label="$t('nav.posShort')" />
        <q-route-tab to="/" icon="inventory_2" :label="$t('nav.inventory')" />
        <q-route-tab to="/expenses" icon="receipt_long" :label="$t('nav.expenses')" />
        <q-route-tab to="/sales-history" icon="receipt" :label="$t('nav.invoicesShort')" />
      </q-tabs>
    </q-footer>

    <!-- Modal de Actualización Mayor (sin descargar APK) -->
    <q-dialog v-model="isUpdateDialogVisible">
      <q-card v-if="updateState.availableUpdate" style="min-width: 340px; max-width: 480px">
        <q-card-section class="bg-accent text-white row items-center">
          <q-icon name="system_update" size="md" class="q-mr-sm" />
          <div>
            <div class="text-h6">
              Nueva Versión v{{ updateState.availableUpdate.latestVersion }}
            </div>
            <div class="text-caption">
              <span v-if="updateState.availableUpdate.apkDownloadUrl">
                Nueva versión Android disponible ({{
                  updateState.availableUpdate.bundleSizeKb
                    ? `${(updateState.availableUpdate.bundleSizeKb / 1024).toFixed(1)} MB`
                    : 'APK'
                }}
                · Conserva tus datos)
              </span>
              <span v-else>
                Actualización automática interna ({{ updateState.availableUpdate.bundleSizeKb }} KB ·
                Sin descargar APK)
              </span>
            </div>
          </div>
        </q-card-section>

        <q-card-section>
          <div class="text-subtitle2 q-mb-xs">Novedades incluidas:</div>
          <ul class="q-pl-md q-my-xs">
            <li v-for="(note, idx) in updateState.availableUpdate.notes" :key="idx">
              {{ note }}
            </li>
          </ul>
        </q-card-section>

        <q-card-actions align="right">
          <q-btn flat label="Más tarde" color="grey-7" v-close-popup />
          <q-btn
            color="accent"
            :icon="updateState.availableUpdate.apkDownloadUrl ? 'download' : 'bolt'"
            :label="
              updateState.availableUpdate.apkDownloadUrl ? 'Descargar APK' : 'Actualizar Ahora'
            "
            @click="confirmApplyMajorUpdate"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-layout>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue';
import { useQuasar } from 'quasar';
import { useRouter } from 'vue-router';
import { useTheme } from 'src/composables/useTheme';
import { useSettings } from 'src/composables/useSettings';
import { useLanguage } from 'src/composables/useLanguage';
import { useAuth } from 'src/composables/useAuth';
import { useVersionManager } from 'src/utils/versionManager';
import {
  logoutAndPurgeIfInvited,
  syncWithCloud,
  verifyMembershipOrPurge,
} from 'src/utils/cloudSyncService';
import { showErrorNotification, showSuccessNotification } from 'src/utils/notifications';

const $q = useQuasar();
const router = useRouter();

const leftDrawerOpen = ref(false);
function toggleLeftDrawer() {
  leftDrawerOpen.value = !leftDrawerOpen.value;
}

const { currentTheme, applyTheme } = useTheme();
const { settings, saveSettings } = useSettings();
const { currentLanguage, setLanguage } = useLanguage();
const { session, isAuthenticated, activeBusiness, canViewCostsAndProfits } = useAuth();
const { updateState, getEffectiveVersion, applyInAppUpdate } = useVersionManager();

onMounted(async () => {
  const status = await verifyMembershipOrPurge();
  if (status === 'revoked') {
    showErrorNotification(
      'Tu acceso a la organización fue revocado. Se limpiaron los datos locales por seguridad.',
    );
    void router.push('/account');
  }
});

const userInitial = computed(() => {
  const name = session.value?.user?.name?.trim();
  return name ? name.charAt(0).toUpperCase() : 'U';
});

const isHeaderSyncing = ref(false);
async function handleHeaderSync() {
  isHeaderSyncing.value = true;
  try {
    const res = await syncWithCloud();
    showSuccessNotification(`Sincronización lista (${res.pushed}↑ / ${res.pulled}↓)`);
  } catch (err) {
    showErrorNotification(err instanceof Error ? err.message : 'No se pudo sincronizar');
  } finally {
    isHeaderSyncing.value = false;
  }
}

async function handleHeaderLogout() {
  const { purgedLocalData } = await logoutAndPurgeIfInvited();
  showSuccessNotification(
    purgedLocalData
      ? 'Sesión cerrada. Se limpiaron los datos de la organización en este dispositivo.'
      : 'Sesión cerrada. La app sigue funcionando en Modo Local.',
  );
  if (purgedLocalData) {
    void router.push('/account');
  }
}

const effectiveVersion = computed(() => getEffectiveVersion());
const isModernMode = computed(() => settings.value.uiMode === 'modern-v2');

watch(isModernMode, (modern) => {
  leftDrawerOpen.value = modern ? $q.screen.gt.sm : false;
});

function toggleUIMode() {
  const nextMode = isModernMode.value ? 'classic-v1' : 'modern-v2';
  saveSettings({ uiMode: nextMode });
  showSuccessNotification(
    nextMode === 'modern-v2'
      ? 'Activada Vista Comercial Moderna (v2) con Panel y Punto de Venta.'
      : 'Activada Vista Clásica (v1).',
  );
  if (nextMode === 'modern-v2') {
    void router.push('/dashboard');
  } else {
    void router.push('/');
  }
}

const isUpdateDialogVisible = ref(false);

watch(
  () => updateState.value.availableUpdate,
  (newUpdate) => {
    if (newUpdate) {
      isUpdateDialogVisible.value = true;
    }
  },
);

async function confirmApplyMajorUpdate() {
  if (!updateState.value.availableUpdate) return;
  await applyInAppUpdate(updateState.value.availableUpdate, { silent: false });
}
</script>
