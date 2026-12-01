import 'package:driver_app/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pressgo_mobile/api.dart';

class DeliveryApi extends PressGoApi {
  DeliveryApi() : super('DRIVER', Uri.parse('https://pressgo.test/api'));
  final calls = <String>[];
  String status = 'ACCEPTED_BY_LAUNDRY';
  @override
  Future<Json> get(String path) async {
    expect(path, '/deliveries/my-deliveries');
    return {
      'deliveries': [
        {
          'id': 31,
          'pickedUpAt': status == 'PICKED_UP' ? '2026-01-01T12:00:00Z' : null,
          'order': {
            'id': 2,
            'status': status,
            'laundryShop': {'name': 'Test Shop', 'address': 'Test Road'},
            'customer': {'name': 'Test Customer'},
            'pickupAddress': 'Test pickup',
            'pickupDate': '2026-01-01T12:00:00Z',
          },
        },
      ],
    };
  }

  @override
  Future<Json> patch(String path, Json body) async {
    calls.add(path);
    status = 'PICKED_UP';
    return {};
  }
}

void main() {
  testWidgets(
    'confirmed pickup uses the assignment ID and waits for laundry handover',
    (tester) async {
      final api = DeliveryApi();
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(body: DeliveryPage(api: api, history: false)),
        ),
      );
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Confirm collection'));
      await tester.tap(find.text('Confirm collection'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm'));
      await tester.pumpAndSettle();
      expect(api.calls, ['/deliveries/31/picked-up']);
      expect(find.text('Confirm delivery'), findsNothing);
      expect(find.textContaining('owner confirms receipt'), findsOneWidget);
    },
  );
  test('closed and legacy delivered assignments belong to history', () {
    for (final status in ['CANCELLED', 'DELIVERED', 'COMPLETED', 'REJECTED']) {
      expect(
        archivedDelivery({
          'order': {'status': status},
        }),
        isTrue,
      );
    }
    expect(
      archivedDelivery({
        'order': {'status': 'READY_FOR_DELIVERY'},
      }),
      isFalse,
    );
  });
}
