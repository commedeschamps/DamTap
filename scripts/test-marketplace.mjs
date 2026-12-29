import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const version = readFileSync(".nvmrc", "utf8").trim();
assert.equal(
  process.versions.node,
  version,
  "Use Node " + version + " from .nvmrc",
);

const javaHome =
  process.platform === "darwin"
    ? execFileSync("/usr/libexec/java_home", ["-v", "17"], {
        encoding: "utf8",
      }).trim()
    : process.env.JAVA_HOME;

function run(command, args, options) {
  execFileSync(command, args, { stdio: "inherit", ...options });
}

run("./mvnw", ["-B", "-ntp", "-DskipTests", "package"], {
  cwd: "backend",
  env: { ...process.env, ...(javaHome && { JAVA_HOME: javaHome }) },
});
run(
  process.execPath,
  ["node_modules/next/dist/bin/next", "build", "--webpack"],
  {
    env: {
      ...process.env,
      BACKEND_URL: "http://127.0.0.1:18080",
      NEXT_PUBLIC_AUTH_ENABLED: "true",
    },
  },
);
run(process.execPath, ["--test", "tests/marketplace.browser.mjs"]);
