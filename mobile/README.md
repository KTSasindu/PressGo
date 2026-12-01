# PressGo mobile apps

The customer and driver Flutter apps use the same Express API and accounts as the web platform. The shared package implements secure session storage, role checks, account editing and the notification inbox.

| App | Workflows |
| --- | --- |
| Customer | Register, sign in, search active laundries, browse services and reviews, choose quantities, schedule pickup, place and cancel eligible orders, track the timeline, view payment records and review a completed order. |
| Driver | Sign in with an assigned driver account, view active and historical assignments, open external directions and confirm pickup or delivery when the backend allows it. |

## Run locally

Use Flutter 3.44.0 with Dart 3.12 and a configured Android emulator or iOS simulator. Start the API on port 5050 using the repository quick start. From the repository root run:

```sh
cd mobile
flutter pub get --enforce-lockfile
cd customer_app  # or driver_app
flutter run
```

Debug builds use the Android emulator host alias or the iOS simulator loopback address. For a physical device, use an accessible HTTPS API and pass its complete base URL including /api with `--dart-define=API_URL=https://your-api-host/api`. Release builds require this setting. Credentials are kept in platform secure storage. Refresh the inbox, order history or assignments to see changes from other roles. Payment screens display receipts and refunds recorded by platform operators.

## Verification and distribution

Run `flutter analyze --no-pub` from mobile and `flutter test --no-pub` inside each of pressgo_mobile, customer_app and driver_app. Android CI builds debug APKs for emulator testing. Verify booking, dispatch, notifications, external directions and persisted login on devices before distribution. Native release signing, iOS provisioning and store distribution require the project owner's accounts. No signing material belongs in Git.
