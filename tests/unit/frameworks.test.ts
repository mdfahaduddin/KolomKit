// @vitest-environment node
import { createSSRApp, h } from "vue";
import { renderToString } from "vue/server-renderer";

test("the element and the Vue component can be imported on a server", async () => {
  expect(typeof document).toBe("undefined");
  const { KolomKitElement } = await import("../../src/element");
  expect(KolomKitElement).toBeTypeOf("function");
  const { KolomKit } = await import("../../src/vue");
  const html = await renderToString(createSSRApp({ render: () => h(KolomKit, { modelValue: "<p>a</p>", minHeight: 200 }) }));
  expect(html).toBe('<div style="min-height:200px;"></div>');
});
