import 'dart:async';

import 'package:file_picker/file_picker.dart';
import 'package:kolomkit/kolomkit.dart';
import 'package:material_ui/material_ui.dart';

import 'demo_storage.dart';

void main() => runApp(const ExampleApp());

/// Shows the editor, with a button that shows its HTML.
class ExampleApp extends StatefulWidget {
  /// Creates the app.
  const ExampleApp({super.key});

  @override
  State<ExampleApp> createState() => _ExampleAppState();
}

class _ExampleAppState extends State<ExampleApp> {
  final _controller = KolomKitController(html: '<h2>KolomKit</h2><p>Write here. এখানে লিখুন।</p>');
  final _storage = DemoStorage();
  var _isDark = false;

  @override
  void dispose() {
    _controller.dispose();
    unawaited(_storage.close());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'KolomKit',
    theme: _isDark ? ThemeData.dark() : ThemeData.light(),
    home: Builder(
      builder: (context) => Scaffold(
        appBar: AppBar(
          title: const Text('KolomKit'),
          actions: [
            IconButton(icon: const Icon(Icons.dark_mode), tooltip: 'Theme', onPressed: () => setState(() => _isDark = !_isDark)),
            IconButton(icon: const Icon(Icons.code), tooltip: 'HTML', onPressed: () => _showHtml(context)),
          ],
        ),
        body: SafeArea(
          child: KolomKitEditor(
            controller: _controller,
            placeholder: 'Write something',
            wordCount: true,
            commentAuthor: const KolomKitAuthor(id: '1', name: 'Rahim'),
            draftName: 'example',
            printTitle: 'KolomKit example',
            // A real app stores the file and returns its web address.
            onImageUpload: (file) async => KolomKitUpload(await _storage.save(file), alt: file.name),
            onPickFiles: (request) async {
              final files = request.allowMultiple
                  ? await FilePicker.pickFiles(type: FileType.image)
                  : [?await FilePicker.pickFile(type: FileType.image)];
              return [for (final file in files) Uri.file(file.path!)];
            },
            onMentions: (query) async => [
              for (final (id, name) in const [('1', 'Rahim'), ('2', 'Karim'), ('3', 'আয়েশা')])
                if (name.toLowerCase().contains(query.toLowerCase())) KolomKitMention(id: id, label: name),
            ],
            onError: (error) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$error'))),
          ),
        ),
      ),
    ),
  );

  void _showHtml(BuildContext context) => showDialog<void>(
    context: context,
    builder: (context) => AlertDialog(content: SingleChildScrollView(child: SelectableText(_controller.html))),
  );
}
