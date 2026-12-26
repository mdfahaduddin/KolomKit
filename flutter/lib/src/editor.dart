import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter/services.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import 'controller.dart';
import 'drafts.dart';
import 'types.dart';

/// A rich text editor. It fills the space it gets, so give it a height, for example with [Expanded].
///
/// ```dart
/// Expanded(child: KolomKitEditor(controller: controller, placeholder: 'Write something'))
/// ```
///
/// [readOnly], [placeholder] and the brightness can change while it is open. To change another setting, give the
/// editor a new [key].
class KolomKitEditor extends StatefulWidget {
  /// Creates an editor.
  const KolomKitEditor({
    super.key,
    this.controller,
    this.initialHtml = '',
    this.onChanged,
    this.onReady,
    this.onImageUpload,
    this.onFileUpload,
    this.onPickFiles,
    this.onMentions,
    this.onLinkTap,
    this.onCommentsChanged,
    this.onError,
    this.placeholder = '',
    this.readOnly = false,
    this.autofocus = false,
    this.brightness,
    this.colors = const KolomKitColors(),
    this.language = KolomKitLanguage.english,
    this.labels = const {},
    this.toolbar,
    this.showToolbar = true,
    this.disable = const [],
    this.embeds = const [],
    this.trackChangesAuthor,
    this.commentAuthor,
    this.canDeleteAllComments = false,
    this.draftName,
    this.printTitle = 'Document',
    this.wordCount = false,
    this.maxLength,
    this.maxFileSize = 20 * 1024 * 1024,
    this.baseUrl,
  }) : assert(controller == null || initialHtml == '', 'Give the HTML to the controller.'),
       assert(draftName == null || (draftName != '' && draftName.length <= 40), 'A draft name has 1 to 40 characters.');

  /// Reads and changes the text. Without one, use [initialHtml] and [onChanged].
  final KolomKitController? controller;

  /// The text to start with, if there is no [controller].
  final String initialHtml;

  /// Called with the HTML after each change people make, and after [KolomKitController.run].
  final ValueChanged<String>? onChanged;

  /// Called when the editor has loaded.
  final VoidCallback? onReady;

  /// Stores an image. Without it, images can only be added by web address.
  final Future<KolomKitUpload> Function(KolomKitFile file)? onImageUpload;

  /// Stores any other file, such as a PDF. Without it, only images can be uploaded.
  final Future<KolomKitUpload> Function(KolomKitFile file)? onFileUpload;

  /// Lets people choose files on Android, and returns their `file:` or `content:` addresses.
  ///
  /// Android does not show a file chooser for a WebView by itself, so upload buttons need this there. On other
  /// platforms it is not used.
  final Future<List<Uri>> Function(KolomKitFileRequest request)? onPickFiles;

  /// Finds people for the text after "@". Without it, "@" is only a character.
  final Future<List<KolomKitMention>> Function(String query)? onMentions;

  /// Opens a link that someone has tapped. Only http, https, mailto and tel links arrive here.
  final ValueChanged<Uri>? onLinkTap;

  /// Called after someone has written, answered, resolved or deleted a comment. Store [KolomKitController.comments].
  final ValueChanged<KolomKitCommentChange>? onCommentsChanged;

  /// Called when something fails, such as an upload.
  final ValueChanged<Object>? onError;

  /// Shown while there is no text.
  final String placeholder;

  /// Whether the text can only be read.
  final bool readOnly;

  /// Whether the cursor is in the text from the start.
  final bool autofocus;

  /// Light or dark. If null, it follows the text colour around the editor, and so the theme of the app.
  final Brightness? brightness;

  /// Colours of the editor itself.
  final KolomKitColors colors;

  /// The language of buttons and menus.
  final KolomKitLanguage language;

  /// Replaces texts of buttons and menus. The keys are at https://kolom-kit.vercel.app/docs/languages.
  final Map<String, String> labels;

  /// The buttons, in order, with "|" between groups. All of them if null.
  final List<String>? toolbar;

  /// Whether there is a toolbar.
  final bool showToolbar;

  /// Features to switch off, such as "table" or "video".
  final List<String> disable;

  /// Sites whose pages can be embedded, such as "codepen.io".
  final List<String> embeds;

