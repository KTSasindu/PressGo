import 'package:flutter/material.dart';
import 'package:pressgo_mobile/account.dart';
import 'package:pressgo_mobile/api.dart';
import 'package:pressgo_mobile/app.dart';
import 'package:pressgo_mobile/widgets.dart';
import 'package:url_launcher/url_launcher.dart';

void main() => runApp(
  PressGoApp(role: 'DRIVER', title: 'PressGo Driver', home: driverHome),
);

Widget driverHome(PressGoApi api) => PressGoShell(
  api: api,
  destinations: const [
    NavigationDestination(
      icon: Icon(Icons.local_shipping_outlined),
      label: 'Assignments',
    ),
    NavigationDestination(icon: Icon(Icons.history), label: 'History'),
  ],
  pages: [
    DeliveryPage(key: const ValueKey('active'), api: api, history: false),
    DeliveryPage(key: const ValueKey('history'), api: api, history: true),
  ],
);

bool archivedDelivery(Json assignment) =>
    assignment['deliveredAt'] != null ||
    [
      'DELIVERED',
      'COMPLETED',
      'CANCELLED',
      'REJECTED',
    ].contains(assignment['order']['status']);

class DeliveryPage extends StatelessWidget {
  final PressGoApi api;
  final bool history;
  const DeliveryPage({super.key, required this.api, required this.history});
  @override
  Widget build(BuildContext context) => RemoteList(
    load: () => api.get('/deliveries/my-deliveries'),
    content: (data, refresh) {
      final assignments = rows(
        data,
        'deliveries',
      ).where((a) => archivedDelivery(a) == history).toList();
      return [
        if (assignments.isEmpty)
          Text(
            history
                ? 'No finished assignments.'
                : 'No active assignments. Pull to refresh.',
          ),
        for (final a in assignments)
          AssignmentCard(api: api, assignment: a, refresh: refresh),
      ];
    },
  );
}

class AssignmentCard extends StatelessWidget {
  final PressGoApi api;
  final Json assignment;
  final Future<void> Function() refresh;
  const AssignmentCard({
    super.key,
    required this.api,
    required this.assignment,
    required this.refresh,
  });
  @override
  Widget build(BuildContext context) {
    final order = assignment['order'] as Json;
    final shop = order['laundryShop'] as Json;
    final customer = order['customer'] as Json;
    final pickup =
        order['status'] == 'ACCEPTED_BY_LAUNDRY' &&
        assignment['pickedUpAt'] == null;
    final deliver =
        order['status'] == 'READY_FOR_DELIVERY' &&
        assignment['deliveredAt'] == null;
    final active = !archivedDelivery(assignment);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              "Order #${order['id']} · ${shop['name']}",
              style: Theme.of(context).textTheme.titleMedium,
            ),
            Text(statusLabel(order['status'])),
            const SectionTitle('Customer'),
            Text("${customer['name']}\n${order['pickupAddress']}"),
            if ((customer['phone'] ?? '').isNotEmpty)
              SelectableText(customer['phone']),
            Text("Scheduled: ${localTime(order['pickupDate'])}"),
            if (active)
              DirectionsButton(
                label: 'Directions to customer',
                address: order['pickupAddress'],
              ),
            const SectionTitle('Laundry'),
            Text(shop['address']),
            if (active)
              DirectionsButton(
                label: 'Directions to shop',
                address: shop['address'],
              ),
            if (assignment['pickupNote'] != null)
              Text("Pickup note: ${assignment['pickupNote']}"),
            if (assignment['deliveryNote'] != null)
              Text("Delivery note: ${assignment['deliveryNote']}"),
            if (assignment['pickedUpAt'] != null)
              Text("Collected: ${localTime(assignment['pickedUpAt'])}"),
            if (assignment['deliveredAt'] != null)
              Text("Delivered: ${localTime(assignment['deliveredAt'])}"),
            if (order['status'] == 'PICKED_UP')
              const Text(
                'Hand the laundry to the shop. The owner confirms receipt.',
              ),
            if (pickup || deliver)
              ActionButton(
                pickup ? 'Confirm collection' : 'Confirm delivery',
                () async {
                  if (!await confirmAction(
                    context,
                    pickup
                        ? 'Collected from the customer?'
                        : 'Delivered to the customer?',
                    'Confirm',
                  )) {
                    return;
                  }
                  try {
                    await api.patch(
                      "/deliveries/${assignment['id']}/${pickup ? 'picked-up' : 'delivered'}",
                      {},
                    );
                  } finally {
                    await refresh();
                  }
                },
              ),
          ],
        ),
      ),
    );
  }
}

class DirectionsButton extends StatelessWidget {
  final String label, address;
  const DirectionsButton({
    super.key,
    required this.label,
    required this.address,
  });
  @override
  Widget build(BuildContext context) => TextButton.icon(
    icon: const Icon(Icons.directions_outlined),
    label: Text(label),
    onPressed: () async {
      final uri = Uri.https('www.google.com', '/maps/dir/', {
        'api': '1',
        'destination': address,
      });
      try {
        if (await launchUrl(uri, mode: LaunchMode.externalApplication)) return;
      } catch (_) {
        /* Keep the address available when the device has no handler. */
      }
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Unable to open directions on this device.'),
          ),
        );
      }
    },
  );
}
