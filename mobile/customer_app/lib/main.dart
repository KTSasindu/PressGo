import 'package:flutter/material.dart';
import 'package:pressgo_mobile/account.dart';
import 'package:pressgo_mobile/api.dart';
import 'package:pressgo_mobile/app.dart';
import 'discovery.dart';
import 'orders.dart';

void main() =>
    runApp(PressGoApp(role: 'CUSTOMER', title: 'PressGo', home: customerHome));

Widget customerHome(PressGoApi api) => PressGoShell(
  api: api,
  destinations: const [
    NavigationDestination(
      icon: Icon(Icons.storefront_outlined),
      label: 'Laundries',
    ),
    NavigationDestination(
      icon: Icon(Icons.receipt_long_outlined),
      label: 'Orders',
    ),
  ],
  pages: [
    DiscoveryPage(api: api),
    OrdersPage(api: api),
  ],
);
