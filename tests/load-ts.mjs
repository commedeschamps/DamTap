import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after } from "node:test";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = mkdtempSync(join(tmpdir(), "damtap-api-tests-"));
symlinkSync(join(root, "node_modules"), join(output, "node_modules"), "dir");
for (const name of [
  "features/auth/model",
  "features/account/model",
  "features/auth/api",
  "features/auth/reservation-api",
  "features/auth/reservation-input",
  "features/auth/reservation-attempt",
  "features/auth/server/config",
  "features/auth/server/store",
  "features/auth/server/oidc",
  "features/auth/server/gateway",
  "features/offers/model/price",
  "features/offers/model/images",
  "features/catalogue/model/filters",
  "shared/api/client",
  "shared/api/config",
  "lib/api",
  "features/offers/model/offer",
  "features/offers/api/decoder",
  "features/offers/api/home",
  "features/catalogue/api/query",
  "features/partner/model",
  "features/partner/contract",
  "features/admin/contract",
  "features/admin/model",
]) {
  const target = join(output, `${name}.js`);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(
    target,
    ts.transpileModule(readFileSync(join(root, `${name}.ts`), "utf8"), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }).outputText,
  );
}
const json = "features/offers/model/generated-images.json";
writeFileSync(join(output, json), readFileSync(join(root, json)));
after(() => rmSync(output, { recursive: true, force: true }));
export function loadTs(name) {
  return import(pathToFileURL(join(output, `${name}.js`)).href);
}
