<template>
  <q-page class="q-pa-md">
    <div class="q-mb-md">
      <div class="text-h5 text-weight-bold">{{ $t('account.title') }}</div>
      <div class="text-caption text-grey-6">{{ $t('account.subtitle') }}</div>
    </div>

    <!-- Vista SIN SESIÓN: Login / Registro opcional centrado y limpio -->
    <div v-if="!isAuthenticated" class="column items-center q-mt-sm">
      <div style="width: 100%; max-width: 460px">
        <q-banner
          rounded
          dense
          class="kpi-pill--info q-pa-sm q-mb-md"
          style="border: 1px solid rgba(2, 132, 199, 0.25); border-radius: 12px"
        >
          <template v-slot:avatar>
            <q-icon name="cloud_off" color="info" size="20px" />
          </template>
          <span class="text-caption">{{ $t('account.optionalBanner') }}</span>
        </q-banner>

        <q-card flat bordered style="border-radius: 14px">
          <q-tabs
            v-model="authTab"
            dense
            active-color="primary"
            indicator-color="primary"
            align="justify"
          >
            <q-tab name="login" :label="$t('account.loginTab')" no-caps />
            <q-tab name="register" :label="$t('account.registerTab')" no-caps />
          </q-tabs>
          <q-separator />

          <q-tab-panels v-model="authTab" animated>
            <!-- Login -->
            <q-tab-panel name="login" class="q-pa-md">
              <q-form @submit.prevent="handleLogin" class="q-gutter-sm">
                <q-input
                  v-model="loginForm.email"
                  :label="$t('account.email')"
                  type="email"
                  outlined
                  dense
                  hide-bottom-space
                  :rules="[(v) => !!v || 'Requerido']"
                />
                <q-input
                  v-model="loginForm.password"
                  :label="$t('account.password')"
                  type="password"
                  outlined
                  dense
                  hide-bottom-space
                  :rules="[(v) => !!v || 'Requerido']"
                />

                <q-btn
                  type="submit"
                  color="primary"
                  icon="login"
                  :label="$t('account.loginBtn')"
                  class="full-width q-mt-sm"
                  :loading="isSubmitting"
                />
              </q-form>
            </q-tab-panel>

            <!-- Registro -->
            <q-tab-panel name="register" class="q-pa-md">
              <q-form @submit.prevent="handleRegister" class="q-gutter-sm">
                <q-input
                  v-model="registerForm.name"
                  :label="$t('account.fullName')"
                  outlined
                  dense
                  hide-bottom-space
                  :rules="[(v) => !!v || 'Requerido']"
                />
                <q-input
                  v-model="registerForm.email"
                  :label="$t('account.email')"
                  type="email"
                  outlined
                  dense
                  hide-bottom-space
                  :rules="[(v) => !!v || 'Requerido']"
                />
                <q-input
                  v-model="registerForm.password"
                  :label="$t('account.password')"
                  type="password"
                  outlined
                  dense
                  hide-bottom-space
                  :rules="[(v) => (v && v.length >= 6) || 'Mínimo 6 caracteres']"
                />

                <q-checkbox
                  v-model="registerForm.hasInvite"
                  :label="$t('account.hasInvite')"
                  dense
                />

                <q-input
                  v-if="registerForm.hasInvite"
                  v-model="registerForm.inviteCode"
                  :label="$t('account.inviteCode')"
                  outlined
                  dense
                />
                <q-input
                  v-else
                  v-model="registerForm.businessName"
                  :label="$t('account.businessName')"
                  outlined
                  dense
                />

                <q-btn
                  type="submit"
                  color="secondary"
                  icon="person_add"
                  :label="$t('account.registerBtn')"
                  class="full-width q-mt-sm"
                  :loading="isSubmitting"
                />
              </q-form>
            </q-tab-panel>
          </q-tab-panels>
        </q-card>
      </div>
    </div>

    <!-- Vista CON SESIÓN: Perfil, Empresa, Migración Local->Nube, Sync y Equipo -->
    <div v-else class="row q-col-gutter-md">
      <!-- Asistente de Migración Local -> Nube (si hay datos sin migrar) -->
      <div v-if="showMigrationBanner" class="col-12">
        <q-card flat bordered style="border-color: var(--q-primary)">
          <q-card-section class="row items-center justify-between q-gutter-sm">
            <div class="col-12 col-md-8 row items-center no-wrap q-gutter-x-md">
              <div class="soft-icon-box kpi-pill--primary" style="width: 44px; height: 44px">
                <q-icon name="cloud_upload" size="24px" />
              </div>
              <div>
                <div class="text-subtitle1 text-weight-bold">
                  {{ $t('account.migrationTitle') }}
                </div>
                <div class="text-caption text-grey-7">
                  {{
                    $t('account.migrationDesc', {
                      total: localSummary.total,
                      products: localSummary.products,
                      sales: localSummary.sales,
                      expenses: localSummary.expenses,
                    })
                  }}
                </div>
              </div>
            </div>
            <div class="col-12 col-md-auto row q-gutter-sm">
              <q-btn
                flat
                no-caps
                color="negative"
                icon="cloud_download"
                label="Descartar locales y usar nube"
                :loading="isSyncing"
                @click="handleDiscardLocalAndPull"
              />
              <q-btn
                color="primary"
                icon="cloud_upload"
                :label="$t('account.migrateBtn')"
                :loading="isSyncing"
                @click="handleFullMigration"
              />
            </div>
          </q-card-section>
        </q-card>
      </div>

      <!-- Tarjeta de Usuario y Empresa Activa -->
      <div class="col-12 col-md-6">
        <q-card flat bordered class="full-height">
          <q-card-section class="row items-center justify-between q-pb-sm">
            <div class="row items-center q-gutter-x-sm">
              <div class="soft-icon-box kpi-pill--primary">
                <q-icon name="account_circle" size="22px" />
              </div>
              <div>
                <div class="text-subtitle1 text-weight-bold">{{ session?.user.name }}</div>
                <div class="text-caption text-grey-6">{{ session?.user.email }}</div>
              </div>
            </div>
            <q-btn
              flat
              dense
              no-caps
              color="negative"
              icon="logout"
              :label="$t('account.logoutBtn')"
              @click="handleLogout"
            />
          </q-card-section>

          <q-separator />

          <q-card-section class="q-gutter-sm">
            <q-select
              v-if="session && session.businesses.length > 0"
              :model-value="activeBusiness?.business_id"
              :options="
                session.businesses.map((b) => ({
                  label: b.business_name,
                  value: b.business_id,
                }))
              "
              :label="$t('account.activeBusiness')"
              outlined
              dense
              emit-value
              map-options
              @update:model-value="handleBusinessSwitch"
            />

            <div class="row items-center justify-between q-pt-xs">
              <span class="text-caption text-grey-6">{{ $t('account.roleLabel') }}:</span>
              <span class="kpi-pill kpi-pill--accent">
                <strong>{{ $t(`account.roles.${activeRole}`) }}</strong>
              </span>
            </div>
          </q-card-section>
        </q-card>
      </div>

      <!-- Tarjeta de Sincronización Delta -->
      <div class="col-12 col-md-6">
        <q-card flat bordered class="full-height column justify-between">
          <q-card-section>
            <div class="row items-center q-gutter-x-sm q-mb-sm">
              <div class="soft-icon-box kpi-pill--positive">
                <q-icon name="sync" size="22px" />
              </div>
              <div class="text-subtitle1 text-weight-bold">
                {{ $t('account.syncCardTitle') }}
              </div>
            </div>
            <div class="text-caption text-grey-6">
              <span v-if="lastSyncTimestamp > 0">
                {{
                  $t('account.lastSync', {
                    date: formatDate(lastSyncTimestamp, 'DD/MM/YYYY HH:mm'),
                  })
                }}
              </span>
              <span v-else>{{ $t('account.neverSynced') }}</span>
            </div>
          </q-card-section>

          <q-card-actions vertical class="q-pa-md q-gutter-y-xs">
            <q-btn
              color="positive"
              icon="sync"
              :label="$t('account.syncNow')"
              class="full-width"
              :loading="isSyncing"
              :disable="!canModifyData && lastSyncTimestamp > 0"
              @click="handleSyncNow"
            />
            <q-btn
              flat
              dense
              no-caps
              color="primary"
              icon="cloud_download"
              label="Re-descargar todo desde la nube"
              class="full-width"
              :loading="isSyncing"
              @click="handleForceFullPull"
            />
          </q-card-actions>
        </q-card>
      </div>

      <!-- Gestión de Equipo e Invitaciones (solo Dueño) -->
      <div v-if="canManageTeam" class="col-12">
        <q-card flat bordered>
          <q-card-section class="q-pb-sm">
            <div class="text-subtitle1 text-weight-bold">{{ $t('account.teamTitle') }}</div>
            <div class="text-caption text-grey-6">{{ $t('account.teamDesc') }}</div>
          </q-card-section>

          <q-card-section class="q-pt-none">
            <div class="row q-col-gutter-sm items-center q-mb-md">
              <div class="col-12 col-sm-5">
                <q-select
                  v-model="inviteRole"
                  :options="[
                    { label: $t('account.roles.seller'), value: 'seller' },
                    { label: $t('account.roles.viewer'), value: 'viewer' },
                  ]"
                  :label="$t('account.inviteRole')"
                  outlined
                  dense
                  emit-value
                  map-options
                />
              </div>
              <div class="col-12 col-sm-auto">
                <q-btn
                  color="primary"
                  icon="confirmation_number"
                  :label="$t('account.generateCode')"
                  :loading="isGeneratingInvite"
                  @click="handleGenerateInvite"
                />
              </div>
              <div v-if="generatedInviteCode" class="col-12 col-sm-auto row items-center q-gutter-xs">
                <span class="kpi-pill kpi-pill--primary" style="font-size: 0.9rem">
                  <strong>{{ generatedInviteCode }}</strong>
                </span>
                <q-btn
                  flat
                  dense
                  no-caps
                  color="primary"
                  icon="content_copy"
                  :label="$t('account.copyCode')"
                  @click="copyInviteCode"
                />
              </div>
            </div>

            <q-list v-if="members.length > 0" bordered separator class="rounded-borders">
              <q-item v-for="member in members" :key="member.user_id">
                <q-item-section>
                  <q-item-label class="text-weight-medium">{{ member.name }}</q-item-label>
                  <q-item-label caption>{{ member.email }}</q-item-label>
                </q-item-section>
                <q-item-section side>
                  <span class="kpi-pill kpi-pill--neutral">
                    {{ $t(`account.roles.${member.role}`) }}
                  </span>
                </q-item-section>
                <q-item-section side v-if="member.user_id !== session?.user.id">
                  <q-btn
                    flat
                    round
                    dense
                    size="sm"
                    color="negative"
                    icon="person_remove"
                    @click="handleRemoveMember(member.user_id)"
                  />
                </q-item-section>
              </q-item>
            </q-list>
          </q-card-section>
        </q-card>
      </div>
    </div>
    <!-- Diálogo de seguridad al iniciar sesión o unirse con datos locales previos -->
    <q-dialog v-model="isLocalDataConflictDialogVisible" persistent>
      <q-card style="min-width: 320px; max-width: 480px; border-radius: 14px">
        <q-card-section class="row items-center q-pb-sm">
          <q-icon name="warning_amber" color="warning" size="md" class="q-mr-sm" />
          <div class="text-h6">Datos locales detectados</div>
        </q-card-section>

        <q-card-section class="q-pt-none text-body2">
          <p class="q-mb-sm">
            Este dispositivo tiene <strong>{{ localSummary.total }} registros locales</strong>
            ({{ localSummary.products }} productos, {{ localSummary.sales }} ventas,
            {{ localSummary.expenses }} gastos).
          </p>
          <p class="q-mb-none text-grey-7">
            Si iniciaste sesión en una cuenta existente o te uniste a una organización, te
            recomendamos usar los datos de la nube para evitar mezclar o duplicar información.
          </p>
        </q-card-section>

        <q-card-actions vertical align="stretch" class="q-px-md q-pb-md q-gutter-y-sm">
          <q-btn
            unelevated
            no-caps
            color="primary"
            icon="cloud_download"
            label="Usar solo datos de la nube (Descartar locales)"
            :loading="isSyncing"
            @click="handleDiscardLocalAndPull"
          />
          <q-btn
            v-if="canModifyData"
            outline
            no-caps
            color="secondary"
            icon="merge_type"
            label="Mantener locales y combinar con la nube"
            :loading="isSyncing"
            @click="handleKeepLocalAndMerge"
          />
          <q-btn
            flat
            no-caps
            color="grey-7"
            icon="logout"
            label="Cancelar y mantener solo local (Cerrar sesión)"
            @click="handleCancelConflictAndLogout"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useAuth, type BusinessMember } from 'src/composables/useAuth';
