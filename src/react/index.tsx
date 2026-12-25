"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { BoundEditor } from "../core/bound-editor";
import type { Editor, EditorOptions } from "../core/editor";
import type { TextStats } from "../core/stats";

export interface KolomKitProps extends Omit<EditorOptions, "element" | "content"> {
  /** HTML, controlled. Pass back what `onChange` gives you. Null is an empty document. */
  value?: string | null;
  /** Starting HTML, uncontrolled. */
  defaultValue?: string;
  className?: string;
}

export interface KolomKitRef {
  getHTML(): string;
  setHTML(html: string): void;
  getText(): string;
  isEmpty(): boolean;
  getStats(): TextStats;
  focus(): void;
  run(name: string, args?: unknown): boolean;
  /** Forgets the draft that `autosave` keeps. Call it once the content is saved. */
  clearDraft(): void;
}

/**
 * `toolbar`, `selectionToolbar`, `dragBlocks`, `autosave`, `disable`, `labels`, `extensions`, `autoFocus`, `autoFormat`, `wordCount`, `maxLength`, `embeds` and whether there is an `onImageUpload` or `onFileUpload` are read once, when the
 * editor mounts. Other props can change.
 */
export const KolomKit = forwardRef<KolomKitRef, KolomKitProps>(function KolomKit(props, ref) {
  const value = props.value === null ? "" : props.value;
  const host = useRef<HTMLDivElement>(null);
  const boundRef = useRef<BoundEditor | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const latest = useRef(props);

  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    const { value: _value, defaultValue, className: _, ...options } = latest.current;
    const bound = new BoundEditor({
      ...options,
      element: host.current!,
      content: value ?? defaultValue,
      onChange: (html) => latest.current.onChange?.(html),
      onImageUpload: latest.current.onImageUpload && ((file) => latest.current.onImageUpload!(file)),
      onFileUpload: latest.current.onFileUpload && ((file) => latest.current.onFileUpload!(file)),
      onError: (error) => latest.current.onError?.(error),
    }, () => latest.current.value !== undefined);
    boundRef.current = bound;
    editorRef.current = bound.editor;
    return () => {
      bound.destroy();
      boundRef.current = editorRef.current = null;
    };
  }, []);

  const { readOnly = false, placeholder = "", minHeight, maxHeight, theme = "auto", adaptColors = false } = props;

  useEffect(() => {
    if (value !== undefined) boundRef.current?.setValue(value);
  }, [value]);

  useEffect(() => editorRef.current?.setReadOnly(readOnly), [readOnly]);
  useEffect(() => editorRef.current?.setPlaceholder(placeholder), [placeholder]);
  useEffect(() => editorRef.current?.setSize(minHeight, maxHeight), [minHeight, maxHeight]);

  useEffect(() => editorRef.current?.setTheme(theme), [theme]);
  useEffect(() => editorRef.current?.setAdaptColors(adaptColors), [adaptColors]);

  useImperativeHandle(
    ref,
    () => {
      const editor = () => {
        if (!editorRef.current) throw new Error("KolomKit is not mounted");
        return editorRef.current;
      };
      return {
        getHTML: () => editor().getHTML(),
        setHTML: (html) => editor().setHTML(html),
        getText: () => editor().getText(),
        isEmpty: () => editor().isEmpty(),
        getStats: () => editor().getStats(),
        focus: () => editor().focus(),
        run: (name, args) => editor().run(name, args),
        clearDraft: () => editor().clearDraft(),
      };
    },
    [],
  );

  // The server renders only this box. The editor itself mounts in the browser.
  return <div ref={host} className={props.className} style={{ minHeight }} />;
});
