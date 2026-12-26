import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';

import 'types.dart';

/// Something the editor could not do.
class KolomKitException implements Exception {
  /// Creates an exception.
  const KolomKitException(this.message);

  /// What went wrong.
  final String message;

  @override
  String toString() => 'KolomKitException: $message';
}

/// Sends calls to the page and waits for what comes back.
class KolomKitConnection {
  /// Creates a connection that runs JavaScript with [_run].
  KolomKitConnection(this._run);

  final Future<void> Function(String script) _run;

  /// Forgets the unsaved text of this editor.
  Future<void> Function()? clearDraft;
  final Map<int, Completer<Object?>> _waiting = {};
  int _lastId = 0;

  /// Calls a method of the page without waiting for a result.
  Future<void> send(String method, Map<String, Object?> args) =>
      _run('window.kolomKit.receive(${jsonEncode({'method': method, 'args': args})})');

  /// Calls a method of the page and gives its result.
  Future<Object?> call(String method, [Map<String, Object?> args = const {}]) {
    final id = ++_lastId;
    final result = _waiting[id] = Completer<Object?>();
    _run('window.kolomKit.receive(${jsonEncode({'id': id, 'method': method, 'args': args})})').catchError((Object error) {
      _waiting.remove(id)?.completeError(KolomKitException('$error'));
    });
    return result.future;
  }

  /// Takes a "result" message of the page.
  void complete(Map<String, Object?> message) {
    final result = _waiting.remove(message['id']);
    final error = message['error'];
    if (error == null) {
      result?.complete(message['value']);
    } else {
      result?.completeError(KolomKitException('$error'));
    }
  }

  /// Fails all calls that still wait.
  void close() {
    final waiting = [..._waiting.values];
    _waiting.clear();
    for (final result in waiting) {
      result.completeError(const KolomKitException('The editor was closed.'));
    }
  }
}

/// Reads and changes the text of a [KolomKitEditor], and tells listeners when it changes.
///
/// Calls made before the editor is ready wait for it. Dispose of the controller when you no longer need it.
class KolomKitController extends ChangeNotifier {
  /// Creates a controller for an editor that starts with [html], and with the [comments] your app has stored for it.
  KolomKitController({String html = '', List<KolomKitCommentThread> comments = const []})
    : _html = html,
      _comments = List.unmodifiable(comments);

  String _html;
  List<KolomKitCommentThread> _comments;
  bool _isEmpty = true;
  bool _isDisposed = false;
  KolomKitConnection? _connection;
  Completer<KolomKitConnection> _ready = Completer();

  /// The text as HTML, up to date with the last change.
  ///
  /// Like all HTML from a client, clean it on your server before you show it to others.
  String get html => _html;

  /// The comments, up to date with the last change. The HTML only marks their places, so store both.
  List<KolomKitCommentThread> get comments => _comments;

  /// Whether there is no text. True until the editor is ready.
  bool get isEmpty => _isEmpty;

  /// Whether the editor has loaded.
  bool get isReady => _connection != null;

  /// Replaces the text and clears undo history. Does not call `onChanged`.
  Future<void> setHtml(String html) async {
    _html = html;
    // An editor that has not loaded yet starts with it.
    if (!isReady) return _notify();
    update(await _call('setHtml', {'html': html}));
  }

  /// Shows these comments, for example after someone else has replied. Does not call `onCommentsChanged`.
  Future<void> setComments(List<KolomKitCommentThread> comments) async {
    _comments = List.unmodifiable(comments);
    _notify();
    if (!isReady) return;
    await _call('setComments', {
      'comments': [for (final thread in _comments) thread.toJson()],
    });
  }

  /// Opens the print window of the device, where people can also save a PDF. Not on macOS.
  Future<void> print() => _call('print');

  /// Forgets the draft that `KolomKitEditor.draftName` keeps. Call it once your app has saved the text.
  Future<void> clearDraft() async => (await _ready.future).clearDraft?.call();

  /// The text as HTML, asked from the editor itself.
  Future<String> getHtml() async => await _call('getHtml') as String;

  /// The text without formatting.
  Future<String> getText() async => await _call('getText') as String;

  /// The text as a Word document (.docx).
  Future<Uint8List> getWord() async => base64Decode(await _call('getWord') as String);

  /// Runs a command such as "toggleBold". Returns false if it does not apply here.
  ///
  /// The commands are at https://kolom-kit.vercel.app/docs/commands.
  Future<bool> run(String command, [Object? args]) async => await _call('run', {'name': command, 'args': ?args}) == true;

  /// Puts the cursor in the text.
  Future<void> focus() => _call('focus');

  /// Takes the cursor out of the text, which closes the keyboard.
  Future<void> blur() => _call('blur');

  Future<Object?> _call(String method, [Map<String, Object?> args = const {}]) async {
    if (_isDisposed) throw const KolomKitException('The controller was disposed of.');
    return (await _ready.future).call(method, args);
  }

  void _notify() {
    if (!_isDisposed) notifyListeners();
  }

  @override
  void dispose() {
    _isDisposed = true;
    super.dispose();
  }
}

/// What only the editor uses.
extension KolomKitControllerInternals on KolomKitController {
  /// Takes the HTML that the page reports.
  void update(Object? content) {
    if (content is! Map<String, Object?>) return;
    _html = content['html']! as String;
    _isEmpty = content['isEmpty']! as bool;
    _notify();
  }

  /// Takes the comments that the page reports.
  void updateComments(List<KolomKitCommentThread> comments) {
    _comments = List.unmodifiable(comments);
    _notify();
  }

  /// The page has started, with this content.
  void attach(KolomKitConnection connection, Map<String, Object?> content) {
    _connection = connection;
    if (!_ready.isCompleted) _ready.complete(connection);
    update(content);
  }

  /// The page has gone, or starts again.
  void detach(KolomKitConnection connection) {
    if (_connection != connection) return;
    _connection = null;
    _ready = Completer();
  }
}
