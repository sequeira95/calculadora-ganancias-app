// cloudflare/worker.ts
// Worker de Cloudflare para:
// 1. Manifiesto OTA con soporte ETag / HTTP 304 (~200 bytes)
// 2. Autenticación (PBKDF2 + JWT HMAC-SHA256), Empresas (Multi-tenant), Invitaciones y Roles
// 3. Sincronización incremental (Delta Sync) protegida por JWT y permisos de rol

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

export interface D1DatabaseBinding {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<unknown[]>;
}

export interface Env {
  DB?: D1DatabaseBinding;
  JWT_SECRET?: string;
}

type Role = 'owner' | 'seller' | 'viewer';

interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  exp: number;
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  password_salt: string;
}

interface MembershipBusinessRow {
  business_id: string;
  business_name: string;
  plan: string;
  role: Role;
}

interface InviteRow {
  code: string;
  business_id: string;
  role: Role;
  expires_at: number;
  used_by: string | null;
}

interface OtaReleaseRow {
  channel: string;
  latest_version: string;
  min_native_version: string;
  severity: string;
  release_date: string;
  bundle_size_kb: number;
  bundle_url: string | null;
  sha256: string | null;
  notes_json: string;
  updated_at: number;
}

interface SyncRecordInput {
  entityType: 'product' | 'expense' | 'transaction' | 'sale' | 'customer' | 'cash_closing';
  recordId: string;
  payload: Record<string, unknown>;
  updatedAt: number;
  deleted?: boolean;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, If-None-Match',
  'Access-Control-Expose-Headers': 'ETag',
};

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function hashPassword(password: string, saltHex?: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = saltHex
    ? new Uint8Array(saltHex.match(/.{1,2}/g)!.map((b) => parseInt(b, 16)))
    : crypto.getRandomValues(new Uint8Array(16));
  const salt = Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );

  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );

  const hash = Array.from(new Uint8Array(derived))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return { hash, salt };
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function signJwt(payload: JwtPayload, secret: string): Promise<string> {
  const headerB64 = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const data = `${headerB64}.${payloadB64}`;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyJwt(token: string, secret: string): Promise<JwtPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts as [string, string, string];
  const data = `${headerB64}.${payloadB64}`;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );

  const ok = await crypto.subtle.verify(
    'HMAC',
    key,
    fromBase64Url(sigB64),
    new TextEncoder().encode(data),
  );
  if (!ok) return null;

  const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64))) as JwtPayload;
  if (!parsed.exp || Date.now() > parsed.exp) return null;
  return parsed;
}

async function authenticateRequest(request: Request, env: Env): Promise<JwtPayload | null> {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token || !env.JWT_SECRET) return null;
  return verifyJwt(token, env.JWT_SECRET);
}

