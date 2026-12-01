import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:pressgo_mobile/api.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));
  test(
    'release builds require an explicit HTTPS API and debug HTTP is loopback-only',
    () {
      for (final configured in [
        '',
        'http://host.test/api',
        'https://user@host.test/api',
      ]) {
        expect(
          () =>
              apiOrigin(configured: configured, release: true, android: false),
          throwsA(isA<ApiFailure>()),
        );
      }
      expect(
        apiOrigin(configured: '', release: false, android: true).host,
        '10.0.2.2',
      );
      expect(
        apiOrigin(
          configured: 'https://host.test/api/',
          release: true,
          android: false,
        ).path,
        '/api',
      );
    },
  );
  test('wrong-role login cannot persist a session', () async {
    final api = PressGoApi(
      'DRIVER',
      Uri.parse('https://host.test/api'),
      client: MockClient(
        (_) async => http.Response(
          jsonEncode({
            'user': {'id': 5, 'role': 'CUSTOMER'},
            'token': 'fixture',
          }),
          200,
        ),
      ),
    );
    await expectLater(
      api.signIn('a@example.test', 'fixture'),
      throwsA(isA<ApiFailure>()),
    );
    expect(api.user, isNull);
    expect(await api.storage.read(key: 'pressgo.session.DRIVER'), isNull);
  });
  test(
    'authenticated requests carry the session and an expired session is cleared',
    () async {
      final client = MockClient((request) async {
        switch (request.url.path) {
          case '/api/auth/login':
            return http.Response(
              jsonEncode({
                'user': {'id': 1, 'role': 'DRIVER'},
                'token': 'fixture-token',
              }),
              200,
            );
          case '/api/auth/me':
            expect(request.headers['Authorization'], 'Bearer fixture-token');
            return http.Response(
              jsonEncode({
                'user': {'id': 1, 'role': 'DRIVER'},
              }),
              200,
            );
          default:
            expect(request.headers['Authorization'], 'Bearer fixture-token');
            return http.Response('{"message":"Please sign in again"}', 401);
        }
      });
      final api = PressGoApi(
        'DRIVER',
        Uri.parse('https://host.test/api'),
        client: client,
      );
      await api.signIn('driver@example.test', 'fixture');
      final resumed = PressGoApi('DRIVER', api.base, client: client);
      await resumed.restore();
      expect(resumed.user?['id'], 1);
      await expectLater(
        resumed.get('/deliveries/my-deliveries'),
        throwsA(isA<ApiFailure>()),
      );
      expect(resumed.user, isNull);
      expect(await resumed.storage.read(key: 'pressgo.session.DRIVER'), isNull);
    },
  );
}