import { useSettings } from 'src/composables/useSettings';
import {
  getLastSyncedAt,
  getLocalDataSummary,
  isBusinessMigrated,
  logoutAndPurgeIfInvited,
  resetAndPullFromCloud,
  syncWithCloud,
  type LocalDataSummary,
} from 'src/utils/cloudSyncService';
import { formatDate } from 'src/utils/formatters';
import { showErrorNotification, showSuccessNotification } from 'src/utils/notifications';

const {
  session,
  isAuthenticated,
  activeBusiness,
  activeRole,
  canManageTeam,
  canModifyData,
  setActiveBusiness,
  register,
  login,
  logout,
  fetchMembers,
  createInvite,
  removeMember,
} = useAuth();

const { settings } = useSettings();

const authTab = ref<'login' | 'register'>('login');
const isSubmitting = ref(false);
const isSyncing = ref(false);
const isLocalDataConflictDialogVisible = ref(false);

const loginForm = ref({ email: '', password: '' });
const registerForm = ref({
  name: '',
  email: '',
  password: '',
  businessName: settings.value.businessName || '',
  hasInvite: false,
  inviteCode: '',
});

const localSummary = ref<LocalDataSummary>({
  products: 0,
  expenses: 0,
  transactions: 0,
  sales: 0,
  customers: 0,
  cashClosings: 0,
  total: 0,
});

