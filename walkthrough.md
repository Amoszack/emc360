# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Session Signing Key & Verification | `server/auth.ts` | 5, 140 | A fixed fallback string was used when `SESSION_SECRET` was unset, and token signatures used standard string comparison. | High | Fixed | Replaced the literal fallback with a runtime `crypto.randomBytes(32)` key and switched signature validation to `crypto.timingSafeEqual`. |
| Unprotected Cadre Seed Endpoint | `server/routes/auth.ts` | 282 | `POST /api/auth/seed-cadres` could reset evaluation leadership account passwords without authentication. | Critical | Fixed | Enforced `authenticate` and `requireRole('sys_admin')` plus a production safeguard requiring explicit `ALLOW_CADRE_SEED=true`. |
| Unauthenticated GIS Mutation Routes | `server/routes/gis.ts` | 92, 1673, 1761 | `POST /api/gis/sync`, `/import/validate`, and `/import/commit` allowed unauthenticated batch GIS sync and data import requests. | High | Fixed | Added `authenticate` and operational `requireRole(...)` enforcement using the authenticated user's identity. |
| Tile Proxy Host Validation & Header | `server/routes/gis.ts` | 1975 | `GET /api/gis/tile-proxy` accepted `http://` URLs, checked hostnames via `.endsWith(domain)` (allowing lookalike domains), and sent `Access-Control-Allow-Origin: *`. | Medium | Fixed | Restricted upstream tile fetches to `https://` without userinfo, enforced exact or dot-prefixed subdomain matches, verified `image/*` MIME responses, and removed the wildcard header. |
| Permissive Cross-Origin Reflection | `server/app.ts` | 108 | Express CORS middleware echoed any `Origin` header with `Access-Control-Allow-Credentials: true`. | High | Fixed | Replaced open origin reflection with an allowlist matching `ALLOWED_ORIGINS`, `APP_URL`, `URL`, `DEPLOY_PRIME_URL`, same-host headers, and verified deployment hosts, returning `403` on untrusted preflight origins. |
| Uploaded Document & Photo URI Schemes | `server/routes/projects.ts`, `server/routes/gis.ts` | 1799, 1910 | Uploaded document and photo URL fields accepted arbitrary schemes without checking for script-bearing URIs. | Medium | Fixed | Restricted stored document/photo URLs to `https://`, `http://`, relative `/` paths, or allowlisted Base64 image/PDF data URIs. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Password Hashing & Brute-Force Lockout | `server/auth.ts`, `server/routes/auth.ts` | Passwords use random 16-byte salts with `crypto.scryptSync` and timing-safe comparison; login endpoints enforce 5-failure / 15-minute lockout via `login_attempts`. |
| Token Revocation & Session Expiry | `server/auth.ts` | Signed Bearer tokens expire after 24 hours and logout persists tokens in the `revoked_tokens` table. |
| Parameterized Database Queries | `server/db.ts`, `server/routes/*.ts` | SQLite queries use prepared parameterized statements (`db.prepare(...).run/get/all(...)`) across all operational modules. |
| Executive & Docket Access Isolation | `server/auth.ts`, `server/routes/*.ts` | Every protected route enforces `authenticate`, `requireRole(...)`, docket-level isolation, and separation-of-duties checks with immutable `audit_logs`. |
| Dependency & Repository Hygiene | `.gitignore`, `.env.example` | Secrets, `.env*`, build artifacts, and local database snapshots are excluded from git tracking, and private keys stay server-side in `process.env`. |

---

## PoC Verification

### 1. Untrusted Origin CORS Rejection
#### Summary
| Field | Value |
|---|---|
| Issue Type | Permissive Cross-Origin Access Control |
| Impact | High |
| Affected File | `server/app.ts:108-167` |
| Test Scenario | `curl -X OPTIONS -H "Origin: https://evil.example" http://localhost:3000/api/auth/login` |

#### How It Was Fixed
CORS preflight and response headers now validate incoming `Origin` headers against `explicitAllowedOrigins` (`ALLOWED_ORIGINS`, `APP_URL`, `URL`, `DEPLOY_PRIME_URL`), same-host matching, and trusted deployment domains, rejecting unapproved preflight origins with HTTP `403`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `OPTIONS /api/auth/login` arrives with `Origin: https://evil.example` | Enters CORS middleware at `server/app.ts:149` |
| 2 | `isAllowedOrigin('https://evil.example', reqHost)` evaluates allowlist and host match | Returns `false` |
| 3 | `req.method === 'OPTIONS'` checks `if (origin && !allowed)` at `server/app.ts:166` | **Handled Safely — HTTP 403 returned without CORS allow headers** |

#### Conclusion
**Fix Verified** - Untrusted third-party origins are blocked at preflight and never receive `Access-Control-Allow-Origin` or `Access-Control-Allow-Credentials` headers.

---

### 2. Unauthenticated Cadre Account Reset Blocked
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Authentication & Role Authorization |
| Impact | Critical |
| Affected File | `server/routes/auth.ts:282-288` |
| Test Scenario | `curl -X POST http://localhost:3000/api/auth/seed-cadres` |

#### How It Was Fixed
`POST /api/auth/seed-cadres` now requires `authenticate`, `requireRole('sys_admin')`, and refuses execution when `NODE_ENV=production` unless `ALLOW_CADRE_SEED=true` is explicitly configured.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST /api/auth/seed-cadres` reaches `authRouter` | Enters `authenticate` middleware (`server/routes/auth.ts:282`) |
| 2 | Missing `Authorization: Bearer` header fails verification | Returns HTTP `401 Unauthorized` before handler runs |
| 3 | Non-admin authenticated users hit `requireRole('sys_admin')` | **Handled Safely — HTTP 403 Forbidden returned** |

#### Conclusion
**Fix Verified** - Unauthenticated callers and non-administrator accounts cannot invoke cadre password resets.

---

### 3. GIS Proxy Host Lookalike & HTTP Rejection
#### Summary
| Field | Value |
|---|---|
| Issue Type | Server-Side Request Forgery / Host Validation Bypass |
| Impact | Medium |
| Affected File | `server/routes/gis.ts:1972-2004` |
| Test Scenario | `GET /api/gis/tile-proxy?url=https://evilcartocdn.com/tile.png` and `http://cartocdn.com/tile.png` |

#### How It Was Fixed
The tile proxy now mandates `https://`, blocks embedded URL credentials, checks `hostname === h || hostname.endsWith('.' + h)` against an explicit tile provider list, verifies upstream `image/*` responses, and omits wildcard CORS headers.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `https://evilcartocdn.com/tile.png` is parsed with `new URL(tileUrl)` | Enters allowlist check at `server/routes/gis.ts:1983` |
| 2 | Evaluates `hostname === 'cartocdn.com' \|\| hostname.endsWith('.cartocdn.com')` | Returns `false` (`evilcartocdn.com` does not match `.cartocdn.com`) |
| 3 | `if (!isAllowed)` returns HTTP `403 Disallowed tile host` (and `http://` returns `400`) | **Handled Safely — Upstream fetch never executes** |

#### Conclusion
**Fix Verified** - Lookalike domains and non-HTTPS tile URLs are rejected before any outbound request is initiated.
