# Implementation Plan: Clean Up Status Redundancies and Date Fields

Simplify the application's flow by removing status options other than `'concluida'` (Concluded) and eliminating the `closed_at` date field in favor of `created_at` (since every Ordem de Serviço is created and concluded at the same time).

## User Review Required

> [!NOTE]
> Since every OS is now created as `concluida` directly upon submission, the edit flow on the technician's OS details screen (`src/app/(mobile)/tecnico/os/[id]/page.tsx`) will be simplified. All input textareas will become read-only detail views, and action buttons to "Save changes" or "Finish installation" will be removed.

---

## Changes Outside Code (Database / Supabase)

These SQL commands can be run in the **Supabase SQL Editor** to clean up the database:

1. **Change the default status to `'concluida'`** so new records always default to Concluded:
   ```sql
   ALTER TABLE ordens_servico ALTER COLUMN status SET DEFAULT 'concluida';
   ```
2. **Remove the redundant `closed_at` column**:
   ```sql
   ALTER TABLE ordens_servico DROP COLUMN closed_at;
   ```
3. **Drop the unused index on status** (since status is now uniform and does not filter by state anymore):
   ```sql
   DROP INDEX IF EXISTS idx_os_status;
   ```

---

## Open Questions

None at this stage.

## Proposed Changes

---

### Mobile Flow (Technician)

#### [MODIFY] [page.tsx](file:///c:/Users/pichau/OneDrive/Desktop/Novapasta2/saas-cto/src/app/(mobile)/tecnico/page.tsx)
- Remove `closed_at` from the `OS` interface.
- Remove `closed_at` from the Supabase select query.

#### [MODIFY] [page.tsx](file:///c:/Users/pichau/OneDrive/Desktop/Novapasta2/saas-cto/src/app/(mobile)/tecnico/os/[id]/page.tsx)
- Remove `closed_at` from the `OSDetails` interface.
- Remove `closed_at` from the Supabase select query.
- Remove the "Finalizado em" date rendering from the details card.
- Simplify the UI layout to display the fields as read-only content instead of editable fields.
- Remove the unused `handleUpdateOS` function and all editing/status-updating button components.

#### [MODIFY] [page.tsx](file:///c:/Users/pichau/OneDrive/Desktop/Novapasta2/saas-cto/src/app/(mobile)/tecnico/os/nova/page.tsx)
- Remove the `closed_at` key from the Supabase database insert call.

---

### Desktop Flow (Coordinator)

#### [MODIFY] [page.tsx](file:///c:/Users/pichau/OneDrive/Desktop/Novapasta2/saas-cto/src/app/(desktop)/coordenador/page.tsx)
- Remove `closed_at` from the Supabase select query.
- Calculate today's OS count using `created_at` instead of `closed_at`.

#### [MODIFY] [page.tsx](file:///c:/Users/pichau/OneDrive/Desktop/Novapasta2/saas-cto/src/app/(desktop)/coordenador/os/page.tsx)
- Remove `closed_at` from the `OSRow` interface.
- Remove `closed_at` from the Supabase select query and mapping.

#### [MODIFY] [page.tsx](file:///c:/Users/pichau/OneDrive/Desktop/Novapasta2/saas-cto/src/app/(desktop)/coordenador/os/[id]/page.tsx)
- Remove `closed_at` from the `OSDetail` interface.
- Remove `closed_at` from the Supabase select query and mapping.

#### [MODIFY] [OSDetailClient.tsx](file:///c:/Users/pichau/OneDrive/Desktop/Novapasta2/saas-cto/src/app/(desktop)/coordenador/os/[id]/OSDetailClient.tsx)
- Remove the "Finalizado em" block from the metadata grid.
- Simplify the `STATUS_STYLES` map, retaining only `concluida`.

#### [MODIFY] [page.tsx](file:///c:/Users/pichau/OneDrive/Desktop/Novapasta2/saas-cto/src/app/(desktop)/coordenador/tecnicos/page.tsx)
- Remove `closed_at` from the Supabase select query.
- Retrieve the last installation date (`ultimaConclusao`) using the maximum `created_at` timestamp instead of `closed_at`.

---

## Verification Plan

### Manual Verification
- Verify the mobile dashboard and OS details load correctly without errors.
- Verify the coordinator dashboard, OS details page, and technicians list load correctly without errors.
- Verify that creating a new OS creates it with `status: 'concluida'` and without sending a `closed_at` payload.
