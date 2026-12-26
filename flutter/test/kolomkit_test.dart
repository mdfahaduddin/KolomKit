import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kolomkit/kolomkit.dart';
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';

import 'fake_page.dart';

void main() {
  late FakePlatform platform;
  late Directory folder;
  final printed = <Object?>[];
  setUp(() {
    WebViewPlatform.instance = platform = FakePlatform();
    // A cached page belongs to the clock of the test before.
    rootBundle.clear();
    folder = Directory.systemTemp.createTempSync('kolomkit');
    addTearDown(() => folder.deleteSync(recursive: true));
    printed.clear();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('kolomkit'), (
      call,
    ) async {
      if (call.method == 'draftsFolder') return folder.path;
      printed.add(call.arguments);
      return null;
    });
  });

  Future<FakePage> show(WidgetTester tester, KolomKitEditor editor, {bool start = true, ThemeData? theme}) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: theme,
        home: Scaffold(body: editor),
      ),
    );
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
    await tester.pump();
    if (start) platform.page.start();
    return platform.page;
  }

  testWidgets('loads the page of the package and starts it with the text', (tester) async {
    var ready = 0;
    final page = await show(
      tester,
      KolomKitEditor(
        initialHtml: '<p>"কলম"</p>',
        onReady: () => ready++,
        toolbar: const ['bold', '|', 'link'],
        language: KolomKitLanguage.bangla,
        colors: const KolomKitColors(accent: Color(0xFF0F766E)),
      ),
    );
    expect(page.pages.single, contains('Content-Security-Policy'));
    expect(page.last('init'), containsPair('html', '<p>"কলম"</p>'));
    expect(page.last('init'), containsPair('toolbar', ['bold', '|', 'link']));
    expect(page.last('init'), containsPair('language', 'bn'));
    expect(page.last('init'), containsPair('colors', {'accent': 'rgba(15, 118, 110, 1.0)'}));
    expect(page.last('init'), containsPair('canUploadImages', false));
    expect(page.token.length, 32);
    expect(ready, 1);
  });

  testWidgets('reports changes, and keeps the controller up to date', (tester) async {
    final changes = <String>[];
    final controller = KolomKitController(html: '<p>a</p>');
    addTearDown(controller.dispose);
    var told = 0;
    controller.addListener(() => told++);
    final page = await show(tester, KolomKitEditor(controller: controller, onChanged: changes.add));
    expect(controller.isReady, true);
    told = 0;
    page.send('change', {'html': '<p>ab</p>', 'isEmpty': false});
    expect(changes, ['<p>ab</p>']);
    expect(controller.html, '<p>ab</p>');
    expect(controller.isEmpty, false);
    expect(told, 1);
  });

  testWidgets('ignores messages without the token, and broken ones', (tester) async {
    final changes = <String>[];
    final links = <Uri>[];
    final page = await show(tester, KolomKitEditor(onChanged: changes.add, onLinkTap: links.add));
    page
      ..sendText('{"type":"change","html":"<p>evil</p>","isEmpty":false}')
      ..sendText('{"token":"guess","type":"link","url":"https://evil.test"}')
      ..sendText('not json')
      ..sendText('[1]');
    expect(changes, isEmpty);
    expect(links, isEmpty);
  });

  testWidgets('asks the page for results', (tester) async {
    final controller = KolomKitController();
    addTearDown(controller.dispose);
    final early = controller.getText();
    final page = await show(tester, KolomKitEditor(controller: controller));
    await tester.pump();
    page.answer('getText', 'hello');
    expect(await early, 'hello');

    final ran = controller.run('setLink', {'href': "https://a.test/'\u2028"});
    await tester.pump();
    expect(page.last('run'), {
      'name': 'setLink',
      'args': {'href': "https://a.test/'\u2028"},
    });
    page.answer('run', true);
    expect(await ran, true);

    final word = controller.getWord();
    await tester.pump();
    page.answer('getWord', 'UEs=');
    expect(await word, [0x50, 0x4B]);

    final wrong = expectLater(controller.run('nothing'), throwsA(isA<KolomKitException>()));
    await tester.pump();
    page.send('result', {'id': page.of('run').last['id'], 'error': 'There is no "nothing".'});
    await wrong;
  });

  testWidgets('calls that still wait fail when the editor closes', (tester) async {
    final controller = KolomKitController();
    addTearDown(controller.dispose);
    await show(tester, KolomKitEditor(controller: controller));
    final waiting = expectLater(controller.getText(), throwsA(isA<KolomKitException>()));
    await tester.pump();
    await tester.pumpWidget(const SizedBox());
    await waiting;
    expect(controller.isReady, false);
  });

  testWidgets('new HTML goes to the page, and comes back clean', (tester) async {
    final controller = KolomKitController(html: '<p>old</p>');
    addTearDown(controller.dispose);
    final page = await show(tester, KolomKitEditor(controller: controller), start: false);
    page.sendText('{"type":"ready"}');
    // Between the start of the page and its answer.
    await controller.setHtml('<p>new</p>');
    page.send('started', {'html': '<p>old</p>', 'isEmpty': false});
    await tester.pump();
    expect(page.last('setHtml'), {'html': '<p>new</p>'});
    page.answer('setHtml', {'html': '<p>new</p>', 'isEmpty': false});
    await tester.pump();
    expect(controller.html, '<p>new</p>');

    final done = controller.setHtml('<p>x</p><script></script>');
    await tester.pump();
    page.answer('setHtml', {'html': '<p>x</p>', 'isEmpty': false});
    await done;
    expect(controller.html, '<p>x</p>');
  });

  testWidgets('uploads go to the app, and failures back to the page', (tester) async {
    KolomKitFile? got;
    final page = await show(
      tester,
      KolomKitEditor(
        onImageUpload: (file) async {
          got = file;
          return const KolomKitUpload('https://cdn.test/a.png', alt: 'A');
        },
        onFileUpload: (file) async => throw Exception('no space'),
      ),
    );
    page.send('upload', {'id': 1, 'isImage': true, 'name': 'a.png', 'mimeType': 'image/png', 'data': 'QUFB'});
    await tester.pump();
    expect(got!.name, 'a.png');
    expect(got!.mimeType, 'image/png');
    expect(got!.bytes, Uint8List.fromList(utf8.encode('AAA')));
    expect(page.last('uploaded'), {'id': 1, 'url': 'https://cdn.test/a.png', 'alt': 'A'});
    page.send('upload', {'id': 2, 'isImage': false, 'name': 'a.pdf', 'mimeType': 'application/pdf', 'data': ''});
    await tester.pump();
    expect(page.last('uploaded'), {'id': 2, 'error': 'Exception: no space'});
  });

  testWidgets('finds people to mention, and an error gives an empty list', (tester) async {
    final errors = <Object>[];
    final page = await show(
      tester,
      KolomKitEditor(
        onError: errors.add,
        onMentions: (query) async => query == 'ra' ? const [KolomKitMention(id: '7', label: 'Rahim')] : throw Exception('offline'),
      ),
    );
    page.send('mentions', {'id': 1, 'query': 'ra'});
    await tester.pump();
    expect(page.last('mentioned'), {
      'id': 1,
      'items': [
        {'id': '7', 'label': 'Rahim'},
      ],
    });
    page.send('mentions', {'id': 2, 'query': 'x'});
    await tester.pump();
    expect(page.last('mentioned'), {'id': 2, 'items': <Object>[]});
    expect(errors, hasLength(1));
  });

  testWidgets('opens only safe links', (tester) async {
    final links = <Uri>[];
    final page = await show(tester, KolomKitEditor(onLinkTap: links.add));
    for (final url in ['https://a.test/', 'javascript:alert(1)', 'intent://x', 'file:///etc/passwd', 'mailto:a@b.test']) {
      page.send('link', {'url': url});
    }
    expect(links.map((link) => link.scheme), ['https', 'mailto']);
  });

  testWidgets('the page cannot leave', (tester) async {
    Future<NavigationDecision> go(String url, {required bool isMainFrame}) async =>
        platform.navigation.onRequest(NavigationRequest(url: url, isMainFrame: isMainFrame));
    await show(tester, const KolomKitEditor(), start: false);
    expect(await go('about:blank', isMainFrame: true), NavigationDecision.navigate);
    platform.page.start();
    expect(await go('https://evil.test/', isMainFrame: true), NavigationDecision.prevent);
    expect(await go('about:blank', isMainFrame: true), NavigationDecision.prevent);
    expect(await go('https://www.youtube-nocookie.com/embed/x', isMainFrame: false), NavigationDecision.navigate);
    expect(await go('intent://x', isMainFrame: false), NavigationDecision.prevent);
  });

  testWidgets('follows the theme and changed settings', (tester) async {
    final page = await show(tester, const KolomKitEditor(), theme: ThemeData.light());
    expect(page.last('init'), containsPair('theme', 'light'));
    expect(page.background, const Color(0xFFFFFFFF));
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData.dark(),
        home: const Scaffold(body: KolomKitEditor(readOnly: true, placeholder: 'x')),
      ),
    );
    await tester.pumpAndSettle();
    expect(page.last('setTheme'), {'theme': 'dark'});
    expect(page.last('setReadOnly'), {'readOnly': true});
    expect(page.last('setPlaceholder'), {'placeholder': 'x'});
    expect(page.background, const Color(0xFF18181B));
  });

  testWidgets('a new controller shows its text in the same page', (tester) async {
    final first = KolomKitController(html: '<p>1</p>');
    final second = KolomKitController(html: '<p>2</p>');
    addTearDown(first.dispose);
    addTearDown(second.dispose);
    final page = await show(tester, KolomKitEditor(controller: first));
    await show(tester, KolomKitEditor(controller: second), start: false);
    expect(page.last('setHtml'), {'html': '<p>2</p>'});
    page.answer('setHtml', {'html': '<p>2</p>', 'isEmpty': false});
    await tester.pump();
    expect(first.isReady, false);
    expect(second.isReady, true);
    expect(page.pages, hasLength(1));
  });

  testWidgets('starts again with the last text when iOS has ended the page', (tester) async {
    final page = await show(tester, const KolomKitEditor(initialHtml: '<p>a</p>'));
    page.send('change', {'html': '<p>ab</p>', 'isEmpty': false});
    platform.navigation.onError(
      const WebResourceError(errorCode: 2, description: '', errorType: WebResourceErrorType.webContentProcessTerminated),
    );
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
    expect(page.pages, hasLength(2));
    page.start();
    expect(page.last('init'), containsPair('html', '<p>ab</p>'));
  });

  final thread = KolomKitCommentThread(
    id: 't1',
    isResolved: false,
    messages: [
      KolomKitCommentMessage(
        id: 'm1',
        author: const KolomKitAuthor(id: '2', name: 'Karim'),
        text: 'Why?',
        time: DateTime.utc(2026, 12, 1, 10),
      ),
    ],
  );

  testWidgets('comments go to the page, and changes to the app', (tester) async {
    final controller = KolomKitController(html: '<p>a</p>', comments: [thread]);
    addTearDown(controller.dispose);
    final changes = <KolomKitCommentChange>[];
    final page = await show(
      tester,
      KolomKitEditor(
        controller: controller,
        commentAuthor: const KolomKitAuthor(id: '7', name: 'Rahim'),
        onCommentsChanged: changes.add,
      ),
    );
    expect(page.last('init'), containsPair('comments', [thread.toJson()]));
    expect(page.last('init'), containsPair('commentAuthor', {'id': '7', 'name': 'Rahim'}));
    final answered = thread.toJson()..['isResolved'] = true;
    page.send('comments', {
      'threads': [answered],
      'change': {'type': 'resolve', 'thread': answered},
    });
    expect(controller.comments.single.isResolved, true);
    expect(changes.single.type, KolomKitCommentChangeType.resolve);
    expect(changes.single.thread.id, 't1');
    expect(changes.single.message, null);

    final done = controller.setComments([]);
    await tester.pump();
    expect(page.last('setComments'), {'comments': <Object>[]});
    page.answer('setComments', null);
    await done;
    expect(controller.comments, isEmpty);
    expect(changes, hasLength(1));
  });

  testWidgets('comments that arrive while the page starts are not lost', (tester) async {
    final controller = KolomKitController(html: '<p>a</p>');
    addTearDown(controller.dispose);
    final page = await show(tester, KolomKitEditor(controller: controller), start: false);
    page.sendText('{"type":"ready"}');
    await controller.setComments([thread]);
    page.send('started', {'html': '<p>a</p>', 'isEmpty': false});
    await tester.pump();
    expect(page.last('setComments'), {
      'comments': [thread.toJson()],
    });
  });

  test('comments survive being stored as JSON', () {
    final copy = KolomKitCommentThread.fromJson(jsonDecode(jsonEncode(thread.toJson())) as Map<String, Object?>);
    expect(copy.toJson(), thread.toJson());
    expect(copy.messages.single.time, DateTime.utc(2026, 12, 1, 10));
  });

  /// Files need real time, and what waits for them the time of the test.
  Future<void> wait(WidgetTester tester) async {
    for (var i = 0; i < 20; i++) {
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 10)));
      await tester.pump();
    }
  }

  testWidgets('keeps a draft on the device and gives it back', (tester) async {
    const editor = KolomKitEditor(draftName: 'post/12');
    final page = await show(tester, editor, start: false);
    await wait(tester);
    page.start();
    expect(page.last('init'), containsPair('hasDraft', true));
    expect(page.last('init').containsKey('draft'), false);
    page.send('draft', {'value': '{"html":"<p>কলম</p>","time":1}'});
    await wait(tester);
    await tester.pumpWidget(const SizedBox());
    final again = await show(tester, editor, start: false);
    await wait(tester);
    again.start();
    expect(again.last('init'), containsPair('draft', '{"html":"<p>কলম</p>","time":1}'));
    // Another document has its own.
    await tester.pumpWidget(const SizedBox());
    final other = await show(tester, const KolomKitEditor(draftName: 'post/13'), start: false);
    await wait(tester);
    other.start();
    expect(other.last('init').containsKey('draft'), false);
  });

  testWidgets('the last words are kept when the editor closes at once, unless the app has saved them', (tester) async {
    final page = await show(tester, const KolomKitEditor(draftName: 'a'));
    page.send('change', {'html': '<p>last words</p>', 'isEmpty': false});
    await tester.pumpWidget(const SizedBox());
    await wait(tester);
    expect(folder.listSync().whereType<File>().single.readAsStringSync(), contains('last words'));

    final controller = KolomKitController();
    addTearDown(controller.dispose);
    await show(tester, KolomKitEditor(controller: controller, draftName: 'a'), start: false);
    await wait(tester);
    platform.page.start();
    platform.page.send('change', {'html': '<p>saved</p>', 'isEmpty': false});
    unawaited(controller.clearDraft());
    await tester.pump();
    await tester.pumpWidget(const SizedBox());
    await wait(tester);
    expect(folder.listSync(), isEmpty);
  });

  testWidgets('all drafts can be deleted, for example when someone signs out', (tester) async {
    final page = await show(tester, const KolomKitEditor(draftName: 'a'));
    page.send('draft', {'value': '{}'});
    await wait(tester);
    expect(folder.listSync(), hasLength(1));
    unawaited(KolomKitDrafts.deleteAll());
    await wait(tester);
    expect(folder.existsSync() ? folder.listSync() : const <Object>[], isEmpty);
    folder.createSync();
  });

  testWidgets('without a name nothing is kept', (tester) async {
    final page = await show(tester, const KolomKitEditor());
    expect(page.last('init'), containsPair('hasDraft', false));
    page.send('change', {'html': '<p>private</p>', 'isEmpty': false});
    await tester.pumpWidget(const SizedBox());
    await wait(tester);
    expect(folder.listSync(), isEmpty);
  });

  testWidgets('prints with the print window of the device', (tester) async {
    final controller = KolomKitController();
    addTearDown(controller.dispose);
    final page = await show(tester, KolomKitEditor(controller: controller, printTitle: 'Letter', baseUrl: 'https://a.test/'));
    expect(page.last('init'), containsPair('canPrint', true));
    final done = controller.print();
    await tester.pump();
    page
      ..send('print', {'html': '<p>a</p>'})
      ..answer('print', null);
    await done;
    await tester.pump();
    expect(printed, [
      {'html': '<p>a</p>', 'title': 'Letter', 'baseUrl': 'https://a.test/'},
    ]);
  }, variant: const TargetPlatformVariant({TargetPlatform.android, TargetPlatform.iOS}));

  testWidgets('macOS has no print button yet', (tester) async {
    final page = await show(tester, const KolomKitEditor());
    expect(page.last('init'), containsPair('canPrint', false));
  }, variant: TargetPlatformVariant.only(TargetPlatform.macOS));
}
