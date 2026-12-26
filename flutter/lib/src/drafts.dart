import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// The Android and iOS code of this package.
const kolomKitDevice = MethodChannel('kolomkit');

/// The unsaved text that `KolomKitEditor.draftName` keeps on the device.
abstract final class KolomKitDrafts {
  static Future<void>? _last;

  /// Deletes the drafts of all documents. Do this when someone signs out.
  static Future<void> deleteAll() => _inOrder(() async {
    final folder = await _folder();
    if (folder.existsSync()) await folder.delete(recursive: true);
  });

  /// One after the other, so that an older draft never replaces a newer one.
  static Future<T> _inOrder<T>(Future<T> Function() run) {
    final before = _last;
    final result = before == null ? run() : before.then((_) => run());
    late final Future<void> done;
    void finish() {
      if (identical(_last, done)) _last = null;
    }

    _last = done = result.then<void>((_) => finish(), onError: (_) => finish());
    return result;
  }

  static Future<Directory> _folder() async {
    if (defaultTargetPlatform == TargetPlatform.macOS) {
      // Apps without a sandbox share this folder, so each has its own part.
      final app = Uri.file(Platform.resolvedExecutable).pathSegments.last;
      return Directory('${Platform.environment['HOME']}/Library/Application Support/kolomkit/$app');
    }
    return Directory((await kolomKitDevice.invokeMethod<String>('draftsFolder'))!);
  }

  /// The name in hexadecimal, because names can have "/" and some disks do not tell "A" from "a".
  static Future<File> _file(String name) async {
    final hex = [for (final byte in utf8.encode(name)) byte.toRadixString(16).padLeft(2, '0')].join();
    return File('${(await _folder()).path}/$hex');
  }
}

/// Reads the draft with this name.
Future<String?> readDraft(String name) => KolomKitDrafts._inOrder(() async {
  final file = await KolomKitDrafts._file(name);
  return file.existsSync() ? file.readAsString() : null;
});

/// Keeps a draft, or deletes it if [value] is null.
Future<void> writeDraft(String name, String? value) => KolomKitDrafts._inOrder(() async {
  final file = await KolomKitDrafts._file(name);
  if (value == null) {
    if (file.existsSync()) await file.delete();
    return;
  }
  await file.parent.create(recursive: true);
  // A phone that stops halfway still has the draft before this one.
  final next = File('${file.path}.new');
  await next.writeAsString(value, flush: true);
  await next.rename(file.path);
});
