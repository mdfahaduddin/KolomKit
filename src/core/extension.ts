import { inputRules, type InputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { Schema, type MarkSpec, type NodeSpec } from "prosemirror-model";
import type { Command, Plugin, Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { ToolbarItem } from "../ui/toolbar";
import { Disabled } from "./disable";
import { onText } from "./selection";

/** Builds a command from optional arguments. Validate `args`: they come from app code. */
export type ExtensionCommand = (args?: unknown) => Command;

export interface ExtensionContext {
  schema: Schema;
  /** Whether the app has switched off the feature with this toolbar name. */
  isDisabled(name: string): boolean;
  /** Whether the app has switched off any feature. */
  hasDisabled: boolean;
  /** Interface text for a key of `defaultLabels`. */
  label(key: string): string;
}

/** One editor feature. Built-in features use this same interface. */
export interface Extension {
  name: string;
  nodes?: Record<string, NodeSpec>;
  marks?: Record<string, MarkSpec>;
  commands?(ctx: ExtensionContext): Record<string, ExtensionCommand>;
  keys?(ctx: ExtensionContext): Record<string, Command>;
  inputRules?(ctx: ExtensionContext): InputRule[];
  plugins?(ctx: ExtensionContext): Plugin[];
  /** Adds to a copy of the saved HTML, before it is printed, what readers see but the HTML does not have, such as drawn formulas. */
  print?(content: HTMLElement): void;
  /** Can replace a change before it is applied, for example to keep deleted text. */
  rewrite?(tr: Transaction, view: EditorView): Transaction;
  /** Buttons this feature offers. Their names go in the `toolbar` option. */
  toolbar?: ToolbarItem[];
}

export interface Combined {
  schema: Schema;
  commands: Record<string, ExtensionCommand>;
  plugins: Plugin[];
  toolbar: ToolbarItem[];
  disabled: Disabled | null;
}

function addUnique<T>(target: Record<string, T>, source: Record<string, T> | undefined, kind: string) {
  for (const [name, value] of Object.entries(source ?? {})) {
    if (Object.hasOwn(target, name)) throw new Error(`Duplicate ${kind} "${name}"`);
    target[name] = value;
  }
}

/** `disable` has toolbar names of features to switch off. */
export function combineExtensions(
  extensions: Extension[], disable: string[] = [], label = (key: string) => key,
): Combined {
  const names = new Set<string>();
  const nodes: Record<string, NodeSpec> = {};
  const marks: Record<string, MarkSpec> = {};
  for (const extension of extensions) {
    if (names.has(extension.name)) throw new Error(`Duplicate extension "${extension.name}"`);
    names.add(extension.name);
    addUnique(nodes, extension.nodes, "node");
    addUnique(marks, extension.marks, "mark");
  }

  const schema = new Schema({ nodes, marks });
  const toolbar = extensions.flatMap((e) => e.toolbar ?? []);
  // "shortcuts" is the one button the editor adds itself.
  const shortcuts = new Map([["shortcuts", undefined], ...toolbar.map((item) => [item.name, item.shortcut] as [string, string | undefined])]);
  const disabled = disable.length ? new Disabled(new Set(disable), shortcuts) : null;
  const ctx: ExtensionContext = { schema, isDisabled: (name) => !!disabled?.names.has(name), hasDisabled: !!disabled, label };
  const commands: Record<string, ExtensionCommand> = {};
  for (const extension of extensions) addUnique(commands, extension.commands?.(ctx), "command");
  for (const [name, command] of Object.entries(commands))
    commands[name] = disabled?.commands.has(name) ? () => () => false : (args) => onText(command(args));
  /** Keys of switched-off features. An app can give them to its own extension. */
  const off = new Set<string>();
  const keys = ({ keys, toolbar }: Extension) => {
    const owns = toolbar?.some((item) => disabled?.names.has(item.name));
    return Object.fromEntries(Object.entries(keys?.(ctx) ?? {}).flatMap(([key, command]) => {
      if (!owns || !disabled!.hasKey(key)) return [[key, onText(command)]];
      off.add(key);
      return [];
    }));
  };
  const rules = extensions.flatMap((e) => e.inputRules?.(ctx) ?? []);

  return {
    schema,
    commands,
    toolbar: toolbar.filter((item) => !disabled?.names.has(item.name)),
    disabled,
    plugins: [
      ...extensions.flatMap((e) => e.plugins?.(ctx) ?? []),
      inputRules({ rules: disabled ? rules.map((rule) => disabled.rule(rule)) : rules }),
      ...extensions.flatMap((e) => (e.keys ? [keymap(keys(e))] : [])),
      // Handled without doing anything. Otherwise the browser would, for example, make the text bold itself.
      ...(disabled ? [keymap(Object.fromEntries([...off].map((key) => [key, () => true])))] : []),
    ],
  };
}
