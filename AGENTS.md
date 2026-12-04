# Frontend Development Guide

## Scope

This directory is the active frontend workspace for the SCM v1 pilot. Build and maintain the web application here. `../skeleton/web/` is a read-only implementation reference; do not treat it as the product source tree and do not put production changes there.

The target stack established by the project documents and skeleton is:

- React 18 and TypeScript
- Vite
- React Router
- TanStack Query for server state
- Zustand for small client-only state such as the active session
- Vitest for tests

Keep one web codebase for the responsive desktop and pilot field PWA. Do not create native Android code in stage 1. Do not replace the selected state libraries or add a broad UI framework without an approved decision.

## Sources Of Truth

Read the relevant source before implementing a screen. When documents conflict, prefer the more specific accepted decision, then the technical design, then the PRD. Do not silently resolve open product questions.

- `../PRD_SCM_MBG_Pilot_v1.md`: scope, roles, permissions, requirements, user stories, and acceptance criteria.
- `../desain-teknis-v1.md`: API, error, offline, session, and field PWA contracts.
- `../struktur-modul.md`: canonical feature groups and sidebar mapping.
- The desktop hi-fi document in the repository root: visual and interaction reference for desktop/tablet.
- The field hi-fi document in the repository root: visual and interaction reference for field/mobile flows.
- The desktop wireframe in the repository root: supporting information architecture reference; prefer hi-fi styling when they differ visually.
- `../scm-login-html/`: approved visual and responsive reference for the login page. Treat its HTML, CSS, JavaScript, and assets as design references only; preserve the production React authentication behavior.
- `../ADR-002-orm-validasi-auth.md`: authentication and protected-data rules that affect UI behavior.
- The development kickoff and implementation-plan documents in the repository root: delivery sequence and Definition of Done.
- `../skeleton/web/`: examples of app wiring, API adapter, TanStack Query, Zustand session state, and server pagination. Copy concepts deliberately, not unfinished behavior.

Items marked `[KONFIRMASI]`, `[PUTUSKAN]`, or otherwise unresolved are not final requirements unless the task explicitly settles them.

The approved global blue-theme decision supersedes the green color direction in older visual references. Older documents remain authoritative for layout, workflow, content, and interaction unless a newer approved design explicitly replaces them.

## Product Boundaries

Implement stage 1 for one kitchen. Authorized server-generated finance/LPDH PDF and XLSX downloads are in scope, but do not build any BGN upload, integration, upload-status, receipt, retry, or reconciliation workflow. Also exclude school handover, full inspection/incident workflows, QR/thermal printing, native Android, multi-kitchen views, and cloning tools unless explicitly requested.

Respect sensitive-data boundaries in every screen:

- NIK/NIP is masked by default and must never be persisted in browser storage, offline/outbox data, cache snapshots, URLs, telemetry, client logs, or user-visible technical errors. Plaintext may only exist transiently in memory for an explicitly authorized write-only replacement or time-limited reveal according to `../ADR-003-penyimpanan-identitas-terlindungi.md`; clear it immediately on completion, timeout, tab focus loss, logout, or user switch.
- Do not persist access tokens or sensitive operational data in `localStorage`.
- Salary fields are shown only when the API-authorized role permits it: PK may edit; KS and PY may view; other roles must not receive or display them.
- Full payroll for employees and volunteers is in stage-1 scope, but every subtotal, tax/BPJS result, gross/net value, and document-readiness decision comes from the backend. The UI must show a fail-closed state when the applicable rule/version is not approved.
- For finance amounts subject to rounding, show the backend-provided real value, rounded value, and signed difference. Never derive or overwrite the rounded value in the browser. When the rounded value is null because no approved rule applies, show an explicit blocked state rather than substituting zero or the real value.
- RAB uses the existing synchronized HET source only. Do not create a separate market-price survey route, form, importer, or local calculation.
- Finance evidence inputs allow PDF, JPEG, and PNG, at most 10 MiB each and 20 files per parent record; field-camera photos remain capped at 1 MiB. Client checks are UX only—the backend remains authoritative for MIME/signature and security validation.
- Visual document signatures follow `../ADR-004-tanda-tangan-visual-dokumen.md`. Provide a self-service **Tanda tangan saya** flow with one active reusable version per user, plus an accessible responsive canvas for mouse/touch/stylus and PNG/JPEG upload. Signing must let the owner select the saved signature or a one-time/new version, then show the exact document/version, consent, preview, clear/redraw, and safe retry states. Never persist decrypted signature bytes/data URLs in localStorage, IndexedDB, offline outbox, service-worker cache, telemetry, logs, URLs, fixtures, or screenshots, and never expose auto-sign, bulk-sign, raw-download, or use-another-user controls.
- Hiding a control is a usability measure, not authorization. The backend remains authoritative and denied responses must be handled safely.

## Repository Layout

Use a feature-oriented source tree under this directory:

