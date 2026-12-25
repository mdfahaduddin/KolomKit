import 'dart:io';

import 'package:kolomkit/kolomkit.dart';

/// Keeps images in memory and serves them to this device, in place of the server of a real app.
class DemoStorage {
  final _files = <KolomKitFile>[];
  Future<HttpServer>? _server;

  /// Stores the image and returns its address, which works until the app closes.
  Future<String> save(KolomKitFile file) async {
    final server = await (_server ??= _start());
    _files.add(file);
    return 'http://127.0.0.1:${server.port}/${_files.length - 1}';
  }

  Future<HttpServer> _start() async {
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    server.listen((request) {
      final file = _files.elementAtOrNull(int.tryParse(request.uri.path.substring(1)) ?? _files.length);
      final response = request.response;
      if (file == null) {
        response.statusCode = HttpStatus.notFound;
      } else {
        response.headers.contentType = ContentType.parse(file.mimeType);
        response.add(file.bytes);
      }
      response.close();
    });
    return server;
  }

  /// Stops serving.
  Future<void> close() async => (await _server)?.close(force: true);
}
