import 'package:customer_app/discovery.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pressgo_mobile/api.dart';

class CatalogApi extends PressGoApi {
  CatalogApi() : super('CUSTOMER', Uri.parse('https://pressgo.test/api'));
  @override
  Future<Json> get(String path) async {
    if (path == '/laundries/active') {
      return {
        'shops': [
          {'id': 7, 'name': 'Test Laundry', 'address': 'Test Street'},
        ],
      };
    }
    if (path == '/laundries/7') {
      return {
        'shop': {
          'id': 7,
          'name': 'Test Laundry',
          'address': 'Test Street',
          'status': 'ACTIVE',
          'services': [
            {'id': 8, 'name': 'Ironing', 'unitType': 'ITEM', 'price': '80'},
          ],
        },
      };
    }
    throw StateError('Unexpected path: $path');
  }
}

void main() {
  testWidgets(
    'opens a real-shaped catalog and calculates the selected service estimate',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(body: DiscoveryPage(api: CatalogApi())),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Test Laundry'));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Add Ironing'));
      await tester.pumpAndSettle();
      expect(find.text('Place order · Rs. 80.00'), findsOneWidget);
      await tester.ensureVisible(find.text('Place order · Rs. 80.00'));
      await tester.tap(find.text('Place order · Rs. 80.00'));
      await tester.pumpAndSettle();
      expect(find.text('Enter a pickup address.'), findsOneWidget);
    },
  );
}
