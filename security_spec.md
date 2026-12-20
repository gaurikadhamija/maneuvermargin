# ManeuverMargin Firestore Security Specification

## Data Invariants
1. User profiles (`/users/{userId}`) contain PII (`email`) and are strictly readable/writable only by `request.auth.uid == userId`.
2. Private workspace data (`/workspaces/{workspaceId}` and all subcollections) is strictly inaccessible to non-members.
3. Workspace membership and role checks (`owner`, `editor`, `viewer`) are derived exclusively from the parent workspace `ownerId` and `/workspaces/{workspaceId}/members/{request.auth.uid}` — never from client claims or mutable user profile fields.
4. `owner` has full control (rename, archive, delete, manage members, invite). `editor` may create/update projects, scenarios, simulation runs, and intervention experiments. `viewer` has read-only access inside the workspace.
5. `ownerId`, `workspaceId`, `createdBy`, and `createdAt` are immutable after creation.
6. Every document creation validates `createdAt == request.time`, and every update validates `updatedAt == request.time` with strict `affectedKeys().hasOnly(...)` allowlists.
7. All document IDs match `^[a-zA-Z0-9_\\-]+$` and are bounded to 128 characters. All strings carry explicit `.size()` bounds.
8. Invitation acceptance on `/userInvitations/{invitationId}` requires `request.auth.token.email_verified == true` and `resource.data.invitedEmail == request.auth.token.email`.
9. No blanket `allow list: if isSignedIn();` rules exist anywhere in the ruleset.

## Dirty Dozen Adversarial Payloads (all must return PERMISSION_DENIED)
1. **Unauthenticated Workspace Read**: `GET /workspaces/ws-1` with `auth == null`.
2. **Non-Member Read**: `GET /workspaces/ws-1/projects/p-1` signed in as `uid: "stranger"`.
3. **Owner Spoofing on Create**: `POST /workspaces/ws-2` with `ownerId: "victim"` while signed in as `"attacker"`.
4. **Ghost Shadow Field Injection**: `POST /workspaces/ws-2` adding `isAdmin: true` (blocked by `hasOnly`).
5. **Viewer Privilege Escalation**: `POST /workspaces/ws-1/projects/p-9` while member role is `"viewer"`.
6. **Self-Role Escalation**: `PATCH /workspaces/ws-1/members/editorUid` changing `role` to `"owner"`.
7. **PII Leak Cross-User**: `GET /users/victimUid` signed in as `"attacker"`.
8. **Forged CreatedAt Timestamp**: `POST /workspaces/ws-2` with client-supplied `createdAt: "2020-01-01"`.
9. **ID Poisoning Attack**: `POST /workspaces/bad$id%20space` (blocked by `isValidId`).
10. **Immutable Field Overwrite**: `PATCH /workspaces/ws-1` changing `ownerId` to another UID.
11. **Unverified Email Invitation Spoof**: `PATCH /userInvitations/inv-1` with matching `email` but `email_verified: false`.
12. **Blanket Collection Scrape**: `LIST /workspaces` without `ownerId == uid` constraint.
