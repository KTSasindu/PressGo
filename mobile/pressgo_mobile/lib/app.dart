import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'api.dart';
import 'widgets.dart';

typedef SignedInHome = Widget Function(PressGoApi api);

class PressGoApp extends StatefulWidget {
  final String role, title;
  final SignedInHome home;
  const PressGoApp({
    super.key,
    required this.role,
    required this.title,
    required this.home,
  });
  @override
  State<PressGoApp> createState() => _PressGoAppState();
}

class _PressGoAppState extends State<PressGoApp> {
  PressGoApi? api;
  String? error;
  bool ready = false;
  @override
  void initState() {
    super.initState();
    start();
  }

  Future<void> start() async {
    setState(() {
      ready = false;
      error = null;
    });
    try {
      api ??= PressGoApi(
        widget.role,
        apiOrigin(
          configured: const String.fromEnvironment('API_URL'),
          release: kReleaseMode,
          android: defaultTargetPlatform == TargetPlatform.android,
        ),
      )..addListener(changed);
      await api!.restore();
      if (mounted) setState(() => ready = true);
    } catch (e) {
      if (mounted) {
        setState(
          () => error = e is ApiFailure
              ? e.message
              : 'Unable to restore your session.',
        );
      }
    }
  }

  void changed() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    api?.removeListener(changed);
    api?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    key: ValueKey(api?.user?['id']),
    title: widget.title,
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xff006b66)),
      useMaterial3: true,
      inputDecorationTheme: const InputDecorationTheme(
        border: OutlineInputBorder(),
      ),
    ),
    home: !ready
        ? Scaffold(
            body: SafeArea(
              child: Center(
                child: error == null
                    ? const CircularProgressIndicator()
                    : Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(error!),
                            TextButton(
                              onPressed: start,
                              child: const Text('Retry'),
                            ),
                            if (api != null)
                              ActionButton('Forget saved session', () async {
                                await api!.signOut();
                                if (mounted) setState(() => ready = true);
                              }),
                          ],
                        ),
                      ),
              ),
            ),
          )
        : api!.user == null
        ? LoginScreen(api: api!, title: widget.title)
        : widget.home(api!),
  );
}

class LoginScreen extends StatefulWidget {
  final PressGoApi api;
  final String title;
  const LoginScreen({super.key, required this.api, required this.title});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final form = GlobalKey<FormState>();
  bool registering = false;
  String email = '', password = '', name = '';
  Future<void> submit() async {
    if (!form.currentState!.validate()) return;
    if (registering) {
      await widget.api.post('/auth/register', {
        'name': name.trim(),
        'email': email.trim(),
        'password': password,
      });
      if (!mounted) return;
      setState(() => registering = false);
    }
    await widget.api.signIn(email, password);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Form(
              key: form,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    widget.title,
                    style: Theme.of(context).textTheme.headlineLarge,
                  ),
                  SectionTitle(
                    registering ? 'Create customer account' : 'Sign in',
                  ),
                  if (registering)
                    TextFormField(
                      key: const ValueKey('name'),
                      decoration: const InputDecoration(labelText: 'Name'),
                      onChanged: (s) => name = s,
                      validator: (s) => (s ?? '').trim().length < 2
                          ? 'Enter your name'
                          : null,
                    ),
                  const SizedBox(height: 12),
                  TextFormField(
                    key: const ValueKey('email'),
                    keyboardType: TextInputType.emailAddress,
                    autocorrect: false,
                    decoration: const InputDecoration(labelText: 'Email'),
                    onChanged: (s) => email = s,
                    validator: (s) =>
                        s?.contains('@') == true ? null : 'Enter your email',
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    key: const ValueKey('password'),
                    obscureText: true,
                    enableSuggestions: false,
                    autocorrect: false,
                    decoration: InputDecoration(
                      labelText: 'Password',
                      helperText: registering
                          ? '8+ characters with uppercase, lowercase and a number'
                          : null,
                    ),
                    onChanged: (s) => password = s,
                    validator: (s) =>
                        (s ?? '').isEmpty ? 'Enter your password' : null,
                  ),
                  const SizedBox(height: 16),
                  ActionButton(
                    registering ? 'Register and sign in' : 'Sign in',
                    submit,
                  ),
                  if (widget.api.role == 'CUSTOMER')
                    TextButton(
                      onPressed: () =>
                          setState(() => registering = !registering),
                      child: Text(
                        registering
                            ? 'Use an existing account'
                            : 'Create an account',
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}