const lastSyncTimestamp = ref(0);
const members = ref<BusinessMember[]>([]);
const inviteRole = ref<'seller' | 'viewer'>('seller');
const isGeneratingInvite = ref(false);
const generatedInviteCode = ref('');

const showMigrationBanner = computed(() => {
  const bId = activeBusiness.value?.business_id;
  if (!bId || !canModifyData.value) return false;
  return localSummary.value.total > 0 && !isBusinessMigrated(bId) && lastSyncTimestamp.value === 0;
});

async function refreshStatus() {
  localSummary.value = await getLocalDataSummary();
  const bId = activeBusiness.value?.business_id;
  if (bId) {
    lastSyncTimestamp.value = getLastSyncedAt(bId);
    if (canManageTeam.value) {
      try {
        members.value = await fetchMembers(bId);
      } catch {
        members.value = [];
      }
    }
  }
}

onMounted(() => {
  void refreshStatus();
});

watch(activeBusiness, () => {
  void refreshStatus();
});

async function handleLogin() {
  isSubmitting.value = true;
  try {
    await login(loginForm.value);
    showSuccessNotification('Sesión iniciada con éxito.');
    await refreshStatus();
    if (localSummary.value.total > 0) {
      isLocalDataConflictDialogVisible.value = true;
    }
  } catch (err) {
    showErrorNotification(err instanceof Error ? err.message : 'Error al iniciar sesión.');
  } finally {
    isSubmitting.value = false;
  }
}

