// src/utils/versionManager.ts

import { ref } from 'vue';
import type { UpdateChannel } from 'src/types/models';
import { getActiveSettings } from '../composables/useSettings.ts';
import { getApiBaseUrl } from '../composables/useAuth.ts';

const ENV_APP_VERSION = (import.meta as unknown as { env?: { VITE_APP_VERSION?: string } }).env
  ?.VITE_APP_VERSION;
export const APP_VERSION = ENV_APP_VERSION?.trim() || '1.1.0';
const LAST_CHECK_KEY = 'ota-last-check-timestamp';
const LAST_ETAG_KEY = 'ota-last-manifest-etag';
const LAST_APK_ETAG_KEY = 'ota-last-apk-etag';
const APPLIED_OTA_VERSION_KEY = 'ota-applied-web-version';

export type UpdateSeverity = 'none' | 'patch' | 'minor' | 'major';

export interface VersionManifest {
  channel: UpdateChannel;
  latestVersion: string;
  minNativeVersion: string;
  severity: UpdateSeverity;
  releaseDate: string;
  bundleSizeKb: number;
  bundleUrl?: string;
  apkDownloadUrl?: string;
  sha256?: string;
  notes: string[];
}

export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return cap?.isNativePlatform?.() === true;
}

export interface UpdateCheckState {
  checking: boolean;
  lastCheckedAt: number | null;
  availableUpdate: VersionManifest | null;
  silentUpdateApplied: string | null;
  estimatedBytesUsed: number;
}

const updateState = ref<UpdateCheckState>({
  checking: false,
  lastCheckedAt:
    typeof localStorage !== 'undefined'
      ? Number(localStorage.getItem(LAST_CHECK_KEY) || 0) || null
      : null,
  availableUpdate: null,
  silentUpdateApplied:
    typeof localStorage !== 'undefined' ? localStorage.getItem(APPLIED_OTA_VERSION_KEY) : null,
  estimatedBytesUsed: 0,
});

export function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function classifyUpdateSeverity(currentVer: string, targetVer: string): UpdateSeverity {
  if (compareSemver(targetVer, currentVer) <= 0) return 'none';
  const [cMaj = 0, cMin = 0] = currentVer.split('.').map((n) => parseInt(n, 10) || 0);
  const [tMaj = 0, tMin = 0] = targetVer.split('.').map((n) => parseInt(n, 10) || 0);
  if (tMaj > cMaj) return 'major';
  if (tMin > cMin) return 'minor';
  return 'patch';
}

/**
 * Determina si debemos omitir el chequeo automático para ahorrar datos móviles.
 */
export function shouldThrottleAutoCheck(now = Date.now()): boolean {
  const settings = getActiveSettings();
  const lastCheck = updateState.value.lastCheckedAt;
  if (!lastCheck) return false;

  // En modo ahorro de datos chequea máximo 1 vez cada 24 horas; normal cada 4 horas
  const minIntervalMs = settings.dataSaverMode ? 24 * 60 * 60 * 1000 : 4 * 60 * 60 * 1000;
  return now - lastCheck < minIntervalMs;
}

export function getEffectiveVersion(): string {
  const applied = updateState.value.silentUpdateApplied;
  if (applied && compareSemver(applied, APP_VERSION) > 0) {
    return applied;
  }
  return APP_VERSION;
}

/**
 * Consulta el manifiesto ligero (< 1 KB) en Cloudflare Workers (cuando hay endpoint configurado)
 * o verifica el Service Worker local sin consumir megas innecesarios.
 */
