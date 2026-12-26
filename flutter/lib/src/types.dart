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

/// Someone who writes comments.
@immutable
class KolomKitAuthor {
  /// Creates an author.
  const KolomKitAuthor({required this.id, required this.name});

  /// Reads what [toJson] made.
  KolomKitAuthor.fromJson(Map<String, Object?> json) : this(id: json['id']! as String, name: json['name']! as String);

  /// Who it is in your app.
  final String id;

  /// The name that others see.
  final String name;

  /// For storing it.
  Map<String, Object?> toJson() => {'id': id, 'name': name};
}

/// A comment, or a reply to one.
@immutable
class KolomKitCommentMessage {
  /// Creates a message.
  const KolomKitCommentMessage({required this.id, required this.author, required this.text, required this.time});

  /// Reads what [toJson] made.
  KolomKitCommentMessage.fromJson(Map<String, Object?> json)
    : this(
        id: json['id']! as String,
        author: KolomKitAuthor.fromJson(json['author']! as Map<String, Object?>),
        text: json['text']! as String,
        time: DateTime.parse(json['time']! as String),
      );

  /// Made by the editor.
  final String id;

  /// Who wrote it, as the device says. Check it on your server.
  final KolomKitAuthor author;

  /// Plain text.
  final String text;

  /// When it was written.
  final DateTime time;

  /// For storing it. The web editor uses the same form.
  Map<String, Object?> toJson() => {'id': id, 'author': author.toJson(), 'text': text, 'time': time.toUtc().toIso8601String()};
}

/// A comment on a piece of text, with its replies.
@immutable
class KolomKitCommentThread {
  /// Creates a thread.
  const KolomKitCommentThread({required this.id, required this.isResolved, required this.messages});

  /// Reads what [toJson] made.
  KolomKitCommentThread.fromJson(Map<String, Object?> json)
    : this(
        id: json['id']! as String,
        isResolved: json['isResolved']! as bool,
        messages: [
          for (final message in json['messages']! as List<Object?>) KolomKitCommentMessage.fromJson(message! as Map<String, Object?>),
        ],
      );

  /// What the HTML has in `data-comment`.
  final String id;

  /// Whether someone has marked it as done.
  final bool isResolved;

  /// The comment, and then the replies.
  final List<KolomKitCommentMessage> messages;

  /// For storing it. The web editor uses the same form.
  Map<String, Object?> toJson() => {
    'id': id,
    'isResolved': isResolved,
    'messages': [for (final message in messages) message.toJson()],
  };
}

/// What someone has done with a comment.
enum KolomKitCommentChangeType {
  /// Wrote a new one.
  add,

  /// Answered.
  reply,

  /// Marked it as done.
  resolve,

  /// Opened it again.
  reopen,

  /// Deleted it, with its replies.
  delete,
}

/// A change of one comment.
@immutable
class KolomKitCommentChange {
  /// Creates a change.
  const KolomKitCommentChange({required this.type, required this.thread, this.message});

  /// What has happened.
  final KolomKitCommentChangeType type;

  /// The comment after the change.
  final KolomKitCommentThread thread;

  /// The new message, for [KolomKitCommentChangeType.add] and [KolomKitCommentChangeType.reply].
  final KolomKitCommentMessage? message;
}
