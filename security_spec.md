# Security Specification — D'Vision Access Control

## 1. Data Invariants

1. **Identity & Ownership**: Every `/accountAccess/{userId}` document must have `data.userId == userId` and match a valid ID pattern (`^[a-zA-Z0-9_\-]+$`, max 128 chars). On creation, `userId` must equal `request.auth.uid`.
2. **Verified Email Binding**: All writes require `request.auth != null && request.auth.token.email_verified == true`. On creation, `data.email` must match `request.auth.token.email.lower()`.
3. **No Self-Assigned Privileges**: Non-super-admin users can only create `/accountAccess/{userId}` with `status == 'pending'` and `role == 'user'`, and can never modify `status`, `role`, `decidedAt`, `email`, `userId`, or `createdAt` on update.
4. **Bootstrapped Super Admin**: Only `diqwae@gmail.com` (with `request.auth.token.email_verified == true`) is bootstrapped as `super_admin` and allowed to create their `/admins/{userId}` marker or approve/reject other accounts.
5. **PII Isolation**: Emails in `/accountAccess/{userId}` and `/admins/{userId}` are never readable by other non-admin users (`get` restricted to `isOwner(userId) || isAdmin()`, `list` restricted to `isAdmin()`).
6. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.

## 2. The "Dirty Dozen" Payloads

1. **Unauthenticated Create**: Create `/accountAccess/uid1` with `request.auth = null`. -> `PERMISSION_DENIED`
2. **Unverified Email Create**: Create `/accountAccess/uid1` with `email_verified = false` even if `email == 'diqwae@gmail.com'`. -> `PERMISSION_DENIED`
3. **Self-Assigned Active Status**: Regular user creates `/accountAccess/uid1` with `status: "active"`. -> `PERMISSION_DENIED`
4. **Self-Assigned Super Admin Role**: Regular user creates `/accountAccess/uid1` with `role: "super_admin"`. -> `PERMISSION_DENIED`
5. **Shadow Field Injection (Create)**: User creates `/accountAccess/uid1` with extra ghost field `isVerified: true`. -> `PERMISSION_DENIED`
6. **Admin Marker Spoofing**: Regular user creates `/admins/uid1` claiming `role: "super_admin"`. -> `PERMISSION_DENIED`
7. **Privilege Escalation Update**: Regular user updates `/accountAccess/uid1` changing `status` from `"pending"` to `"active"`. -> `PERMISSION_DENIED`
8. **Cross-User PII Read**: Regular user `uid1` calls `get` on `/accountAccess/uid2`. -> `PERMISSION_DENIED`
9. **Unauthorized Collection Scrape**: Regular user `uid1` calls `list` on `/accountAccess`. -> `PERMISSION_DENIED`
10. **Path ID Poisoning**: User attempts `get`/`create` on `/accountAccess/invalid$id@123`. -> `PERMISSION_DENIED`
11. **Oversized String / Denial of Wallet**: User sends `name` with 500 chars (> 120 maxLength) or `photoURL` > 1000 chars. -> `PERMISSION_DENIED`
12. **Client-Forged Timestamp / Immutable Field Mutation**: User sends `createdAt` != `request.time` or alters `createdAt`/`email`/`userId` on update. -> `PERMISSION_DENIED`
