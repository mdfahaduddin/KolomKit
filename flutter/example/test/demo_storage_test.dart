import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:kolomkit/kolomkit.dart';
import 'package:kolomkit_example/demo_storage.dart';

void main() {
  test('gives a stored image a web address on this device', () async {
    final storage = DemoStorage();
    addTearDown(storage.close);
    final file = KolomKitFile(name: 'a.png', mimeType: 'image/png', bytes: Uint8List.fromList(utf8.encode('AAA')));
    final url = Uri.parse(await storage.save(file));
    expect(url.scheme, 'http');
    expect(url.host, '127.0.0.1');

    Future<HttpClientResponse> get(Uri url) async => (await HttpClient().getUrl(url)).close();
    final response = await get(url);
    expect(response.headers.contentType?.mimeType, 'image/png');
    expect(await response.transform(utf8.decoder).join(), 'AAA');
    expect((await get(url.replace(path: '/9'))).statusCode, 404);
  });
}
