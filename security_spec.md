# FITTRACK AI — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. Every document in `users/{userId}` and all subcollections (`workouts`, `workoutSets`, `workoutPlans`, `meals`, `bodyLogs`, `glucoseLogs`, `chatMessages`, `aiMemories`) belongs strictly to `userId`.
2. Unauthenticated users and other authenticated users cannot read, list, create, update, or delete any user's personal or health data (LGPD compliance & PII isolation).
3. All write operations require `request.auth != null && request.auth.token.email_verified == true`.
4. `ownerId` must match both `request.auth.uid` and the path wildcard `userId`, and is immutable on update.
5. `createdAt` must equal `request.time` on create and is immutable on update; `updatedAt` must equal `request.time` on create and update.
6. All document IDs (`userId`, `workoutId`, `setId`, `planId`, `mealId`, `logId`, `messageId`, `memoryId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
7. Every string field enforces strict `.size()` limits; numeric health metrics enforce realistic physiological bounds (e.g., glucose 20–800 mg/dL, weight 20–350 kg, calories 0–15000 kcal).
8. `planTier` is validated to `'free'` or `'premium'` and no shadow/ghost fields (like `isAdmin`, `role`, `isVerified`) are ever accepted.

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-User Profile Read**: User B attempts `get /users/userA`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Write**: User A with `email_verified: false` creates `/users/userA/meals/m1`. Expected: `PERMISSION_DENIED`.
3. **Owner Spoofing**: User A creates `/users/userA/workouts/w1` with `ownerId: "userB"`. Expected: `PERMISSION_DENIED`.
4. **Shadow Field Injection**: User A updates `/users/userA` adding `isAdmin: true`. Expected: `PERMISSION_DENIED`.
5. **ID Poisoning**: User A creates `/users/userA/bodyLogs/<200-char-invalid-id>`. Expected: `PERMISSION_DENIED`.
6. **Client Timestamp Forgery**: User A creates `/users/userA/glucoseLogs/g1` with backdated `createdAt`. Expected: `PERMISSION_DENIED`.
7. **Immutable Field Tampering**: User A updates `/users/userA/workouts/w1` changing `ownerId` or `createdAt`. Expected: `PERMISSION_DENIED`.
8. **Cross-User List Scraping**: User B lists `/users/userA/glucoseLogs`. Expected: `PERMISSION_DENIED`.
9. **Value Poisoning (Glucose)**: User A writes `valueMgDl: 999999` or string `"high"`. Expected: `PERMISSION_DENIED`.
10. **String Bombing (Chat)**: User A creates `/users/userA/chatMessages/c1` with 20,000-character `content`. Expected: `PERMISSION_DENIED`.
11. **Invalid Enum Status**: User A creates `/users/userA/workouts/w1` with `status: "hacked"`. Expected: `PERMISSION_DENIED`.
12. **Blanket Root Access**: Any user accesses `/unknown/collection/doc`. Expected: `PERMISSION_DENIED`.
