import 'package:flutter/material.dart';
import 'package:pressgo_mobile/api.dart';
import 'package:pressgo_mobile/widgets.dart';

class OrdersPage extends StatelessWidget {
  final PressGoApi api;
  const OrdersPage({super.key, required this.api});
  @override
  Widget build(BuildContext context) => RemoteList(
    load: () => api.get('/orders/my-orders'),
    content: (data, refresh) {
      final orders = rows(data, 'orders');
      return [
        if (orders.isEmpty) const Text('Your booked pickups will appear here.'),
        for (final o in orders)
          Card(
            child: ListTile(
              title: Text("#${o['id']} · ${o['laundryShop']['name']}"),
              subtitle: Text(
                "${statusLabel(o['status'])} · Rs. ${o['totalAmount']}\nPickup ${localTime(o['pickupDate'])}",
              ),
              trailing: const Icon(Icons.chevron_right),
              onTap: () async {
                await Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => OrderPage(api: api, id: o['id']),
                  ),
                );
                await refresh();
              },
            ),
          ),
      ];
    },
  );
}

class OrderPage extends StatelessWidget {
  final PressGoApi api;
  final int id;
  const OrderPage({super.key, required this.api, required this.id});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text('Order #$id')),
    body: RemoteList(
      load: () => api.get('/orders/$id'),
      content: (data, refresh) {
        final o = data['order'] as Json;
        final payment = o['payment'] as Json?;
        final review = o['review'] as Json?;
        return [
          SectionTitle(o['laundryShop']['name']),
          Text(statusLabel(o['status'])),
          Text("${localTime(o['pickupDate'])}\n${o['pickupAddress']}"),
          const SectionTitle('Services'),
          for (final item in rows(o, 'items'))
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(item['service']['name']),
              subtitle: Text(
                "${item['quantity']} ${item['service']['unitType']} × Rs. ${item['price']}",
              ),
            ),
          const SectionTitle('Payment'),
          Text("Rs. ${o['totalAmount']} · ${statusLabel(o['paymentStatus'])}"),
          if (payment != null) Text("Method: ${payment['method']}"),
          if (['PENDING', 'ACCEPTED_BY_LAUNDRY'].contains(o['status']))
            ActionButton('Cancel pickup', () async {
              if (!await confirmAction(
                context,
                'Cancel this pickup?',
                'Cancel pickup',
              )) {
                return;
              }
              await api.patch('/orders/$id/status', {'status': 'CANCELLED'});
              await refresh();
            }),
          const SectionTitle('Order timeline'),
          for (final entry in rows(o, 'statusHistory'))
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.check_circle_outline),
              title: Text(statusLabel(entry['status'])),
              subtitle: Text(localTime(entry['createdAt'])),
            ),
          if (o['status'] == 'COMPLETED' && review == null)
            ReviewForm(api: api, id: id, refresh: refresh),
          if (review != null) ...[
            const SectionTitle('Your review'),
            Text("${review['rating']}/5 · ${review['comment'] ?? ''}"),
          ],
        ];
      },
    ),
  );
}

class ReviewForm extends StatefulWidget {
  final PressGoApi api;
  final int id;
  final Future<void> Function() refresh;
  const ReviewForm({
    super.key,
    required this.api,
    required this.id,
    required this.refresh,
  });
  @override
  State<ReviewForm> createState() => _ReviewFormState();
}

class _ReviewFormState extends State<ReviewForm> {
  int? rating;
  String comment = '';
  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      const SectionTitle('Review your laundry'),
      DropdownButtonFormField<int>(
        decoration: const InputDecoration(labelText: 'Rating'),
        items: List.generate(
          5,
          (i) =>
              DropdownMenuItem(value: i + 1, child: Text('${i + 1} out of 5')),
        ),
        onChanged: (v) => setState(() => rating = v),
      ),
      const SizedBox(height: 12),
      TextField(
        decoration: const InputDecoration(labelText: 'Comment (optional)'),
        onChanged: (v) => comment = v,
      ),
      ActionButton(
        'Submit review',
        rating == null
            ? null
            : () async {
                await widget.api.post('/reviews', {
                  'orderId': widget.id,
                  'rating': rating,
                  'comment': comment.trim(),
                });
                await widget.refresh();
              },
      ),
    ],
  );
}