async function getUserBusinesses(db: D1DatabaseBinding, userId: string): Promise<MembershipBusinessRow[]> {
  const { results } = await db
    .prepare(
      `SELECT m.business_id, b.name AS business_name, b.plan, m.role
       FROM memberships m
       INNER JOIN businesses b ON b.id = m.business_id
       WHERE m.user_id = ?
       ORDER BY m.created_at ASC`,
    )
    .bind(userId)
    .all<MembershipBusinessRow>();
  return results;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    try {
      // 1. Manifiesto OTA (< 1 KB + ETag HTTP 304)
      if (url.pathname === '/api/version-manifest.json' && request.method === 'GET') {
        const channel = url.searchParams.get('channel') === 'v2-stable' ? 'v2-stable' : 'v1-classic';

        let manifest = {
          channel,
          latestVersion: channel === 'v2-stable' ? '2.0.0' : '1.1.0',
          minNativeVersion: '1.0.0',
          severity: channel === 'v2-stable' ? 'major' : 'patch',
          releaseDate: '2026-11-30',
          bundleSizeKb: channel === 'v2-stable' ? 65 : 18,
          notes:
            channel === 'v2-stable'
              ? [
                  'Nuevo Panel de Control con gráficos diarios',
                  'Punto de Venta (POS), Clientes y Cierre de Caja',
                  'Cuentas en la nube y roles de equipo',
                ]
              : ['Corrección de estabilidad y modo ahorro de megas'],
        };

        if (env.DB) {
          const row = await env.DB.prepare(
            'SELECT * FROM ota_releases WHERE channel = ? LIMIT 1',
          )
            .bind(channel)
            .first<OtaReleaseRow>();

          if (row) {
            manifest = {
              channel: row.channel === 'v2-stable' ? 'v2-stable' : 'v1-classic',
              latestVersion: row.latest_version,
              minNativeVersion: row.min_native_version,
              severity: row.severity,
              releaseDate: row.release_date,
              bundleSizeKb: row.bundle_size_kb,
              notes: JSON.parse(row.notes_json || '[]') as string[],
              ...(row.bundle_url ? { bundleUrl: row.bundle_url } : {}),
              ...(row.sha256 ? { sha256: row.sha256 } : {}),
            };
          }
        }

        const etag = `"${manifest.channel}-${manifest.latestVersion}"`;
        if (request.headers.get('If-None-Match') === etag) {
          return new Response(null, {
            status: 304,
            headers: { ...CORS_HEADERS, ETag: etag, 'Cache-Control': 'public, max-age=300' },
          });
        }

        return jsonResponse(manifest, 200, { ETag: etag, 'Cache-Control': 'public, max-age=300' });
      }

      // 1b. Último APK publicado en GitHub Releases (cacheado 5 min)
      if (url.pathname === '/api/latest-apk.json' && request.method === 'GET') {
        const fallbackUrl =
          'https://github.com/sequeira95/calculadora-ganancias-app/releases/latest/download/CalculadoraGanancias.apk';
        let latestVersion = '1.1.0';
        let releaseDate = '2026-12-01';
        let bundleSizeKb = 0;
        let apkDownloadUrl = fallbackUrl;
        let notes: string[] = ['Mejoras generales de rendimiento y estabilidad'];

        try {
          const ghRes = await fetch(
            'https://api.github.com/repos/sequeira95/calculadora-ganancias-app/releases/latest',
            {
              headers: {
                'User-Agent': 'CalculadoraGanancias-Worker',
                Accept: 'application/vnd.github+json',
              },
              cf: { cacheTtl: 300, cacheEverything: true },
            } as RequestInit,
          );

          if (ghRes.ok) {
            const rel = (await ghRes.json()) as {
              tag_name?: string;
              published_at?: string;
              body?: string;
              assets?: Array<{ name?: string; size?: number; browser_download_url?: string }>;
            };
            if (rel.tag_name) {
              latestVersion = rel.tag_name.replace(/^v/i, '');
            }
            if (rel.published_at) {
              releaseDate = rel.published_at.slice(0, 10);
            }
            const apkAsset =
              rel.assets?.find((a) => a.name === 'CalculadoraGanancias.apk') ||
              rel.assets?.find((a) => a.name?.endsWith('.apk'));
            if (apkAsset?.browser_download_url) {
              apkDownloadUrl = apkAsset.browser_download_url;
            }
            if (apkAsset?.size) {
              bundleSizeKb = Math.round(apkAsset.size / 1024);
            }
            if (rel.body) {
              const parsed = rel.body
                .split('\n')
                .map((line) => line.replace(/^[-*#\s]+/, '').trim())
                .filter((line) => line.length > 0 && !line.startsWith('Descarga directa'))
                .slice(0, 5);
              if (parsed.length > 0) {
                notes = parsed;
              }
            }
          }
        } catch {
          // Mantener fallback si GitHub API falla temporalmente
        }

        const etag = `"apk-${latestVersion}"`;
        if (request.headers.get('If-None-Match') === etag) {
          return new Response(null, {
            status: 304,
            headers: { ...CORS_HEADERS, ETag: etag, 'Cache-Control': 'public, max-age=300' },
          });
        }

        return jsonResponse(
          {
            channel: 'v2-stable',
            latestVersion,
            minNativeVersion: '1.0.0',
            severity: 'minor',
            releaseDate,
            bundleSizeKb,
            apkDownloadUrl,
            notes,
          },
          200,
          { ETag: etag, 'Cache-Control': 'public, max-age=300' },
        );
      }

      if (!env.DB) {
        return jsonResponse({ error: 'Base de datos D1 no vinculada' }, 503);
      }

      // 2. Registro de Usuario + Creación de Empresa o Unión por Código de Invitación
      if (url.pathname === '/api/auth/register' && request.method === 'POST') {
        if (!env.JWT_SECRET) {
          return jsonResponse({ error: 'JWT_SECRET no configurado en el Worker' }, 500);
        }

        const body = (await request.json()) as {
          email?: string;
          password?: string;
          name?: string;
          businessName?: string;
          inviteCode?: string;
        };

        const email = (body.email || '').trim().toLowerCase();
        const password = body.password || '';
        const name = (body.name || '').trim();
        const businessName = (body.businessName || '').trim() || `Negocio de ${name || email}`;
        const inviteCode = (body.inviteCode || '').trim().toUpperCase();

        if (!email || password.length < 6 || !name) {
          return jsonResponse(
            { error: 'Nombre, correo válido y contraseña (mínimo 6 caracteres) son requeridos.' },
            400,
          );
        }

        const existingUser = await env.DB.prepare('SELECT id FROM users WHERE email = ? LIMIT 1')
          .bind(email)
          .first<{ id: string }>();

        if (existingUser) {
          return jsonResponse({ error: 'Este correo ya está registrado.' }, 409);
        }

        const now = Date.now();
        const userId = crypto.randomUUID();
        const { hash, salt } = await hashPassword(password);

        if (inviteCode) {
          const invite = await env.DB.prepare(
            'SELECT * FROM invites WHERE code = ? AND used_by IS NULL LIMIT 1',
          )
            .bind(inviteCode)
            .first<InviteRow>();

          if (!invite || invite.expires_at < now) {
            return jsonResponse({ error: 'Código de invitación inválido o expirado.' }, 400);
          }

          await env.DB.batch([
            env.DB.prepare(
              'INSERT INTO users (id, email, name, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            ).bind(userId, email, name, hash, salt, now),
            env.DB.prepare(
              'INSERT INTO memberships (id, business_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)',
            ).bind(crypto.randomUUID(), invite.business_id, userId, invite.role, now),
            env.DB.prepare('UPDATE invites SET used_by = ? WHERE code = ?').bind(userId, inviteCode),
          ]);
        } else {
          const businessId = crypto.randomUUID();
          await env.DB.batch([
            env.DB.prepare(
              'INSERT INTO users (id, email, name, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            ).bind(userId, email, name, hash, salt, now),
            env.DB.prepare(
              'INSERT INTO businesses (id, name, owner_user_id, plan, created_at) VALUES (?, ?, ?, ?, ?)',
            ).bind(businessId, businessName, userId, 'pro', now),
            env.DB.prepare(
              'INSERT INTO memberships (id, business_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)',
            ).bind(crypto.randomUUID(), businessId, userId, 'owner', now),
          ]);
        }

        const businesses = await getUserBusinesses(env.DB, userId);
        const token = await signJwt(
          { sub: userId, email, name, exp: now + 30 * 24 * 60 * 60 * 1000 },
          env.JWT_SECRET,
        );

        return jsonResponse({
          token,
          user: { id: userId, email, name },
          businesses,
          activeBusinessId: businesses[0]?.business_id || null,
        });
      }

      // 3. Inicio de Sesión
      if (url.pathname === '/api/auth/login' && request.method === 'POST') {
        if (!env.JWT_SECRET) {
          return jsonResponse({ error: 'JWT_SECRET no configurado en el Worker' }, 500);
        }

        const body = (await request.json()) as { email?: string; password?: string };
        const email = (body.email || '').trim().toLowerCase();
        const password = body.password || '';

        const user = await env.DB.prepare('SELECT * FROM users WHERE email = ? LIMIT 1')
          .bind(email)
          .first<UserRow>();

        if (!user) {
          return jsonResponse({ error: 'Correo o contraseña incorrectos.' }, 401);
        }

        const { hash } = await hashPassword(password, user.password_salt);
        if (!constantTimeEqual(hash, user.password_hash)) {
          return jsonResponse({ error: 'Correo o contraseña incorrectos.' }, 401);
        }

        const businesses = await getUserBusinesses(env.DB, user.id);
        const token = await signJwt(
          {
            sub: user.id,
            email: user.email,
            name: user.name,
            exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
          },
          env.JWT_SECRET,
        );

        return jsonResponse({
          token,
          user: { id: user.id, email: user.email, name: user.name },
          businesses,
          activeBusinessId: businesses[0]?.business_id || null,
        });
      }

      // Rutas protegidas por JWT
      const authUser = await authenticateRequest(request, env);
      if (!authUser) {
        return jsonResponse({ error: 'Sesión no válida o expirada.' }, 401);
      }

      // 4. Perfil actual y empresas
      if (url.pathname === '/api/auth/me' && request.method === 'GET') {
        const businesses = await getUserBusinesses(env.DB, authUser.sub);
        return jsonResponse({
          user: { id: authUser.sub, email: authUser.email, name: authUser.name },
          businesses,
        });
      }

      // 5. Gestión de Equipo e Invitaciones
      if (url.pathname === '/api/business/members' && request.method === 'GET') {
        const businessId = url.searchParams.get('businessId') || '';
        const businesses = await getUserBusinesses(env.DB, authUser.sub);
        const membership = businesses.find((b) => b.business_id === businessId);
        if (!membership || membership.role !== 'owner') {
          return jsonResponse({ error: 'Solo el dueño puede ver el equipo.' }, 403);
        }

        const { results } = await env.DB.prepare(
          `SELECT u.id AS user_id, u.name, u.email, m.role, m.created_at
           FROM memberships m
           INNER JOIN users u ON u.id = m.user_id
           WHERE m.business_id = ?
           ORDER BY m.created_at ASC`,
        )
          .bind(businessId)
          .all();

        return jsonResponse({ members: results });
      }

      if (url.pathname === '/api/business/invites' && request.method === 'POST') {
        const body = (await request.json()) as { businessId?: string; role?: Role };
        const businessId = body.businessId || '';
        const role: Role = body.role === 'viewer' ? 'viewer' : 'seller';

        const businesses = await getUserBusinesses(env.DB, authUser.sub);
        const membership = businesses.find((b) => b.business_id === businessId);
        if (!membership || membership.role !== 'owner') {
          return jsonResponse({ error: 'Solo el dueño puede invitar usuarios.' }, 403);
        }

        const randomBytes = crypto.getRandomValues(new Uint8Array(4));
        const code = Array.from(randomBytes)
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase();
        const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;

        await env.DB.prepare(
          'INSERT INTO invites (code, business_id, role, created_by, expires_at, used_by) VALUES (?, ?, ?, ?, ?, NULL)',
        )
          .bind(code, businessId, role, authUser.sub, expiresAt)
          .run();

        return jsonResponse({ code, role, expiresAt });
      }

      if (url.pathname.startsWith('/api/business/members/') && request.method === 'DELETE') {
        const targetUserId = url.pathname.split('/').pop() || '';
        const businessId = url.searchParams.get('businessId') || '';
        const businesses = await getUserBusinesses(env.DB, authUser.sub);
        const membership = businesses.find((b) => b.business_id === businessId);

        if (!membership || membership.role !== 'owner') {
          return jsonResponse({ error: 'Solo el dueño puede remover usuarios.' }, 403);
        }
        if (targetUserId === authUser.sub) {
          return jsonResponse({ error: 'No puedes eliminarte a ti mismo como dueño.' }, 400);
        }

        await env.DB.prepare('DELETE FROM memberships WHERE business_id = ? AND user_id = ?')
          .bind(businessId, targetUserId)
          .run();

        return jsonResponse({ ok: true });
      }

      // 6. Delta Sync protegido por empresa y rol
      if (url.pathname === '/api/sync') {
        const businesses = await getUserBusinesses(env.DB, authUser.sub);

        if (request.method === 'GET') {
          const businessId = (url.searchParams.get('businessId') || url.searchParams.get('tenantId') || '').trim();
          const since = Number(url.searchParams.get('since') || 0);
          const afterType = (url.searchParams.get('afterType') || '').trim();
          const afterId = (url.searchParams.get('afterId') || '').trim();
          const rawLimit = Number(url.searchParams.get('limit') || 500);
          const limit = Math.min(Math.max(Number.isFinite(rawLimit) ? rawLimit : 500, 1), 500);
          const membership = businesses.find((b) => b.business_id === businessId);

          if (!membership) {
            return jsonResponse({ error: 'No tienes acceso a esta empresa.' }, 403);
          }

          const hasCursor = afterType.length > 0 && afterId.length > 0;
          const query = hasCursor
            ? `SELECT entity_type, record_id, payload_json, updated_at, deleted
               FROM sync_records
               WHERE tenant_id = ?
                 AND (
                   updated_at > ?
                   OR (updated_at = ? AND (entity_type > ? OR (entity_type = ? AND record_id > ?)))
                 )
               ORDER BY updated_at ASC, entity_type ASC, record_id ASC
               LIMIT ?`
            : `SELECT entity_type, record_id, payload_json, updated_at, deleted
               FROM sync_records
               WHERE tenant_id = ? AND updated_at > ?
               ORDER BY updated_at ASC, entity_type ASC, record_id ASC
               LIMIT ?`;

          const stmt = hasCursor
            ? env.DB.prepare(query).bind(
                businessId,
                since,
                since,
                afterType,
                afterType,
                afterId,
                limit + 1,
              )
            : env.DB.prepare(query).bind(businessId, since, limit + 1);

          const { results } = await stmt.all<{
            entity_type: string;
            record_id: string;
            payload_json: string;
            updated_at: number;
            deleted: number;
          }>();

          const hasMore = results.length > limit;
          const page = hasMore ? results.slice(0, limit) : results;
          const lastItem = page[page.length - 1];

          return jsonResponse({
            serverTime: Date.now(),
            role: membership.role,
            changes: page,
            hasMore,
            nextCursor:
              hasMore && lastItem
                ? {
                    since: lastItem.updated_at,
                    afterType: lastItem.entity_type,
                    afterId: lastItem.record_id,
                  }
                : null,
          });
        }

        if (request.method === 'POST') {
          const body = (await request.json()) as {
            businessId?: string;
            tenantId?: string;
            changes?: SyncRecordInput[];
          };
          const businessId = (body.businessId || body.tenantId || '').trim();
          const changes = Array.isArray(body.changes) ? body.changes : [];
          const membership = businesses.find((b) => b.business_id === businessId);

          if (!membership) {
            return jsonResponse({ error: 'No tienes acceso a esta empresa.' }, 403);
          }
          if (membership.role === 'viewer') {
            return jsonResponse({ error: 'Tu rol es de solo lectura.' }, 403);
          }

          const allowedChanges =
            membership.role === 'seller'
              ? changes.filter((c) => ['sale', 'transaction', 'customer', 'product'].includes(c.entityType))
              : changes;

          if (allowedChanges.length > 0) {
            // Usar la hora del servidor al recibir el lote para que otros dispositivos
            // que ya sincronizaron antes también reciban registros históricos subidos después.
            const serverReceiveTs = Date.now();
            const statements = allowedChanges.map((c) =>
              env.DB!.prepare(
                `INSERT INTO sync_records (tenant_id, entity_type, record_id, payload_json, updated_at, deleted)
                 VALUES (?, ?, ?, ?, ?, ?)
                 ON CONFLICT(tenant_id, entity_type, record_id)
                 DO UPDATE SET
                   payload_json = excluded.payload_json,
                   updated_at = excluded.updated_at,
                   deleted = excluded.deleted`,
              ).bind(
                businessId,
                c.entityType,
                c.recordId,
                JSON.stringify(c.payload),
                Math.max(Number(c.updatedAt) || 0, serverReceiveTs),
                c.deleted ? 1 : 0,
              ),
            );
            await env.DB.batch(statements);
          }

          console.log(
            JSON.stringify({
              event: 'delta_sync_push',
              businessId,
              userId: authUser.sub,
              role: membership.role,
              count: allowedChanges.length,
            }),
          );

          return jsonResponse({
            ok: true,
            applied: allowedChanges.length,
            serverTime: Date.now(),
          });
        }
      }

      return jsonResponse({ error: 'Ruta no encontrada' }, 404);
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'worker_error',
          path: url.pathname,
          message: err instanceof Error ? err.message : 'Unknown error',
        }),
      );
      return jsonResponse({ error: 'Error interno del servidor' }, 500);
    }
  },
};