  /// Tracks changes under this name. They are not tracked if null.
  final String? trackChangesAuthor;

  /// Who writes comments. Without it there is no comment button, but the text keeps the comments it has.
  final KolomKitAuthor? commentAuthor;

  /// Whether this person can delete the comments of others too. Check it on your server.
  final bool canDeleteAllComments;

  /// Keeps unsaved text on the device under this name, such as "post-12", and offers it the next time.
  ///
  /// Drafts are not encrypted. Put the user in the name, call [KolomKitController.clearDraft] once the text is saved,
  /// and [KolomKitDrafts.deleteAll] when someone signs out.
  final String? draftName;

  /// The name of a printed document, and of its PDF.
  final String printTitle;

  /// Whether the number of words and characters is below the text.
  final bool wordCount;

  /// The most characters people can type.
  final int? maxLength;

  /// The largest file people can add, in bytes.
  final int maxFileSize;

  /// The address of your site, for images with relative addresses. Never a site you do not control.
  final String? baseUrl;

  @override
  State<KolomKitEditor> createState() => _KolomKitEditorState();
}

class _KolomKitEditorState extends State<KolomKitEditor> {
  final String _token = _newToken();
  late final WebViewController _page;
  late final KolomKitConnection _connection = KolomKitConnection((script) => _page.runJavaScript(script))..clearDraft = _clearDraft;
  late KolomKitController _controller = widget.controller ?? KolomKitController(html: widget.initialHtml);
  Brightness? _shown;
  bool _hasLoaded = false;
  String? _draft;

  /// Whether there is text that the page has not sent as a draft yet.
  bool _isDraftLate = false;

  static String _newToken() {
    final random = Random.secure();
    return base64UrlEncode([for (var i = 0; i < 24; i++) random.nextInt(256)]);
  }

  /// Light text means a dark app. This works with every design library, whichever theme class it has.
  Brightness get _brightness {
    if (widget.brightness case final chosen?) return chosen;
    final text = DefaultTextStyle.of(context).style.color;
    if (text == null) return MediaQuery.platformBrightnessOf(context);
    return text.computeLuminance() > 0.5 ? Brightness.dark : Brightness.light;
  }

  @override
  void initState() {
    super.initState();
    _page = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(NavigationDelegate(onNavigationRequest: _onNavigation, onWebResourceError: _onResourceError))
      ..addJavaScriptChannel('KolomKitChannel', onMessageReceived: (message) => _onMessage(message.message));
    final platform = _page.platform;
    if (platform is AndroidWebViewController) unawaited(platform.setOnShowFileSelector(_pickFiles));
    unawaited(_load());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _updateBrightness();
  }

  @override
  void didUpdateWidget(KolomKitEditor old) {
    super.didUpdateWidget(old);
    _updateBrightness();
    if (widget.controller != old.controller) {
      _controller.detach(_connection);
      if (old.controller == null) _controller.dispose();
      _controller = widget.controller ?? KolomKitController(html: _controller.html);
      if (_hasStarted) unawaited(_useController());
    }
    if (!_hasStarted) return;
    if (widget.readOnly != old.readOnly) _send('setReadOnly', {'readOnly': widget.readOnly});
    if (widget.placeholder != old.placeholder) _send('setPlaceholder', {'placeholder': widget.placeholder});
  }

  @override
  void dispose() {
    if (_isDraftLate) unawaited(_keepDraft(jsonEncode({'html': _controller.html, 'time': DateTime.now().millisecondsSinceEpoch})));
    _controller.detach(_connection);
    _connection.close();
    if (widget.controller == null) _controller.dispose();
    super.dispose();
  }

  bool _hasStarted = false;
  String? _startHtml;
  List<KolomKitCommentThread>? _startComments;

  Future<void> _load() async {
    _hasLoaded = _hasStarted = false;
    final page = await rootBundle.loadString('packages/kolomkit/assets/editor.html');
    if (widget.draftName case final name?) {
      try {
        _draft = await readDraft(name);
      } catch (error) {
        if (mounted) widget.onError?.call(error);
      }
    }
    if (mounted) await _page.loadHtmlString(page, baseUrl: widget.baseUrl);
  }

