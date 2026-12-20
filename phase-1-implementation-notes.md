# Phase 1 implementation notes

## Scope completed in this source pass

- Refreshed the Workspace Library screen with a more deliberate visual hierarchy, a compact research-hub header, live workspace totals, search, ownership filters, clearer workspace cards, and a more considered create/edit flow.
- Preserved the existing WorkspaceContext API and Firestore/demo storage paths. The page continues to call the existing create, update, delete, select, invitation, and confirmation actions.
- Kept demo mode first-class. Its status is explicitly shown as browser-local demo storage; Firestore mode is labelled separately.
- Improved create/edit form validation feedback and added a close-on-backdrop interaction.

## Existing backend foundations found in the project

- Firebase web app configuration is present in `firebase-applet-config.json`.
- Firebase Authentication is initialized in `src/firebase/config.ts` and wrapped by `src/context/AuthContext.tsx`.
- Firestore service methods and record types exist in `src/firebase/services.ts` and `src/firebase/types.ts`.
- Workspace-scoped Firestore rules exist in `firestore.rules`, with a default-deny fallback and role-aware access helpers.
- Demo records and browser persistence are implemented in `src/services/demoStore.ts` and consumed by `src/context/WorkspaceContext.tsx`.

## Deployment checks still requiring the project owner's Firebase Console access

1. Confirm the configured Firebase project and Firestore database are owned/controlled by the team.
2. Confirm Authentication providers (Email/Password and Google) and authorized domains.
3. Deploy and test `firestore.rules` against the live database using the Firebase Emulator Suite first.
4. Verify every query in `src/firebase/services.ts` is permitted by the corresponding rules and required indexes exist.
5. Set up a production hosting target, domain, billing alerts, App Check, and monitoring.
6. Add Storage rules only when a concrete file-upload feature is enabled.

## Important distinction

The Firebase web API key in the client config is a public Firebase identifier, not a server secret. Access control must be enforced by Firestore/Storage rules, Authentication, and App Check. Never put Admin SDK credentials or private service-account keys in the frontend bundle.

## Validation status

`npm ci` could not complete in the execution environment because dependency installation timed out. Therefore a Vite production build and TypeScript check could not be run here. No claim of a successful build or live Firebase deployment is made. Run `npm ci`, `npm run lint`, and `npm run build` locally/CI before deployment.
