# Security Specification — PlayHub Social Firestore Rules

## 1. Data Invariants
1. Every document in `/leaderboard/{uid}` represents exactly one authenticated player whose document ID equals `request.auth.uid` and `data.uid`.
2. `/leaderboard/{uid}` contains strictly public, non-PII gaming telemetry (username, avatar preset ID, coin balance, win counts, period keys, timestamps) — never email, phone, address, or tokens.
3. All numeric counters are strictly bounded (`coins` in `[0, 100000000]`, win/match counts in `[0, 1000000]`) to prevent numeric overflow or injection attacks.
4. `uid` and `createdAt` are immutable after creation.
5. `createdAt` (on create) and `updatedAt` (on create & update) must strictly equal `request.time`.
6. Every list query on `/leaderboard` must be bounded with `limit <= 50` and match valid non-negative coin rows.
7. All writes (create, update, delete) require `request.auth != null && request.auth.token.email_verified == true && request.auth.uid == uid`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Identity Spoofing (Create)**: User A writes `/leaderboard/userB` with `uid: "userB"`. Expected: `PERMISSION_DENIED`.
2. **UID Mismatch**: User A writes `/leaderboard/userA` with `uid: "userB"`. Expected: `PERMISSION_DENIED`.
3. **Unauthenticated Write**: Anonymous client creates `/leaderboard/anon`. Expected: `PERMISSION_DENIED`.
4. **Unverified Email Spoof**: Signed-in user with `email_verified: false` attempts update. Expected: `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Valid payload plus `isAdmin: true`. Expected: `PERMISSION_DENIED` (`hasOnly` rejects).
6. **Negative Coins Poisoning**: Payload sets `coins: -5000`. Expected: `PERMISSION_DENIED`.
7. **ID Poisoning**: Document ID contains spaces or exceeds 128 chars. Expected: `PERMISSION_DENIED`.
8. **Type Poisoning**: `username` is a number or 5KB string. Expected: `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: `createdAt` set to a past client date instead of `request.time`. Expected: `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: Update attempts to mutate `createdAt` or `uid`. Expected: `PERMISSION_DENIED`.
11. **PII Leak Attempt**: Payload adds `email: "user@example.com"` to leaderboard doc. Expected: `PERMISSION_DENIED`.
12. **Unbounded List Scrape**: List query with no `limit` or `limit(500)`. Expected: `PERMISSION_DENIED`.