async function handleRegister() {
  isSubmitting.value = true;
  try {
    await register({
      name: registerForm.value.name,
      email: registerForm.value.email,
      password: registerForm.value.password,
      ...(registerForm.value.hasInvite
        ? { inviteCode: registerForm.value.inviteCode }
        : { businessName: registerForm.value.businessName }),
    });
    showSuccessNotification('Cuenta creada con éxito.');
    await refreshStatus();
    if (registerForm.value.hasInvite && localSummary.value.total > 0) {
      isLocalDataConflictDialogVisible.value = true;
    }
  } catch (err) {
    showErrorNotification(err instanceof Error ? err.message : 'Error al crear la cuenta.');
  } finally {
    isSubmitting.value = false;
  }
}

async function handleLogout() {
  const { purgedLocalData } = await logoutAndPurgeIfInvited();
  members.value = [];
  generatedInviteCode.value = '';
  localSummary.value = await getLocalDataSummary();
  showSuccessNotification(
    purgedLocalData
      ? 'Sesión cerrada. Se limpiaron los datos de la organización en este dispositivo.'
      : 'Sesión cerrada. La app continúa funcionando en modo local.',
  );
}

function handleBusinessSwitch(businessId: string) {
  setActiveBusiness(businessId);
}

async function handleFullMigration() {
  isSyncing.value = true;
  try {
    const res = await syncWithCloud({ forceFullPush: true });
    showSuccessNotification(
      `Migración completada: ${res.pushed} registros subidos a la nube.`,
    );
    await refreshStatus();
  } catch (err) {
    showErrorNotification(err instanceof Error ? err.message : 'Error al migrar datos.');
  } finally {
    isSyncing.value = false;
  }
}

