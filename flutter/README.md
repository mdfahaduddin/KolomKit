# KolomKit for Flutter

A free rich text editor (WYSIWYG) for Flutter: headings, lists, tables, images, links, code, mentions, tracked changes and a Bangla interface. You give it HTML and get HTML back. MIT licence, no account, no key.

It shows the [KolomKit](https://kolom-kit.vercel.app) web editor in a WebView. Everything is inside the package, so it also works without internet.

| Android | iOS | macOS | Web, Windows, Linux |
|---|---|---|---|
| 7.0 (SDK 24) and later | 13 and later | 10.15 and later | Not yet |

## Install

```sh
flutter pub add kolomkit
```

## Use

```dart
import 'package:kolomkit/kolomkit.dart';

class _WritePageState extends State<WritePage> {
  final controller = KolomKitController(html: '<p>Hello</p>');

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(actions: [
          IconButton(icon: const Icon(Icons.save), onPressed: () => save(controller.html)),
        ]),
        body: KolomKitEditor(controller: controller, placeholder: 'Write something'),
      );
}
```

The editor fills the space it gets. In a `Column`, put it in `Expanded`; in a list, in a `SizedBox` with a height.

The controller reads and changes the text: `html`, `isEmpty`, `setHtml()`, `getText()`, `getWord()` (a .docx file), `focus()`, `blur()`, and `run()` for [commands](https://kolom-kit.vercel.app/docs/commands) such as `run('toggleBold')`. It is a `ChangeNotifier`, so you can listen to it.

## Images and files

```dart
KolomKitEditor(
  onImageUpload: (file) async {
    final url = await api.upload(file.bytes, file.mimeType);
    return KolomKitUpload(url, alt: '');
  },
  onError: (error) => showMessage('$error'),
)
```

`onFileUpload` does the same for other files, such as PDFs. `maxFileSize` is 20 MB unless you change it.

**Android** does not show a file chooser for a WebView by itself. Give the editor one, for example with [file_picker](https://pub.dev/packages/file_picker):

```dart
onPickFiles: (request) async {
  final files = request.allowMultiple ? await FilePicker.pickFiles() : [?await FilePicker.pickFile()];
  return [for (final file in files) Uri.file(file.path!)];
},
```

**iOS** can also take a photo. For that, add `NSCameraUsageDescription` to `Info.plist`; without it, iOS closes the app when someone chooses the camera.

## Settings

| Setting | What it does |
|---|---|
| `readOnly`, `placeholder`, `autofocus` | As they say |
| `brightness`, `colors` | Light or dark follows the theme of your app; `colors` changes the surface, accent and lines |
| `language`, `labels` | `KolomKitLanguage.bangla`, or your own texts |
| `toolbar`, `showToolbar` | The buttons, in order: `['bold', 'italic', '\|', 'link']` |
| `disable` | Features to switch off: `['table', 'video']` |
| `onMentions` | Finds people for "@" |
| `onLinkTap` | Opens a link that someone taps in read-only text |
| `trackChangesAuthor` | Tracks changes under this name |
| `embeds` | Sites whose pages can be embedded |
| `wordCount`, `maxLength` | Counts and limits characters |
| `baseUrl` | The address of your site, for images with relative addresses |

`readOnly`, `placeholder` and the brightness can change while the editor is open. For the others, give the editor a new `key`.

## Android and macOS

Images from the web need internet. On Android, add this to `AndroidManifest.xml`, because Flutter only adds it to debug builds:

```xml
<uses-permission android:name="android.permission.INTERNET"/>
```

Build release versions for Android with Java 21, which Android Studio brings along. With Java 17, the check of `webview_flutter` can fail with `List.removeLast()`.

On macOS, add `com.apple.security.network.client` to both entitlements files.

## Security

- The editor removes scripts and unknown HTML from everything that is loaded, typed or pasted.
- The page has a strict content security policy: it runs only its own script and sends no requests, apart from images, videos and embedded pages.
- The page can never go to another address, and only `http`, `https`, `mailto` and `tel` links reach `onLinkTap`.

**Clean the HTML on your server too.** Anyone can send your server HTML without this editor. [Code for that](https://kolom-kit.vercel.app/docs/server-cleaning).

## Not in this version

Comments, formulas, printing and keeping drafts. Text with formulas or comments made in the web editor loses them here when it is saved, so do not edit such documents with this version.

For the web, see the [npm package](https://www.npmjs.com/package/kolomkit) for React, Vue, Angular and plain JavaScript.