export async function checkForUpdates(options: { manual?: boolean } = {}): Promise<{
  status: 'up-to-date' | 'throttled' | 'offline' | 'silent-applied' | 'prompt-required';
  manifest?: VersionManifest;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { status: 'offline' };
  }

  if (!options.manual && shouldThrottleAutoCheck()) {
    return { status: 'throttled' };
  }

  const settings = getActiveSettings();
  updateState.value.checking = true;

  try {
    const now = Date.now();
    updateState.value.lastCheckedAt = now;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LAST_CHECK_KEY, String(now));
    }

    // Consultar manifiesto con ETag (HTTP 304 ~200 bytes) usando la URL configurada por entorno
    const baseUrl = getApiBaseUrl();
    const isNative = isNativeAndroidApp();
    if (baseUrl.startsWith('http')) {
      const url = isNative
        ? `${baseUrl}/api/latest-apk.json`
        : `${baseUrl}/api/version-manifest.json?channel=${encodeURIComponent(settings.updateChannel)}`;
      const etagStorageKey = isNative ? LAST_APK_ETAG_KEY : LAST_ETAG_KEY;
      const headers: Record<string, string> = { Accept: 'application/json' };
      const cachedEtag =
        typeof localStorage !== 'undefined' ? localStorage.getItem(etagStorageKey) : null;
      if (cachedEtag) {
        headers['If-None-Match'] = cachedEtag;
      }

      const response = await fetch(url, { method: 'GET', headers, cache: 'no-cache' });
      updateState.value.estimatedBytesUsed += 350;

      if (response.status === 304) {
        return { status: 'up-to-date' };
      }

      if (response.ok) {
        const etag = response.headers.get('ETag');
        if (etag && typeof localStorage !== 'undefined') {
          localStorage.setItem(etagStorageKey, etag);
        }

        const manifest = (await response.json()) as VersionManifest;
        const currentVer = isNative ? APP_VERSION : getEffectiveVersion();
        const severity = classifyUpdateSeverity(currentVer, manifest.latestVersion);

        if (severity === 'none') {
          updateState.value.availableUpdate = null;
          return { status: 'up-to-date' };
        }

        manifest.severity = severity;

        // En Android nativo (APK), siempre avisar para que el usuario descargue e instale el APK
        if (isNative) {
          updateState.value.availableUpdate = manifest;
          return { status: 'prompt-required', manifest };
        }

        // En Web: parches menores se aplican silenciosamente vía Service Worker
        if (severity === 'patch' && settings.autoSilentUpdates) {
          await applyInAppUpdate(manifest, { silent: true });
          return { status: 'silent-applied', manifest };
        }

        // Actualizaciones mayores o nuevas funciones: se notifica dentro de la app
        updateState.value.availableUpdate = manifest;
        return { status: 'prompt-required', manifest };
      }
    }

    // Si corre como Web/PWA, refrescar Service Worker si está registrado
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        await registration.update();
      }
    }

    return { status: 'up-to-date' };
  } catch {
    return { status: 'offline' };
  } finally {
    updateState.value.checking = false;
  }
}

/**
 * Aplica una actualización Web/OTA dentro de la app sin descargar ni abrir ningún APK.
 */
export async function applyInAppUpdate(
  manifest: VersionManifest,
  options: { silent?: boolean } = {},
): Promise<boolean> {
  try {
    if (isNativeAndroidApp() && manifest.apkDownloadUrl && typeof window !== 'undefined') {
      const opened = window.open(manifest.apkDownloadUrl, '_system');
      if (!opened) {
        window.open(manifest.apkDownloadUrl, '_blank');
      }
      updateState.value.availableUpdate = null;
      return true;
    }

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration?.waiting) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    }

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(APPLIED_OTA_VERSION_KEY, manifest.latestVersion);
    }
    updateState.value.silentUpdateApplied = manifest.latestVersion;
    updateState.value.availableUpdate = null;

    if (!options.silent && typeof window !== 'undefined') {
      window.location.reload();
    }
    return true;
  } catch {
    return false;
  }
}

export function useVersionManager() {
  return {
    appVersion: APP_VERSION,
    updateState,
    getEffectiveVersion,
    checkForUpdates,
    applyInAppUpdate,
  };
}