async function handleDiscardLocalAndPull() {
  isSyncing.value = true;
  try {
    const res = await resetAndPullFromCloud();
    isLocalDataConflictDialogVisible.value = false;
    showSuccessNotification(
      `Datos locales reemplazados. Descargados ${res.pulled} registros de la nube.`,
    );
    await refreshStatus();
  } catch (err) {
    showErrorNotification(
      err instanceof Error ? err.message : 'Error al descargar datos de la nube.',
    );
  } finally {
    isSyncing.value = false;
  }
}

async function handleForceFullPull() {
  await handleDiscardLocalAndPull();
}

async function handleKeepLocalAndMerge() {
  await handleFullMigration();
  isLocalDataConflictDialogVisible.value = false;
}

function handleCancelConflictAndLogout() {
  isLocalDataConflictDialogVisible.value = false;
  logout();
  members.value = [];
  generatedInviteCode.value = '';
  showSuccessNotification('Inicio de sesión cancelado. Tus datos locales se mantienen intactos.');
}

async function handleSyncNow() {
  isSyncing.value = true;
  try {
    const res = await syncWithCloud();
    showSuccessNotification(
      `Sincronizado: ${res.pushed} enviados · ${res.pulled} recibidos.`,
    );
    await refreshStatus();
  } catch (err) {
    showErrorNotification(err instanceof Error ? err.message : 'Error al sincronizar.');
  } finally {
    isSyncing.value = false;
  }
}

async function handleGenerateInvite() {
  const bId = activeBusiness.value?.business_id;
  if (!bId) return;
  isGeneratingInvite.value = true;
  try {
    const res = await createInvite(bId, inviteRole.value);
    generatedInviteCode.value = res.code;
    showSuccessNotification(`Código generado: ${res.code}`);
  } catch (err) {
    showErrorNotification(err instanceof Error ? err.message : 'Error al generar código.');
  } finally {
    isGeneratingInvite.value = false;
  }
}

async function copyInviteCode() {
  if (!generatedInviteCode.value) return;
  await navigator.clipboard.writeText(generatedInviteCode.value);
  showSuccessNotification('Código copiado.');
}

async function handleRemoveMember(userId: string) {
  const bId = activeBusiness.value?.business_id;
  if (!bId) return;
  try {
    await removeMember(bId, userId);
    showSuccessNotification('Miembro removido.');
    await refreshStatus();
  } catch (err) {
    showErrorNotification(err instanceof Error ? err.message : 'Error al remover miembro.');
  }
}
</script>
