import 'package:driver_app/main.dart' as app;
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('driver signs in and sees delivered work in history', (
    tester,
  ) async {
    app.main();
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('email')),
      'driver@pressgo.com',
    );
    await tester.enterText(
      find.byKey(const ValueKey('password')),
      const String.fromEnvironment('FIXTURE_PASSWORD'),
    );
    final submit = find.widgetWithText(FilledButton, 'Sign in');
    await tester.ensureVisible(submit);
    await tester.tap(submit);
    await tester.pumpAndSettle();
    final empty = find.text('No active assignments. Pull to refresh.');
    for (var attempt = 0; attempt < 60 && empty.evaluate().isEmpty; attempt++) {
      await tester.pump(const Duration(milliseconds: 200));
    }
    expect(empty, findsOneWidget);
    await tester.tap(find.text('History'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Fresh Wash Laundry'), findsOneWidget);
    expect(find.text('Confirm delivery'), findsNothing);
    await tester.tap(find.text('Account'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('email')), findsOneWidget);
  });
}
