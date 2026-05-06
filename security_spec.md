# NodeRun Security Specification

## Data Invariants
1. **Task**: Must belong to the creator or be explicitly shared.
2. **Finance/Investment/Groceries/Notes**: Strictly private by default (owned by `userId`).
3. **Trash**: Only owners can trash items; trashed data must preserve the original `userId`.
4. **User Profile**: `email` is private and only readable by the owner.

## The Dirty Dozen Payloads

1. **Identity Spoofing**: Attempt to create a task with `userId` of another user.
2. **Ghost Field Injection**: Add `isVerified: true` to a user profile update.
3. **Orphaned Task**: Create a task with a massive ID size (resource exhaustion).
4. **Private Data Leak**: List `users` and try to see emails of others.
5. **Unauthorized Shared Update**: A user shared on a task tries to change the `title` (only `completed` should be allowed).
6. **State Shortcut**: Update a bill to `paid: true` without being the owner.
7. **Cross-User Trash Access**: Try to see or restore another user's trashed items.
8. **Malformed ID**: Create a document with ID `../../secrets`.
9. **Invalid Priority**: Set task priority to `ultra-high`.
10. **Timestamp Manipulation**: Provide a `createdAt` from 1970 to bypass filters.
11. **Negative Amount**: Set a transaction `amount` to `-1000` (if applicable, but logic check is needed).
12. **Shadow Field on Create**: Create a Note with an extra `admin: true` field.

## Security Rule Evaluation

| Collection | Identity Spoofing | State Shortcutting | Resource Poisoning |
| :--- | :--- | :--- | :--- |
| Users | Blocked by `auth.uid == userId` | Blocked by `hasOnly` | Blocked by string size |
| Tasks | Blocked by `isValidId` & `userId` check | Blocked by `hasOnly` for shared | Blocked by string size |
| Trash | Blocked by `isOwner` check | Blocked by `isValidTrash` | Blocked by ID check |
