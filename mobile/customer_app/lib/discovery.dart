import 'dart:convert';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:pressgo_mobile/api.dart';
import 'package:pressgo_mobile/widgets.dart';
import 'orders.dart';

class DiscoveryPage extends StatefulWidget {
  final PressGoApi api;
  const DiscoveryPage({super.key, required this.api});
  @override
  State<DiscoveryPage> createState() => _DiscoveryPageState();
}

class _DiscoveryPageState extends State<DiscoveryPage> {
  String search = '';
  @override
  Widget build(BuildContext context) => RemoteList(
    load: () => widget.api.get('/laundries/active'),
    content: (data, _) {
      final shops = rows(data, 'shops')
          .where(
            (s) => '${s['name']} ${s['address']}'.toLowerCase().contains(
              search.toLowerCase().trim(),
            ),
          )
          .toList();
      return [
        TextField(
          decoration: const InputDecoration(
            labelText: 'Search by shop or address',
            prefixIcon: Icon(Icons.search),
          ),
          onChanged: (value) => setState(() => search = value),
        ),
        const SizedBox(height: 12),
        if (shops.isEmpty)
          Text(
            search.isEmpty
                ? 'No active laundries yet.'
                : 'No matching laundries.',
          ),
        for (final shop in shops)
          Card(
            child: ListTile(
              title: Text(shop['name']),
              subtitle: Text(shop['address']),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => ShopPage(api: widget.api, shopId: shop['id']),
                ),
              ),
            ),
          ),
      ];
    },
  );
}

class ShopPage extends StatelessWidget {
  final PressGoApi api;
  final int shopId;
  const ShopPage({super.key, required this.api, required this.shopId});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Laundry services')),
    body: RemoteList(
      load: () => api.get('/laundries/$shopId'),
      content: (data, _) {
        final shop = data['shop'] as Json;
        final services = rows(shop, 'services');
        return [
          SectionTitle(shop['name']),
          Text(shop['address']),
          if (shop['openTime'] != null && shop['closeTime'] != null)
            Text("${shop['openTime']} – ${shop['closeTime']}"),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(
                builder: (_) => Scaffold(
                  appBar: AppBar(title: const Text('Customer reviews')),
                  body: RemoteList(
                    load: () => api.get('/reviews/shop/$shopId'),
                    content: (data, _) {
                      final reviews = rows(data, 'reviews');
                      return [
                        if (reviews.isEmpty)
                          const Text('No published reviews yet.'),
                        for (final r in reviews)
                          ListTile(
                            title: Text(
                              "${r['rating']}/5 · ${r['order']['customer']['name']}",
                            ),
                            subtitle: Text(r['comment'] ?? ''),
                          ),
                      ];
                    },
                  ),
                ),
              ),
            ),
            child: const Text('Read reviews'),
          ),
          if (services.isEmpty)
            const Text('This shop has no services available.'),
          if (services.isNotEmpty && shop['status'] == 'ACTIVE')
            BookingForm(key: ValueKey(shopId), api: api, shop: shop),
        ];
      },
    ),
  );
}

class BookingForm extends StatefulWidget {
  final PressGoApi api;
  final Json shop;
  const BookingForm({super.key, required this.api, required this.shop});
  @override
  State<BookingForm> createState() => _BookingFormState();
}

class _BookingFormState extends State<BookingForm> {
  final quantities = <int, double>{};
  final address = TextEditingController();
  DateTime? pickup;
  String? lastBooking, requestId;
  @override
  void dispose() {
    address.dispose();
    super.dispose();
  }

  Future<void> schedule() async {
    final now = DateTime.now();
    final day = await showDatePicker(
      context: context,
      initialDate: pickup ?? now,
      firstDate: DateUtils.dateOnly(now),
      lastDate: DateTime(now.year + 2),
    );
    if (day == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(pickup ?? now),
    );
    if (time == null || !mounted) return;
    setState(
      () => pickup = DateTime(
        day.year,
        day.month,
        day.day,
        time.hour,
        time.minute,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final services = rows(widget.shop, 'services');
    final items = [
      for (final s in services)
        if ((quantities[s['id']] ?? 0) > 0)
          {'serviceId': s['id'], 'quantity': quantities[s['id']]},
    ];
    final total = services.fold<double>(
      0,
      (sum, s) =>
          sum +
          double.parse(s['price'].toString()) * (quantities[s['id']] ?? 0),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final s in services)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    s['name'],
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  if (s['description'] != null) Text(s['description']),
                  Text("Rs. ${s['price']} / ${s['unitType']}"),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.end,
                    children: [
                      IconButton(
                        tooltip: "Remove ${s['name']}",
                        icon: const Icon(Icons.remove_circle_outline),
                        onPressed: (quantities[s['id']] ?? 0) <= 0
                            ? null
                            : () => setState(
                                () => quantities[s['id']] =
                                    quantities[s['id']]! -
                                    (s['unitType'] == 'KG' ? 0.5 : 1),
                              ),
                      ),
                      Text('${quantities[s['id']] ?? 0}'),
                      IconButton(
                        tooltip: "Add ${s['name']}",
                        icon: const Icon(Icons.add_circle_outline),
                        onPressed: () => setState(
                          () => quantities[s['id']] =
                              (quantities[s['id']] ?? 0) +
                              (s['unitType'] == 'KG' ? 0.5 : 1),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        const SectionTitle('Pickup'),
        TextField(
          controller: address,
          decoration: const InputDecoration(labelText: 'Pickup address'),
          minLines: 1,
          maxLines: 3,
        ),
        OutlinedButton.icon(
          onPressed: schedule,
          icon: const Icon(Icons.event),
          label: Text(
            pickup == null
                ? 'Choose date and time'
                : localTime(pickup!.toIso8601String()),
          ),
        ),
        ActionButton(
          'Place order · Rs. ${total.toStringAsFixed(2)}',
          items.isEmpty
              ? null
              : () async {
                  if (address.text.trim().length < 3) {
                    throw const ApiFailure('Enter a pickup address.');
                  }
                  if (pickup == null || !pickup!.isAfter(DateTime.now())) {
                    throw const ApiFailure('Choose a future pickup time.');
                  }
                  final booking = {
                    'laundryShopId': widget.shop['id'],
                    'pickupAddress': address.text.trim(),
                    'pickupDate': pickup!.toUtc().toIso8601String(),
                    'items': items,
                  };
                  final signature = jsonEncode(booking);
                  if (lastBooking != signature) {
                    final random = Random.secure();
                    requestId = List.generate(
                      16,
                      (_) =>
                          random.nextInt(256).toRadixString(16).padLeft(2, '0'),
                    ).join();
                    lastBooking = signature;
                  }
                  final result = await widget.api.post('/orders', {
                    ...booking,
                    'requestId': requestId,
                  });
                  if (!context.mounted) return;
                  Navigator.pushReplacement(
                    context,
                    MaterialPageRoute(
                      builder: (_) =>
                          OrderPage(api: widget.api, id: result['order']['id']),
                    ),
                  );
                },
        ),
      ],
    );
  }
}
