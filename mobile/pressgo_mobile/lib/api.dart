import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

typedef Json = Map<String, dynamic>;

List<Json> rows(Json data, String key) => (data[key] as List).cast<Json>();
String statusLabel(Object? status) =>
    status.toString().toLowerCase().replaceAll('_', ' ');
String localTime(Object? raw) {
  final value = DateTime.tryParse(raw?.toString() ?? '')?.toLocal();
  if (value == null) return 'Unavailable';
  return value.toString().substring(0, 16);
}

class ApiFailure implements Exception {
  final String message;
  final int? status;
  const ApiFailure(this.message, [this.status]);
  @override
  String toString() => message;
}

Uri apiOrigin({
  required String configured,
  required bool release,
  required bool android,
}) {
  final fallback = android
      ? 'http://10.0.2.2:5050/api'
      : 'http://127.0.0.1:5050/api';
  final uri = Uri.tryParse(
    configured.isEmpty && !release ? fallback : configured,
  );
  if (uri == null ||
      uri.host.isEmpty ||
      uri.hasQuery ||
      uri.hasFragment ||
      uri.userInfo.isNotEmpty ||
      (uri.scheme != 'https' &&
          !(uri.scheme == 'http' &&
              !release &&
              ['127.0.0.1', 'localhost', '10.0.2.2'].contains(uri.host)))) {
    throw const ApiFailure('Configure an HTTPS API_URL for this build.');
  }
  return uri.replace(path: uri.path.replaceFirst(RegExp(r'/+$'), ''));
}

class PressGoApi extends ChangeNotifier {
  final String role;
  final Uri base;
  final http.Client client;
  final FlutterSecureStorage storage;
  String? _token;
  Json? user;

  PressGoApi(
    this.role,
    this.base, {
    http.Client? client,
    this.storage = const FlutterSecureStorage(),
  }) : client = client ?? http.Client();

  String get _storageKey => 'pressgo.session.$role';

  Future<Json> request(String method, String path, {Json? body}) async {
    final token = _token;
    final request =
        http.Request(method, base.replace(path: '${base.path}$path'))
          ..followRedirects = false
          ..headers['Accept'] = 'application/json';
    if (token != null) request.headers['Authorization'] = 'Bearer $token';
    if (body != null) {
      request.headers['Content-Type'] = 'application/json';
      request.body = jsonEncode(body);
    }
    late http.Response response;
    try {
      response = await client
          .send(request)
          .then(http.Response.fromStream)
          .timeout(const Duration(seconds: 20));
    } on TimeoutException {
      throw const ApiFailure(
        'The request timed out. Refresh to check the current state.',
      );
    } on http.ClientException {
      throw const ApiFailure('Could not reach PressGo. Check your connection.');
    }
    if (response.statusCode == 401 && token != null && token == _token) {
      await signOut();
    }
    final Object? decoded;
    try {
      decoded = jsonDecode(utf8.decode(response.bodyBytes));
    } on FormatException {
      throw ApiFailure(
        'PressGo returned an unexpected response.',
        response.statusCode,
      );
    }
    if (decoded is! Json) throw const ApiFailure('Invalid API response.');
    if (response.statusCode < 200 || response.statusCode >= 300) {
      final errors = decoded['errors'];
      final message = errors is List && errors.isNotEmpty
          ? errors.first['message']
          : decoded['message'];
      throw ApiFailure(
        message?.toString() ?? 'Request failed.',
        response.statusCode,
      );
    }
    return decoded;
  }

  Future<Json> get(String path) => request('GET', path);
  Future<Json> post(String path, Json body) =>
      request('POST', path, body: body);
  Future<Json> patch(String path, Json body) =>
      request('PATCH', path, body: body);

  Future<void> restore() async {
    _token = await storage.read(key: _storageKey);
    if (_token == null) {
      if (user != null) {
        user = null;
        notifyListeners();
      }
      return;
    }
    try {
      final data = await get('/auth/me');
      if (data['user']['role'] != role) {
        await signOut();
        return;
      }
      user = data['user'] as Json;
      notifyListeners();
    } on ApiFailure catch (error) {
      if (error.status != 401) rethrow;
    }
  }

  Future<void> signIn(String email, String password) async {
    final data = await post('/auth/login', {
      'email': email.trim(),
      'password': password,
    });
    if (data['user']['role'] != role) {
      throw ApiFailure('Use a ${statusLabel(role)} account for this app.');
    }
    final token = data['token'] as String;
    await storage.write(key: _storageKey, value: token);
    _token = token;
    user = data['user'] as Json;
    notifyListeners();
  }

  /// Changes the password. The server revokes every other session and returns
  /// a new token for this device, which replaces the stored one.
  Future<void> changePassword(String current, String next) async {
    final data = await patch('/auth/me/password', {
      'currentPassword': current,
      'newPassword': next,
    });
    final token = data['token'] as String;
    await storage.write(key: _storageKey, value: token);
    _token = token;
    user = data['user'] as Json;
    notifyListeners();
  }

  /// Revokes every token for this account, then clears this device.
  Future<void> signOutEverywhere() async {
    await post('/auth/sign-out-everywhere', {});
    await signOut();
  }

  Future<void> signOut() async {
    _token = null;
    user = null;
    try {
      await storage.delete(key: _storageKey);
    } finally {
      notifyListeners();
    }
  }

  @override
  void dispose() {
    client.close();
    super.dispose();
  }
}
