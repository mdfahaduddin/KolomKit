import { make } from "./helpers";

test("an unknown item name throws", () =>
  expect(() => make({ toolbar: ["bold", "nope"] })).toThrow('Unknown toolbar item "nope"'));
test("an app extension can add a button", () => {
  const { editor } = make({
    extensions: [{ name: "hello", toolbar: [{ name: "hello", run: (e) => e.setHTML("<p>hello</p>") }] }],
    toolbar: ["hello"],
    labels: { hello: "Say hello" },
  });
  const button = editor.root.querySelector<HTMLButtonElement>(".kolom-toolbar button")!;
  expect(button.getAttribute("aria-label")).toBe("Say hello");
  button.click();
  expect(editor.getHTML()).toBe("<p>hello</p>");
});
