import 'package:customer_app/main.dart' as app;
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:pressgo_mobile/api.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('customer restores a native session and opens a paid order', (
    tester,
  ) async {
    final api = PressGoApi('CUSTOMER', Uri.parse('http://127.0.0.1:5050/api'));
    addTearDown(api.dispose);
    await api.signIn(
      'kithsiri@pressgo.com',
      const String.fromEnvironment('FIXTURE_PASSWORD'),
    );
    app.main();
    await tester.pumpAndSettle();
    expect(find.text('Fresh Wash Laundry'), findsOneWidget);
    await tester.tap(find.text('Orders'));
    await tester.pumpAndSettle();
    await tester.tap(find.textContaining('· Fresh Wash Laundry'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('Method: CASH'), 180);
    expect(find.text('Method: CASH'), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
    await tester.tap(find.text('Account'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('email')), findsOneWidget);
    await api.restore();
    expect(api.user, isNull);
  });
}