  Future<void> _keepDraft(String? value) async {
    _isDraftLate = false;
    final name = widget.draftName;
    if (name == null) return;
    try {
      await writeDraft(name, value);
    } catch (error) {
      if (mounted) widget.onError?.call(error);
    }
  }

  Future<void> _clearDraft() {
    if (mounted && widget.draftName != null) _send('clearDraft', const {});
    return _keepDraft(null);
  }

  Future<void> _print(Map<String, Object?> message) async {
    try {
      await kolomKitDevice.invokeMethod<void>('print', {'html': message['html'], 'title': widget.printTitle, 'baseUrl': widget.baseUrl});
    } catch (error) {
      if (mounted) widget.onError?.call(error);
    }
  }

  void _takeComments(Map<String, Object?> message) {
    _controller.updateComments([
      for (final thread in message['threads']! as List<Object?>) KolomKitCommentThread.fromJson(thread! as Map<String, Object?>),
    ]);
    final change = message['change']! as Map<String, Object?>;
    final added = change['message'];
    widget.onCommentsChanged?.call(
      KolomKitCommentChange(
        type: KolomKitCommentChangeType.values.byName(change['type']! as String),
        thread: KolomKitCommentThread.fromJson(change['thread']! as Map<String, Object?>),
        message: added == null ? null : KolomKitCommentMessage.fromJson(added as Map<String, Object?>),
      ),
    );
  }

  /// Shows the text of a controller that came after the page had started.
  Future<void> _useController() async {
    final controller = _controller;
    _send('setComments', {'comments': _commentsOf(controller)});
    final Object? content;
    try {
      content = await _connection.call('setHtml', {'html': controller.html});
    } on KolomKitException {
      return; // The editor was closed meanwhile.
    }
    if (mounted && controller == _controller) controller.attach(_connection, content! as Map<String, Object?>);
  }

  void _updateBrightness() {
    if (_shown == _brightness) return;
    _shown = _brightness;
    // Before the page has loaded, this is what shows. macOS cannot do it.
    if (defaultTargetPlatform != TargetPlatform.macOS) {
      unawaited(
        _page.setBackgroundColor(widget.colors.surface ?? (_shown == Brightness.dark ? const Color(0xFF18181B) : const Color(0xFFFFFFFF))),
      );
    }
    if (_hasStarted) _send('setTheme', {'theme': _shown!.name});
  }

  void _send(String method, Map<String, Object?> args) => unawaited(_connection.send(method, args));

  List<Object?> _commentsOf(KolomKitController controller) => [for (final thread in controller.comments) thread.toJson()];

  void _start() {
    _startComments = _controller.comments;
    final colors = {'surface': widget.colors.surface, 'accent': widget.colors.accent, 'border': widget.colors.border};
    _send('init', {
      'token': _token,
      'html': _startHtml = _controller.html,
      'placeholder': widget.placeholder,
      'readOnly': widget.readOnly,
      'autoFocus': widget.autofocus,
      'theme': _brightness.name,
      'language': widget.language.code,
      'labels': widget.labels,
      'colors': {
        for (final MapEntry(:key, :value) in colors.entries)
          if (value != null) key: _css(value),
      },
      if (!widget.showToolbar) 'toolbar': false else 'toolbar': ?widget.toolbar,
      'disable': widget.disable,
      'embeds': widget.embeds,
      'trackChangesAuthor': ?widget.trackChangesAuthor,
      'wordCount': widget.wordCount,
      'maxLength': ?widget.maxLength,
      'maxFileSize': widget.maxFileSize,
      'canUploadImages': widget.onImageUpload != null,
      'canUploadFiles': widget.onFileUpload != null,
      'hasMentions': widget.onMentions != null,
      'comments': _commentsOf(_controller),
      'commentAuthor': ?widget.commentAuthor?.toJson(),
      'canDeleteAllComments': widget.canDeleteAllComments,
      'hasDraft': widget.draftName != null,
      'draft': ?_draft,
      'canPrint': const {TargetPlatform.android, TargetPlatform.iOS}.contains(defaultTargetPlatform),
    });
  }

  static String _css(Color color) {
    int part(double value) => (value * 255).round();
    return 'rgba(${part(color.r)}, ${part(color.g)}, ${part(color.b)}, ${color.a})';
  }

