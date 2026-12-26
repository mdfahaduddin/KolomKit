// Runs on a real device or emulator, with its real WebView: flutter test integration_test
import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:kolomkit/kolomkit.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('the editor loads, cleans, runs commands and exports', (tester) async {
    // ignore: avoid_print, says to run.sh that the test has begun
    print('KOLOMKIT TEST BEGINS');
    final errors = <Object>[];
    final ready = Completer<void>();
    final changes = <String>[];
    final controller = KolomKitController(html: '<p>কলম</p><script>alert(1)</script>');
    addTearDown(controller.dispose);
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: KolomKitEditor(
            controller: controller,
            onReady: ready.complete,
            onChanged: changes.add,
            onError: errors.add,
            commentAuthor: const KolomKitAuthor(id: '1', name: 'Rahim'),
            draftName: 'device-test',
          ),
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

    const formula = '<p><span class="kolom-math">x^2</span></p>';
    await controller.setHtml(formula);
    expect(controller.html, formula);
    await controller.run('insertHorizontalRule');
    // Drafts are written about a second after a change, with the Android and iOS code of the package.
    await Future<void>.delayed(const Duration(seconds: 3));
    await controller.clearDraft();
    await KolomKitDrafts.deleteAll();
    expect(errors, isEmpty);

    // Last, because the print window covers the app.
    await controller.print();
    await Future<void>.delayed(const Duration(seconds: 5));
    expect(errors, isEmpty);
  }, timeout: const Timeout(Duration(minutes: 5)));
}
