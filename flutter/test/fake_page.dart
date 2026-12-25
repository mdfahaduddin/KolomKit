import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';

/// Stands in for the WebView of a device, and records what the package asks of it.
class FakePlatform extends WebViewPlatform {
  late FakePage page;
  late FakeNavigation navigation;

  @override
  PlatformWebViewController createPlatformWebViewController(PlatformWebViewControllerCreationParams params) => page = FakePage(params);
  @override
  PlatformNavigationDelegate createPlatformNavigationDelegate(PlatformNavigationDelegateCreationParams params) =>
      navigation = FakeNavigation(params);
  @override
  PlatformWebViewWidget createPlatformWebViewWidget(PlatformWebViewWidgetCreationParams params) => FakeWidget(params);
}

class FakePage extends PlatformWebViewController {
  FakePage(super.params) : super.implementation();

  final List<Map<String, Object?>> calls = [];
  final List<String> pages = [];
  Color? background;
  late JavaScriptChannelParams channel;

  /// The arguments of the last call of a method.
  Map<String, Object?> last(String method) => calls.lastWhere((call) => call['method'] == method)['args']! as Map<String, Object?>;
  Iterable<Map<String, Object?>> of(String method) => calls.where((call) => call['method'] == method);
  String get token => last('init')['token']! as String;

  void sendText(String text) => channel.onMessageReceived(JavaScriptMessage(message: text));
  void send(String type, [Map<String, Object?> data = const {}]) => sendText(jsonEncode({'token': token, 'type': type, ...data}));

  /// What the real page does when it opens.
  void start({bool isEmpty = false}) {
    sendText('{"type":"ready"}');
    send('started', {'html': last('init')['html'], 'isEmpty': isEmpty});
  }

  /// Answers the last call of a method.
  void answer(String method, Object? value) => send('result', {'id': of(method).last['id'], 'value': value});

  @override
  Future<void> runJavaScript(String javaScript) async {
    final call = RegExp(r'^window\.kolomKit\.receive\((.*)\)$', dotAll: true).firstMatch(javaScript)!;
    calls.add(jsonDecode(call[1]!) as Map<String, Object?>);
  }

  @override
  Future<void> loadHtmlString(String html, {String? baseUrl}) async => pages.add(html);
  @override
  Future<void> addJavaScriptChannel(JavaScriptChannelParams params) async => channel = params;
  @override
  Future<void> setBackgroundColor(Color color) async => background = color;
  @override
  Future<void> setJavaScriptMode(JavaScriptMode mode) async {}
  @override
  Future<void> setPlatformNavigationDelegate(PlatformNavigationDelegate handler) async {}
}

class FakeNavigation extends PlatformNavigationDelegate {
  FakeNavigation(super.params) : super.implementation();

  late NavigationRequestCallback onRequest;
  late WebResourceErrorCallback onError;

  @override
  Future<void> setOnNavigationRequest(NavigationRequestCallback callback) async => onRequest = callback;
  @override
  Future<void> setOnWebResourceError(WebResourceErrorCallback callback) async => onError = callback;
}

class FakeWidget extends PlatformWebViewWidget {
  FakeWidget(super.params) : super.implementation();

  @override
  Widget build(BuildContext context) => const SizedBox.expand();
}
