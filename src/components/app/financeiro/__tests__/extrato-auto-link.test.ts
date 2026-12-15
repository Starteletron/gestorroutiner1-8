import { describe, it as test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";

// Exercise the actual handler with isolated data, without a hosted account.
const source = readFileSync(new URL("../ExtratoWorkspace.tsx", import.meta.url), "utf8");
const ast = ts.createSourceFile("workspace.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let initializer = "";
function visit(node: ts.Node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === "handleAutoLink") {
    initializer = node.initializer?.getText(ast) || "";
  }
  ts.forEachChild(node, visit);
}
visit(ast);

describe("explicit bank statement linking", () => {
  test("loading and refreshing data do not link; explicitly running the handler links", () => {
    assert.notEqual(initializer, "");
    const js = ts.transpileModule(`const handler = ${initializer};`, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
    }).outputText;
    const statements = [{ _idx: 0, valor: 100, descricao: "Recebimento" }];
    const movements = [{ id: "movement-1", _source: "transaction", valor: 100, descricao: "Venda", tipo: "receita" }];
    let links: Record<number, { txId: string }> = {};
    const createHandler = () => new Function("useCallback", "sortedTransactions", "savedTransactions", "linkedMap", "noLinkSet", "setLinkedMap", "toast", `${js}; return handler;`)(
      (callback: () => void) => callback, statements, movements, links, new Set(),
      (update: (previous: typeof links) => typeof links) => { links = update(links); },
      { success() {}, info() {} },
    );
    createHandler();
    const handler = createHandler();
    assert.deepEqual(links, {});
    handler();
    assert.equal(links[0]?.txId, "movement-1");
    createHandler();
    assert.equal(Object.keys(links).length, 1);
  });
});