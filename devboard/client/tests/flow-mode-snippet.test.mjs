import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

let server;
let FlowModeModal;

before(async () => {
  globalThis.localStorage = { getItem: () => null };
  server = await createServer({
    configFile: false,
    server: { middlewareMode: true },
    appType: "custom",
    ssr: { noExternal: ["react-syntax-highlighter"] },
  });
  ({ default: FlowModeModal } = await server.ssrLoadModule("/src/components/Task/FlowModeModal.jsx"));
});

after(async () => {
  await server?.close();
  delete globalThis.localStorage;
});

function renderSnippet(language, code) {
  const task = { _id: "test", title: "Test task", snippets: [{ language, code }] };
  return renderToStaticMarkup(React.createElement(FlowModeModal, { task, onClose: () => {} }));
}

test("Flow Mode offers copying for non-runnable snippets", () => {
  assert.ok(renderSnippet("python", "print('hello')").includes(">Copy<"), "Flow Mode should show Copy");
});

test("Flow Mode offers copying alongside Run for runnable snippets", () => {
  const markup = renderSnippet("javascript", "console.log('hello')");
  assert.ok(markup.includes(">Copy<"), "Flow Mode should show Copy");
  assert.match(markup, />Run</);
});