```text
FE/
  src/
    app/                     providers, routes, shell, sidebar
    features/
      fondasi/
        akses/
        master-data/
        pengguna/
        audit/
        setting/
      perencanaan/
      pengadaan/
      gudang/
      produksi/
      distribusi/
      keuangan/
      monitoring/
    shared/                  reusable presentational UI and utilities
    lib/                     API client, generated contract, query setup
    field/                   field-specific routes, offline/outbox support
    main.tsx
  public/
  test/
```

Organize features by operational function, matching `../struktur-modul.md`, not by generic technical buckets. Keep feature pages, components, query/mutation adapters, and tests together. Promote code to `shared/` only after it is genuinely reused.

Use this navigation order:

1. Dashboard
2. Master data
3. Akses (RBAC)
4. Perencanaan
5. Pengadaan
6. Gudang
7. Produksi
8. Distribusi
9. Keuangan
10. Pengaturan

The desktop shell supports grouped submenus and a collapsible sidebar as shown in the hi-fi reference. Render navigation and actions according to the active role, while still handling server-side `403` responses.

## Visual Language

Preserve the approved SCM visual language with blue as the global base theme for login, authenticated desktop/tablet screens, and the field PWA. Extract approved values into centralized design tokens instead of scattering literals:

- cool neutral canvas around `#f2f7fc`
- white panels and subtle blue-gray borders around `#d3dfea`
- dark navy ink around `#0d1e38`
- muted text around `#5f728c`
- primary blue around `#0056b3`, interactive blue around `#005ecf`, and soft blue around `#eaf3fe`
- deep navigation and hero blue around `#06458f`
- green for success states, amber for warnings, and red for blocking/failure states
- rounded controls and panels, restrained blue-tinted shadows, dense but legible operational tables

The blue theme supersedes the previous green theme. Do not use green as the primary navigation, brand, focus, or action color unless an approved domain state explicitly requires success semantics. Theme migration may be incremental: do not redesign unrelated screens in a feature-specific task, but every migrated screen must use centralized blue tokens and must not introduce a separate local color system.

Keep the existing application font stack: `Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`. Do not adopt Google Fonts or other external font loading from standalone design references.

Do not use color as the only status cue. Because blue is the primary brand color, informational states must also use explicit labels and distinct surface/border treatment. Pair every status with clear Bahasa Indonesia text and, where useful, icons. Keep focus states visible and contrast accessible.

For the login page, follow `../scm-login-html/` for visual composition and responsive behavior only. Do not copy its demo submit behavior, external font loading, or validation rules. Preserve the production React authentication, session, redirect, loading, error, remember-me, and accessibility behavior.

Desktop and field layouts serve different workflows:

- Desktop/tablet prioritizes overview, tables, filters, approvals, and auditability.
- Field/mobile prioritizes one task at a time, large touch targets, short forms, camera input, obvious save state, and quick user switching.
- Use semantic HTML, associated labels, keyboard-operable controls, meaningful headings, and `aria-live`/alert treatment for async feedback.
- Tables must remain usable on narrow screens through an intentional responsive treatment, not accidental horizontal overflow.

All user-facing copy is in clear Bahasa Indonesia. Preserve domain labels from the PRD and API rather than translating enums inconsistently in each feature.

## Data And State Architecture

- TanStack Query owns remote/server state. Use stable feature-based query keys and invalidate the narrowest affected keys after mutations.
- Zustand owns only client state that is not server data, such as the in-memory active session and shell preferences.
- Local component state owns ephemeral form and presentation state.
- Do not mirror query results into Zustand or implement a second client cache.
- Components do not call `fetch` directly. Route all HTTP through one API adapter responsible for base URL, auth headers, request IDs, error parsing, and refresh behavior.
- Cancellation signals from TanStack Query should reach `fetch` where practical to prevent stale work.
- Avoid speculative optimistic updates for approval, stock, finance, or other audited workflows unless reconciliation and rollback are explicit.

The backend OpenAPI document is the type-contract source. Generate frontend API types/client definitions from it when that pipeline exists; do not maintain hand-written duplicate DTOs as a permanent architecture. During initial bootstrapping, temporary types must precisely match the API and be replaced when generation is introduced.

## API Contract

Follow `../desain-teknis-v1.md` exactly:

- Base path is `/api/v1`; use an environment-configured origin when frontend and backend are hosted separately.
- Fields use camelCase.
- Treat operational dates (`YYYY-MM-DD`) as kitchen-local calendar dates; do not parse them as UTC timestamps and shift the day.
- Format timestamps for `Asia/Jakarta` while retaining their UTC value from the API.
- Money is integer rupiah and displayed with Indonesian formatting.
- Weight and volume values arrive as decimal strings. Do not coerce them to binary floating point for business calculations.
- Long lists use server pagination with `limit`/`offset`, default 10, options 25 and 50, total count, visible range, filters, and sort preserved across pages.
- Mutating operational requests send an `Idempotency-Key` UUID and retain it for retries of the same logical operation.
- Draft updates send `If-Match` with the current version and provide an explicit conflict flow for `KONFLIK_VERSI`.
- Use explicit domain actions such as approve, correct, version, and deactivate. Do not simulate deletion or overwrite immutable history.

