import { defineComponent, h, onBeforeUnmount, onMounted, ref, toRaw, watch, type PropType } from "vue";
import { BoundEditor } from "../core/bound-editor";
import type { EditorOptions } from "../core/editor";
import type { TextStats } from "../core/stats";

type Options = Omit<EditorOptions, "element" | "content" | "onChange">;
/** Vue makes a missing boolean false. Undefined lets the editor use its own default. */
const flag = { type: Boolean, default: undefined };
const names = { type: Array as PropType<string[]>, default: undefined };
const size = { type: [Number, String] as PropType<number | string>, default: undefined };

const optionProps = {
  toolbar: { type: [Array, Boolean] as PropType<Options["toolbar"]>, default: undefined },
  selectionToolbar: { type: [Array, Boolean] as PropType<Options["selectionToolbar"]>, default: undefined },
  dragBlocks: flag,
  autosave: String,
  disable: names,
  placeholder: String,
  readOnly: flag,
  autoFocus: flag,
  minHeight: size,
  maxHeight: size,
  theme: String as PropType<Options["theme"]>,
  adaptColors: flag,
  autoFormat: flag,
  slashMenu: flag,
  mentions: Function as PropType<Options["mentions"]>,
  wordCount: flag,
  maxLength: Number,
  embeds: { type: Array as PropType<readonly string[]>, default: undefined },
  labels: Object as PropType<Options["labels"]>,
  extensions: { type: Array as PropType<Options["extensions"]>, default: undefined },
  onImageUpload: Function as PropType<Options["onImageUpload"]>,
  onFileUpload: Function as PropType<Options["onFileUpload"]>,
  onError: Function as PropType<Options["onError"]>,
} satisfies Record<keyof Options, unknown>;

/** The editor for Vue 3. Use `v-model` for the HTML. The other props have the names of the React component's. */
export const KolomKit = defineComponent({
  name: "KolomKit",
  props: { modelValue: { type: String as PropType<string | null>, default: undefined }, ...optionProps },
  emits: { "update:modelValue": (html: string) => typeof html === "string" },
  setup(props, { emit, expose }) {
    const host = ref<HTMLElement>();
    let bound: BoundEditor | null = null;
    const editor = () => {
      if (!bound) throw new Error("KolomKit is not mounted");
      return bound.editor;
    };

    onMounted(() => {
      const { modelValue, ...given } = props;
      const options = Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined).map(([name, value]) => [name, toRaw(value)])) as Options;
      bound = new BoundEditor({
        ...options,
        element: host.value!,
        content: modelValue ?? "",
        onChange: (html) => emit("update:modelValue", html),
        onImageUpload: props.onImageUpload && ((file) => props.onImageUpload!(file)),
        onFileUpload: props.onFileUpload && ((file) => props.onFileUpload!(file)),
        mentions: props.mentions && ((query) => props.mentions!(query)),
        ...(props.onError && { onError: (error: Error) => props.onError?.(error) }),
      }, () => props.modelValue !== undefined);
    });
    onBeforeUnmount(() => {
      bound?.destroy();
      bound = null;
    });

    watch(() => props.modelValue, (value) => {
      if (value !== undefined) bound?.setValue(value ?? "");
    });
    watch(() => props.readOnly, (value) => bound?.editor.setReadOnly(value ?? false));
    watch(() => props.placeholder, (value) => bound?.editor.setPlaceholder(value ?? ""));
    watch(() => [props.minHeight, props.maxHeight], () => bound?.editor.setSize(props.minHeight, props.maxHeight));
    watch(() => props.theme, (value) => bound?.editor.setTheme(value ?? "auto"));
    watch(() => props.adaptColors, (value) => bound?.editor.setAdaptColors(value ?? false));

    expose({
      getHTML: (): string => editor().getHTML(),
      setHTML: (html: string): void => editor().setHTML(html),
      getText: (): string => editor().getText(),
      isEmpty: (): boolean => editor().isEmpty(),
      getStats: (): TextStats => editor().getStats(),
      focus: (): void => editor().focus(),
      run: (name: string, args?: unknown): boolean => editor().run(name, args),
      clearDraft: (): void => editor().clearDraft(),
    });

    // The server renders only this box. The editor itself mounts in the browser.
    const css = (value?: number | string) => (typeof value === "number" ? `${value}px` : value);
    return () => h("div", { ref: host, style: { minHeight: css(props.minHeight) } });
  },
});