  void _onMessage(String text) {
    if (!mounted) return;
    final Object? message;
    try {
      message = jsonDecode(text);
    } on FormatException {
      return;
    }
    if (message is! Map<String, Object?>) return;
    // The page does not know the token yet. It takes only the first answer.
    if (message['type'] == 'ready') {
      _hasLoaded = true;
      return _start();
    }
    // Pages embedded in the text can also send messages, but they do not know the token.
    if (message['token'] != _token) return;
    switch (message['type']) {
      case 'started':
        _hasStarted = true;
        if (_controller.html == _startHtml && _controller.comments == _startComments) {
          _controller.attach(_connection, message);
        } else {
          // The app has replaced the text meanwhile.
          unawaited(_useController());
        }
        if (_shown != null) _send('setTheme', {'theme': _shown!.name});
        widget.onReady?.call();
      case 'change':
        _isDraftLate = widget.draftName != null;
        _controller.update(message);
        widget.onChanged?.call(_controller.html);
      case 'result':
        _connection.complete(message);
      case 'upload':
        unawaited(_upload(message));
      case 'mentions':
        unawaited(_findMentions(message));
      case 'comments':
        _takeComments(message);
      case 'draft':
        unawaited(_keepDraft(message['value'] as String?));
      case 'print':
        unawaited(_print(message));
      case 'link':
        final link = Uri.tryParse('${message['url']}');
        if (link != null && const {'http', 'https', 'mailto', 'tel'}.contains(link.scheme)) widget.onLinkTap?.call(link);
      case 'error':
        widget.onError?.call(KolomKitException('${message['message']}'));
    }
  }

  Future<void> _upload(Map<String, Object?> message) async {
    final id = message['id'];
    try {
      final file = KolomKitFile(
        name: '${message['name']}',
        mimeType: '${message['mimeType']}',
        bytes: base64Decode(message['data']! as String),
      );
      final store = message['isImage'] == true ? widget.onImageUpload : widget.onFileUpload;
      if (store == null) throw const KolomKitException('Files cannot be added here.');
      final result = await store(file);
      if (mounted) _send('uploaded', {'id': id, 'url': result.url, 'alt': ?result.alt, 'name': ?result.name});
    } catch (error) {
      // The page takes the placeholder away, and reports the error.
      if (mounted) _send('uploaded', {'id': id, 'error': '$error'});
    }
  }

  Future<void> _findMentions(Map<String, Object?> message) async {
    var found = const <KolomKitMention>[];
    try {
      found = await widget.onMentions?.call('${message['query']}') ?? found;
    } catch (error) {
      if (mounted) widget.onError?.call(error);
    }
    if (!mounted) return;
    _send('mentioned', {
      'id': message['id'],
      'items': [
        for (final item in found) {'id': item.id, 'label': item.label},
      ],
    });
  }

  /// The page never leaves, whatever is in the text. Only frames of embedded pages load something.
  NavigationDecision _onNavigation(NavigationRequest request) {
    final isAllowed = request.isMainFrame ? !_hasLoaded : const {'https', 'about'}.contains(Uri.tryParse(request.url)?.scheme);
    return isAllowed ? NavigationDecision.navigate : NavigationDecision.prevent;
  }

  void _onResourceError(WebResourceError error) {
    // iOS ends the page of an app in the background when memory is short. Start again with the last text.
    if (error.errorType != WebResourceErrorType.webContentProcessTerminated) return;
    _controller.detach(_connection);
    _connection.close();
    unawaited(_load());
  }

  Future<List<String>> _pickFiles(FileSelectorParams params) async {
    final pick = mounted ? widget.onPickFiles : null;
    if (pick == null) return const [];
    try {
      final files = await pick(
        KolomKitFileRequest(
          acceptTypes: [
            for (final type in params.acceptTypes)
              if (type.isNotEmpty) type,
          ],
          allowMultiple: params.mode == FileSelectorMode.openMultiple,
        ),
      );
      return [for (final file in files) '$file'];
    } catch (error) {
      if (mounted) widget.onError?.call(error);
      return const [];
    }
  }

  @override
  Widget build(BuildContext context) => WebViewWidget(
    controller: _page,
    // The text scrolls by itself, also inside a list.
    gestureRecognizers: {Factory<OneSequenceGestureRecognizer>(EagerGestureRecognizer.new)},
  );
}
