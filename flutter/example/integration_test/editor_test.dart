// Runs on a real device or emulator, with its real WebView: flutter test integration_test
import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:kolomkit/kolomkit.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('the editor loads, cleans, runs commands and exports', (tester) async {
    final ready = Completer<void>();
    final changes = <String>[];
    final controller = KolomKitController(html: '<p>কলম</p><script>alert(1)</script>');
    addTearDown(controller.dispose);
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: KolomKitEditor(controller: controller, onReady: ready.complete, onChanged: changes.add),
        ),
      ),
    );
    await tester.pump();
    await ready.future.timeout(const Duration(seconds: 60));
    expect(controller.html, '<p>কলম</p>');

    expect(await controller.run('insertHorizontalRule'), true);
    expect(await controller.getHtml(), contains('<hr>'));
    expect(changes.last, contains('<hr>'));

    await controller.setHtml('<h2>শিরোনাম</h2>');
    expect(await controller.getText(), 'শিরোনাম');
    expect((await controller.getWord()).take(2), [0x50, 0x4B]);
    await expectLater(controller.run('nothing'), throwsA(isA<KolomKitException>()));
  }, timeout: const Timeout(Duration(minutes: 5)));
}
