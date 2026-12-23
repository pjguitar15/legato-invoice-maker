# Legato Business Tools: UI and UX guidelines

Apply these rules to new screens and changes to existing screens. Legato is an internal
operations tool used by administrators, managers and event crew, often on phones
while packing equipment. Optimize for clarity, speed and reliability, not decoration.

## Visual design

- Keep the interface modern, minimal, professional and consistent with the existing Legato dashboard.
- Use the existing Inter/system sans-serif typography, clear visual hierarchy, medium/semibold headings and comfortably readable body text. Avoid unusually small text and excessive all-caps.
- Reuse the app's theme, component styles, spacing, borders and restrained shadows. Use teal for primary actions and semantic colors for status, warnings and destructive actions. Do not invent a new design system for each page.
- Support both light and dark modes, including dialogs, menus, fields, focus states and empty states. Persist the user's chosen theme.
- Use the real Legato logo. Keep the existing circular black favicon with the white mixer symbol. Each page should have a descriptive browser tab title followed by the Legato brand.
- Prefer short, meaningful labels and clean layouts. Remove redundant descriptions, decorative badges, filler copy and visual clutter. Do not use em dashes in UI copy.
- Use subtle hover and pressed animations, pointer cursors for actionable elements, visible keyboard focus and reduced-motion support. Do not sacrifice accessibility for effects.

## Layout and navigation

- Preserve the shared sidebar: Events, Calendar, Analytics, Clients, Venues, Inventory, Invoice, Receipt and Team (when permitted by role).
- Use an accessible mobile navigation drawer, a light/dark toggle and a labelled-for-accessibility logout icon. Do not crowd navigation with long labels or disconnected button groups.
- Design mobile-first. Use responsive grids and cards, large touch targets (at least 44px where practical), logical grouping and spacing. No accidental horizontal overflow. Wide data tables may scroll within their own container when necessary.
- Keep primary actions prominent and near the task. Place secondary row actions in a three-dot menu with clear labels and icons. Confirm destructive actions.
- Keep form labels visible, use appropriate input types, and avoid forcing users to navigate elsewhere just to edit a simple value. Inline editing is preferred when it is clear and safe.
- Use skeletons for loading views and pending content, not text such as "Loading..." or generic spinning loaders. Show clear errors, actionable empty states and brief confirmation of successful saves.

## Business screens

- Events: put Status next to Event; keep less important Service and Package columns near the end. Filters must be visually distinct from search. Make the distinction between Done and Include completed clear.
- Calendar: visibly highlight today's date and provide a Today button that returns to the current month/date. Keep event labels and dates readable.
- Analytics: prioritize useful financial and operational summaries, clear units, meaningful comparisons and readable charts. Avoid vanity metrics and overcrowded dashboards.
- Invoice/quotation: edit event duration inline in the Terms and Conditions, using a short numeric input. Keep exported documents and their formal titles intact.
- Login: keep a simple branded sign-in card, email/password fields, password visibility, password reset and matching password setup screens. No public registration.
- Team: provide a searchable member list, role and status indicators, an invitation dialog, labelled action menus, and clear confirmation for deactivation. Preserve invite-only authentication and server-enforced role restrictions.

## Inventory and QR scanning

- Provide a dedicated, distraction-free scanner route with a clear back-to-Inventory action. Hide dashboard totals, catalogue, reservations and the standard navigation while scanning. Keep the action-specific checklist visible alongside the capture workflow.
- Show only active events in the normal selector; put completed/cancelled events behind a deliberate historical backfill mode. Require a reason for backfills, preserve actual recording time and never allow cancelled events to load out.
- While a movement is saving, block further input with an accessible modal skeleton. After a confirmed save, show an unmistakable green confirmation, restore the camera and briefly pause before accepting another scan. A rejected or uncertain save must not show success.
- Make scanning easy to reach from Inventory. Before recording transport movements, the crew chooses the event, action and vehicle; retain this context throughout a scanning session.
- Use a sequential scan, review, confirm workflow. Hide the camera completely when equipment is recognized; show only the selected item and confirmation controls. Restore the camera after a successful save or skip, retaining the stream and duplicate-read guard to avoid repeated permission prompts.
- Show the selected equipment clearly. For grouped equipment, allow a single scan followed by an editable whole-number quantity and large increment/decrement buttons. Individually tracked assets use quantity one.
- Show immediate visual feedback and a session saved count. Sound and vibration are optional enhancements when supported by the device, never prerequisites.
- Block repeated reads of a sticker that remains in the camera frame. Preserve server-side stock validation, intentional duplicate confirmation, idempotent command IDs and safe retries after uncertain delivery. Never silently assume a movement succeeded.
- Keep manual search/code entry available for camera permission failures, forgotten scans and unreadable QR stickers. Manual reconciliation requires a recorded reason. Preserve equipment condition notes and QR replacement alerts.
- Show an event checklist and quantities loaded, packed, checked in, outstanding and in return transit; support multiple vehicles and rented equipment without changing their identity.
- Attribute movement records to the authenticated crew member; do not let crew spoof their name. Do not expose admin-only catalogue or financial controls.
- Keep planned reservations separate from actual movements so crews can handle last-minute changes without unnecessary edits.
- QR labels are generated from the equipment code. Replacing a damaged sticker must keep the same equipment identity. Do not display a local demo as live inventory.

## Quality and release

- Match existing UI conventions and preserve functionality outside the requested scope.
- Verify keyboard access, readable contrast, responsive layouts and both themes. Review real rendered screenshots at desktop and phone sizes, not only code.
- Run build, lint, unit tests and relevant Playwright regression tests before release. Use mocked API responses and synthetic QR video for automated tests; never mutate actual business inventory or send real invitations just to test.
- Test success, errors, duplicate scans, quantities, permission denial, network interruptions, role restrictions and manual fallback as applicable.
- Keep secrets and credentials out of code, logs and Git. Do not weaken authentication or authorization for UI convenience.
- Commit only the intended changes. Push to main and deploy when explicitly authorized. Verify deployment status and report accurately what was tested, what remains unverified, and any limitations.
