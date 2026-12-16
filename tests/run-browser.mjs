import { randomUUID } from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, createWriteStream } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const backendOrigin = "http://127.0.0.1:18080";
const frontendOrigin = "http://127.0.0.1:3100";
mkdirSync(resolve(root, "output/playwright"), { recursive: true });
const processes = [];
function start(command, args, name, env) {
  const log = createWriteStream(resolve(root, `output/playwright/${name}.log`));
  const child = spawn(command, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  processes.push(child);
  return child;
}

async function available(url) {
  try {
    await fetch(url, { signal: AbortSignal.timeout(500) });
    return true;
  } catch {
    return false;
  }
}

async function ready(url, child) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (child.exitCode !== null)
      throw new Error(`Server exited before readiness: ${url}`);
    if (await available(url)) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Readiness timed out: ${url}`);
}

function run(file, env) {
  return new Promise((resolve, reject) => {
    const command =
      file === "tests/responsive.browser.mjs" ? "npm" : process.execPath;
    const args =
      file === "tests/responsive.browser.mjs"
        ? ["run", "test:responsive"]
        : ["--test", file];
    const child = spawn(command, args, {
      cwd: root,
      env: { ...process.env, ...env },
      stdio: "inherit",
    });
    processes.push(child);
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${file} exited ${code}`)),
    );
  });
}
try {
  if (
    (await available(`${backendOrigin}/api/health`)) ||
    (await available(frontendOrigin))
  )
    throw new Error("Test ports 18080/3100 must be unused");
  const java =
    process.platform === "darwin"
      ? `${execFileSync("/usr/libexec/java_home", ["-v", "17"], { encoding: "utf8" }).trim()}/bin/java`
      : "java";
  const adminKey = randomUUID();
  const backend = start(
    java,
    ["-jar", "backend/target/damtap-backend-0.1.0.jar"],
    "spring",
    {
      SPRING_PROFILES_ACTIVE: "dev",
      DB_URL: "jdbc:h2:mem:damtap-browser-test;DB_CLOSE_DELAY=-1",
      DB_USER: "sa",
      DB_PASSWORD: "",
      SEED_DEMO: "true",
      PORT: "18080",
      SERVER_ADDRESS: "127.0.0.1",
      ADMIN_API_KEY: adminKey,
      CUSTOMER_JWT_ISSUER: "",
      CUSTOMER_JWT_AUDIENCE: "",
    },
  );
  await ready(`${backendOrigin}/actuator/health/readiness`, backend);
  const frontend = start(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-p",
      "3100",
      "-H",
      "127.0.0.1",
    ],
    "next",
    { BACKEND_URL: backendOrigin },
  );
  await ready(frontendOrigin, frontend);
  await run("scripts/frontend-performance.mjs", {
    DAMTAP_TEST_URL: frontendOrigin,
  });
  await run("tests/experience.browser.mjs", {
    DAMTAP_TEST_URL: frontendOrigin,
  });
  await run("tests/responsive.browser.mjs", {
    DAMTAP_TEST_URL: frontendOrigin,
  });
  await run("tests/auth.browser.mjs", { DAMTAP_TEST_URL: frontendOrigin });
  await run("tests/catalogue-discovery.browser.mjs", {
    DAMTAP_TEST_URL: frontendOrigin,
  });
  await run("tests/featured.browser.mjs", { DAMTAP_TEST_URL: frontendOrigin });
  await run("tests/journey.browser.mjs", { DAMTAP_TEST_URL: frontendOrigin });
  await run("tests/integration.browser.mjs", {
    DAMTAP_TEST_URL: frontendOrigin,
    DAMTAP_BACKEND_TEST_URL: backendOrigin,
    DAMTAP_TEST_ADMIN_KEY: adminKey,
  });
  await run("tests/catalogue-geo.browser.mjs", {
    DAMTAP_TEST_URL: frontendOrigin,
    DAMTAP_BACKEND_TEST_URL: backendOrigin,
    DAMTAP_TEST_ADMIN_KEY: adminKey,
  });
  backend.kill("SIGTERM");
  await new Promise((resolve) => backend.once("exit", resolve));
  await run("tests/outage.browser.mjs", { DAMTAP_TEST_URL: frontendOrigin });
} finally {
  for (const child of processes)
    if (child.exitCode === null) child.kill("SIGTERM");
}