Frontend code must not reproduce business calculations, even for previews or subtotals. Request calculated results from backend endpoints so desktop, field, and future clients have one source of truth.

## Errors And Async States

Parse the standard error body `{ statusCode, code, message, details, traceId }`. Drive client behavior from stable `code`, not by matching message text.

Every remote view must deliberately support:

- initial loading
- empty state distinct from numeric zero
- background refresh without replacing useful content with a blank screen
- validation errors attached to fields when `details` provides a field
- unauthorized/session-expired state
- forbidden state
- business-rule rejection with its `DITOLAK:` reason
- version conflict requiring user choice
- network/offline state
- retry behavior that does not duplicate writes

Display a short user-facing message and expose `traceId` as a support reference when appropriate. Never show stack traces or raw server payloads.

## Authentication And Roles

- Keep the access token in memory. Refresh through the centralized API/session layer.
- On logout, revoked session, device revocation, or user switch, clear user-specific in-memory caches immediately.
- A shared device has one active PIN session. User switching must ensure previous-user data is no longer visible.
- Role-aware routes and controls follow the fixed PRD matrix for KS, PG, PK, GD, TM, AL, and PY.
- Do not infer permissions from role labels in scattered components. Centralize permission checks using the same action vocabulary as the backend.
- A `401` triggers the defined refresh/login flow. A `403` must not be presented as a generic network error.

## Field PWA And Offline

The pilot field experience lives in this web repository under field routes. It covers the mobile workflows shown in the field hi-fi document, including reception, HACCP temperature, direct procurement, distribution/ompreng, food samples, and role-appropriate tasks.

- Store operational drafts and the outbox in IndexedDB, never `localStorage`.
- Store cached master data in IndexedDB with server version/cursor metadata.
- Keep photos as separate blobs, compress each to at most 1 MB, upload them before entries that reference them, and use `<input type="file" accept="image/*" capture="environment">` for camera capture.
- Service workers cache application assets, not operational records.
- Generate a UUID `clientId` and idempotency key when an operation is first queued. Retain both across retries.
- Show the states `TERTUNDA`, `DIKIRIM`, `DITERIMA`, `DITOLAK`, and `KONFLIK` visibly. Rejected entries remain actionable; never discard them silently.
- Process FIFO per entity kind and honor dependencies, such as reception waiting for its referenced PO.
- Retry with the documented backoff: 5 seconds, 30 seconds, 2 minutes, 10 minutes, then every 10 minutes.
- Send no more than 200 entries or 1 MB per batch.
- The server is authoritative. Do not mark an operation accepted before its response.
- Pull master changes using the server cursor, not client clock time.

Test IndexedDB quota, camera behavior, reconnect, conflict handling, user switching, and background synchronization on actual target Android devices before declaring a field flow complete.

## React And TypeScript Conventions

- Use function components and hooks.
- Keep route components focused on orchestration; extract focused feature components when complexity or reuse justifies it.
- Prefer explicit domain types and `unknown` plus narrowing over `any` or broad type assertions.
- Do not introduce `useMemo` or `useCallback` routinely. Use them only for measured or referentially required behavior.
- Use `startTransition` or `useDeferredValue` for non-urgent filtering/navigation work when it materially improves responsiveness.
- Keep form behavior accessible and testable. Avoid storing derived state when it can be rendered from current inputs or query data.
- Put formatting, enum labels, and query-key factories in one appropriate place per domain rather than duplicating them across screens.
- Keep changes scoped to the requested feature. Do not redesign unrelated screens.

## Testing And Verification

For every change, add the smallest tests that prove user-visible behavior:

- Unit tests for formatters, permission mapping, queue transitions, and other pure utilities.
- Component tests for loading, empty, populated, error, denied, and form-validation states.
- Integration tests for API adapters, refresh handling, query invalidation, server pagination, idempotent mutation retry, and version conflicts.
- Offline tests for outbox persistence, dependency ordering, retry/backoff, rejection retention, and reconnect.
- Route-level tests for role visibility and shared-device user switching.
- End-to-end coverage for the affected critical journey when practical.

Use the scripts declared in this directory's `package.json`. At minimum, run affected tests and a production build before considering a change complete. If scripts are not yet present while bootstrapping this directory, establish conventional `dev`, `build`, and `test` scripts compatible with the reference skeleton.

Also inspect the changed UI at representative mobile, tablet, and desktop widths. Field flows require verification on a real Android device when camera, IndexedDB, service worker, or background sync behavior changes.

## Completion Checklist

- The feature is stage 1, lives in the correct operational group, and matches a PRD story or explicit task.
- Desktop or field behavior follows the relevant hi-fi reference and remains responsive and accessible.
- Server state, client state, and offline state have not been conflated.
- API types, dates, money, decimals, pagination, idempotency, errors, and conflicts follow the shared contract.
- Role-based affordances and sensitive fields are correct, with safe handling of backend denial.
- Loading, empty, failure, offline, and success states are tested.
- Tests and build pass from `FE/`.
- No product code was added to `../skeleton/`.
