import 'package:flutter/material.dart';
import 'api.dart';
import 'widgets.dart';

class PressGoShell extends StatefulWidget {
  final PressGoApi api;
  final List<NavigationDestination> destinations;
  final List<Widget> pages;
  const PressGoShell({
    super.key,
    required this.api,
    required this.destinations,
    required this.pages,
  });
  @override
  State<PressGoShell> createState() => _PressGoShellState();
}

class _PressGoShellState extends State<PressGoShell> {
  int selected = 0;
  @override
  Widget build(BuildContext context) {
    final tabs = [
      ...widget.destinations,
      const NavigationDestination(
        icon: Icon(Icons.person_outline),
        label: 'Account',
      ),
    ];
    return Scaffold(
      appBar: AppBar(
        title: Text(tabs[selected].label),
        actions: [
          IconButton(
            tooltip: 'Notifications',
            icon: const Icon(Icons.notifications_outlined),
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(
                builder: (_) => NotificationsPage(api: widget.api),
              ),
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: selected == widget.pages.length
            ? ProfilePage(api: widget.api)
            : widget.pages[selected],
      ),
      bottomNavigationBar: NavigationBar(
        destinations: tabs,
        selectedIndex: selected,
        onDestinationSelected: (i) => setState(() => selected = i),
      ),
    );
  }
}

class NotificationsPage extends StatelessWidget {
  final PressGoApi api;
  const NotificationsPage({super.key, required this.api});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Notifications')),
    body: RemoteList(
      load: () => api.get('/notifications/my'),
      content: (data, refresh) {
        final notifications = rows(data, 'notifications');
        return [
          if (notifications.isEmpty) const Text('No notifications yet.'),
          if (notifications.any((n) => n['isRead'] == false))
            ActionButton('Mark all as read', () async {
              await api.patch('/notifications/my/read', {});
              await refresh();
            }),
          for (final n in notifications)
            Card(
              child: ListTile(
                leading: Icon(
                  n['isRead'] == true
                      ? Icons.drafts_outlined
                      : Icons.mark_email_unread_outlined,
                ),
                title: Text(n['title']),
                subtitle: Text('${n['message']}\n${localTime(n['createdAt'])}'),
                onTap: n['isRead'] == true
                    ? null
                    : () async {
                        try {
                          await api.patch('/notifications/${n['id']}/read', {});
                          await refresh();
                        } on ApiFailure catch (e) {
                          if (context.mounted) {
                            ScaffoldMessenger.of(
                              context,
                            ).showSnackBar(SnackBar(content: Text(e.message)));
                          }
                        }
                      },
              ),
            ),
        ];
      },
    ),
  );
}

class ProfilePage extends StatelessWidget {
  final PressGoApi api;
  const ProfilePage({super.key, required this.api});
  @override
  Widget build(BuildContext context) => Column(
    children: [
      Expanded(
        child: RemoteList(
          load: () => api.get('/auth/me'),
          content: (data, _) => [
            ProfileForm(
              key: ValueKey(data['user']['id']),
              api: api,
              user: data['user'],
            ),
            const Divider(height: 32),
            PasswordForm(api: api),
          ],
        ),
      ),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: ActionButton('Sign out', api.signOut),
      ),
    ],
  );
}

class PasswordForm extends StatefulWidget {
  final PressGoApi api;
  const PasswordForm({super.key, required this.api});
  @override
  State<PasswordForm> createState() => _PasswordFormState();
}

class _PasswordFormState extends State<PasswordForm> {
  final current = TextEditingController();
  final next = TextEditingController();
  @override
  void dispose() {
    current.dispose();
    next.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text('Password and sessions',
          style: Theme.of(context).textTheme.titleMedium),
      TextField(
        controller: current,
        obscureText: true,
        autofillHints: const [AutofillHints.password],
        decoration: const InputDecoration(labelText: 'Current password'),
      ),
      TextField(
        controller: next,
        obscureText: true,
        autofillHints: const [AutofillHints.newPassword],
        decoration: const InputDecoration(
          labelText: 'New password',
          helperText:
              '8+ characters with upper and lower case letters and a number. '
              'Other devices will be signed out.',
          helperMaxLines: 2,
        ),
      ),
      const SizedBox(height: 8),
      ActionButton('Change password', () async {
        await widget.api.changePassword(current.text, next.text);
        current.clear();
        next.clear();
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Password changed. Other devices were signed out.'),
            ),
          );
        }
      }),
      const SizedBox(height: 8),
      ActionButton('Sign out of all devices', widget.api.signOutEverywhere),
    ],
  );
}

class ProfileForm extends StatefulWidget {
  final PressGoApi api;
  final Json user;
  const ProfileForm({super.key, required this.api, required this.user});
  @override
  State<ProfileForm> createState() => _ProfileFormState();
}

class _ProfileFormState extends State<ProfileForm> {
  late final name = TextEditingController(text: widget.user['name']);
  late final phone = TextEditingController(text: widget.user['phone'] ?? '');
  @override
  void dispose() {
    name.dispose();
    phone.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text(
        widget.user['email'],
        style: Theme.of(context).textTheme.titleMedium,
      ),
      const SizedBox(height: 16),
      TextField(
        controller: name,
        maxLength: 100,
        decoration: const InputDecoration(labelText: 'Name'),
      ),
      TextField(
        controller: phone,
        maxLength: 25,
        keyboardType: TextInputType.phone,
        decoration: const InputDecoration(labelText: 'Phone (optional)'),
      ),
      ActionButton('Save contact details', () async {
        await widget.api.patch('/auth/me', {
          'name': name.text.trim(),
          'phone': phone.text.trim().isEmpty ? null : phone.text.trim(),
        });
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Contact details saved.')),
          );
        }
      }),
    ],
  );
}
