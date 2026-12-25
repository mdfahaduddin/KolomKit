import 'dart:typed_data';

import 'package:flutter/widgets.dart';

/// A file that someone has added to the text, for the app to store.
@immutable
class KolomKitFile {
  /// Creates a file.
  const KolomKitFile({required this.name, required this.mimeType, required this.bytes});

  /// The name on the device, such as "photo.jpg". People choose it, so do not use it as a path.
  final String name;

  /// What the device says it is, such as "image/jpeg". Check the content on the server.
  final String mimeType;

  /// The content.
  final Uint8List bytes;
}

/// Where the app has stored a file.
@immutable
class KolomKitUpload {
  /// Creates the result of an upload.
  const KolomKitUpload(this.url, {this.alt, this.name});

  /// The http or https address of the file. The editor refuses others, such as `data:`.
  final String url;

  /// The description of an image, for people who cannot see it.
  final String? alt;

  /// The name to show for a file that is not an image. The name on the device if null.
  final String? name;
}

/// A person or thing to mention with "@".
@immutable
class KolomKitMention {
  /// Creates a mention.
  const KolomKitMention({required this.id, required this.label});

  /// What the saved HTML has in `data-mention`.
  final String id;

  /// The name in the text.
  final String label;
}

/// Colours of the editor itself. Those left out follow the theme.
@immutable
class KolomKitColors {
  /// Creates colours.
  const KolomKitColors({this.surface, this.accent, this.border});

  /// Behind the text and the toolbar.
  final Color? surface;

  /// Buttons that are on, and the selection of images.
  final Color? accent;

  /// Lines.
  final Color? border;

  @override
  bool operator ==(Object other) => other is KolomKitColors && other.surface == surface && other.accent == accent && other.border == border;

  @override
  int get hashCode => Object.hash(surface, accent, border);
}

/// What the page asks for when someone chooses files on Android.
@immutable
class KolomKitFileRequest {
  /// Creates a request.
  const KolomKitFileRequest({required this.acceptTypes, required this.allowMultiple});

  /// MIME types such as "image/*". Empty for any file.
  final List<String> acceptTypes;

  /// Whether more than one file can be chosen.
  final bool allowMultiple;
}

/// The language of buttons and menus.
enum KolomKitLanguage {
  /// English.
  english('en'),

  /// Bangla.
  bangla('bn');

  const KolomKitLanguage(this.code);

  /// The ISO 639 code.
  final String code;
}
