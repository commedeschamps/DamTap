import nextEnv from "@next/env";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { createInterface } from "node:readline";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = fileURLToPath(new URL("../", import.meta.url));
const windows = process.platform === "win32";
const children = new Set();
const cancelled = new AbortController();
let shutdown;

function signal(child, name) {
  if (!child.pid) return;
  try {
    if (windows) {
      spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
      });
    } else {
      process.kill(-child.pid, name);
    }
  } catch (error) {
    if (error.code !== "ESRCH")
      console.error(`Не удалось остановить процесс: ${error.message}`);
  }
}

function alive(child) {
  if (!child.pid) return false;
  if (windows) return child.exitCode === null && child.signalCode === null;
  try {
    process.kill(-child.pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function terminate(child) {
  if (!children.delete(child) || !alive(child)) return;
  signal(child, "SIGTERM");
  const deadline = Date.now() + 5000;
  while (alive(child) && Date.now() < deadline) await delay(100);
  if (alive(child)) signal(child, "SIGKILL");
}

function stop(code) {
  if (shutdown) return shutdown;
  cancelled.abort();
  process.exitCode = code;
  shutdown = Promise.all([...children].map(terminate));
  return shutdown;
}

function start(command, args, cwd, env, readyPattern, shell = false) {
  const child = spawn(command, args, {
    cwd,
    env,
    shell,
    stdio: ["inherit", "pipe", "pipe"],
    detached: !windows,
  });
  children.add(child);
  const state = { ready: false, running: false, bindFailed: false };
  for (const [stream, output] of [
    [child.stdout, process.stdout],
    [child.stderr, process.stderr],
  ]) {
    stream.pipe(output, { end: false });
    createInterface({ input: stream }).on("line", (line) => {
      if (readyPattern.test(line)) state.ready = true;
      if (
        /EADDRINUSE|Address already in use|Port \d+ was already in use/i.test(
          line,
        )
      )
        state.bindFailed = true;
    });
  }
  child.on("error", (error) => {
    state.error = error;
  });
  // A descendant can keep the output pipes open after the launcher exits.
  child.on("exit", (code, signalName) => {
    const reason = signalName ?? `код ${code ?? "—"}`;
    state.error ??= new Error(`Сервер завершился (${reason}).`);
    if (state.running && !cancelled.signal.aborted) {
      console.error(state.error.message);
      void stop(code || 1);
    }
  });
  return state;
}

function javaEnvironment() {
  let javaHome = process.env.JAVA_HOME;
  if (process.platform === "darwin") {
    const found = spawnSync("/usr/libexec/java_home", ["-v", "17"], {
      encoding: "utf8",
    });
    if (found.status === 0) javaHome = found.stdout.trim();
  }
  const java = javaHome
    ? resolve(javaHome, "bin", windows ? "java.exe" : "java")
    : "java";
  const version = spawnSync(java, ["-version"], { encoding: "utf8" });
  if (
    version.status !== 0 ||
    !/version "17(?:\.|"|[-+])/.test(version.stderr)
  ) {
    throw new Error(
      "Для backend нужна Java 17. Установите JDK 17 и укажите JAVA_HOME.",
    );
  }
  return javaHome ? { JAVA_HOME: javaHome } : {};
}

function localIdentity() {
  const jwtKeys = [
    "CUSTOMER_JWT_ISSUER",
    "CUSTOMER_JWT_AUDIENCE",
    "CUSTOMER_JWT_JWKS_URI",
  ];
  const frontendKeys = [
    ...jwtKeys,
    "NEXT_PUBLIC_AUTH_ENABLED",
    "AUTH_OIDC_CLIENT_ID",
    "AUTH_OIDC_CLIENT_SECRET",
    "AUTH_OIDC_AUDIENCE_PARAMETER",
    "AUTH_SESSION_SECRET",
    "AUTH_UPSTREAM_TIMEOUT_MS",
  ];
  if (process.env.DAMTAP_DEMO === "true") {
    return { backend: {}, frontend: { NEXT_PUBLIC_AUTH_ENABLED: "false" } };
  }

  const { combinedEnv } = nextEnv.loadEnvConfig(root, true, {
    info() {},
    error() {
      console.error("Не удалось загрузить локальный файл окружения Next.js.");
    },
  });
  const values = { ...combinedEnv };
  // The database and port launcher retain their shell/Compose configuration.
  nextEnv.resetEnv();
  const pick = (keys) =>
    Object.fromEntries(
      keys
        .filter((key) => values[key] !== undefined)
        .map((key) => [key, values[key]]),
    );

  if (values.NEXT_PUBLIC_AUTH_ENABLED !== "true") {
    console.log(
      "Вход отключён. Для OIDC задайте NEXT_PUBLIC_AUTH_ENABLED=true в .env.local.",
    );
  } else {
    const required = [
      ...jwtKeys.slice(0, 2),
      "AUTH_OIDC_CLIENT_ID",
      "AUTH_OIDC_CLIENT_SECRET",
    ];
    const missing = required.filter((key) => !values[key]?.trim());
    if (missing.length) {
      console.error(
        "Не задана локальная конфигурация OIDC: " + missing.join(", "),
      );
    } else {
      console.log(
        "Параметры OIDC переданы Next.js и Spring. Доступность провайдера проверяется при входе.",
      );
    }
  }
  return { backend: pick(jwtKeys), frontend: pick(frontendKeys) };
}

function portNumber(value, name) {
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535)
    throw new Error(`${name}: укажите целое число от 1 до 65535.`);
  return Number(value);
}

async function localPostgres() {
  // Explicit Spring configuration keeps the existing manual and H2 demo paths.
  if (process.env.SPRING_PROFILES_ACTIVE || process.env.DB_URL) return {};

  const compose = ["compose", "-f", "compose.yaml"];
  const config = spawnSync(
    "docker",
    [...compose, "config", "--format", "json"],
    {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  if (config.error) throw config.error;
  if (config.status !== 0) {
    throw new Error("Настройте DB_USER и DB_PASSWORD в локальном файле .env.");
  }
  const db = JSON.parse(config.stdout).services.db;
  const {
    POSTGRES_DB: name,
    POSTGRES_USER: user,
    POSTGRES_PASSWORD: password,
  } = db.environment;
  if (["damtap_refactor_test", "damtap_load_test"].includes(name)) {
    throw new Error("DB_NAME зарезервировано для одноразовой базы тестов.");
  }
  const port = db.ports[0].published;

  console.log(`Запуск PostgreSQL 17 на 127.0.0.1:${port}…`);
  const child = spawn(
    "docker",
    [...compose, "up", "--wait", "--wait-timeout", "90", "db"],
    { cwd: root, stdio: "inherit", signal: cancelled.signal },
  );
  await new Promise((accept, reject) => {
    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0) accept();
      else
        reject(
          new Error("PostgreSQL не готов. Проверьте docker compose logs db."),
        );
    });
  });

  return {
    SPRING_PROFILES_ACTIVE: "postgres",
    DB_URL: `jdbc:postgresql://127.0.0.1:${port}/${encodeURIComponent(name)}`,
    DB_USER: user,
    DB_PASSWORD: password,
    FLYWAY_DB_USER: user,
    FLYWAY_DB_PASSWORD: password,
  };
}

function freePort(port, host) {
  return new Promise((accept, reject) => {
    const server = createServer();
    server.once("error", (error) => {
      if (error.code === "EADDRINUSE") accept(false);
      else reject(error);
    });
    server.listen(port, host, () => server.close(() => accept(true)));
  });
}

async function backendReady(origin) {
  try {
    const response = await fetch(`${origin}/actuator/health/readiness`, {
      signal: AbortSignal.any([cancelled.signal, AbortSignal.timeout(1000)]),
    });
    return response.ok && (await response.json()).status === "UP";
  } catch {
    return false;
  }
}

async function requireFreePort(label, port, host) {
  cancelled.signal.throwIfAborted();
  if (!(await freePort(port, host))) {
    throw new Error(`${label}: порт ${host}:${port} уже занят.`);
  }
  cancelled.signal.throwIfAborted();
}

async function launch(label, port, host, spawnServer, probe) {
  await requireFreePort(label, port, host);
  const state = spawnServer(port);
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    cancelled.signal.throwIfAborted();
    if (state.bindFailed) {
      throw new Error(`${label}: порт ${host}:${port} уже занят.`);
    }
    if (state.error) throw state.error;
    if (state.ready && (!probe || (await probe(port)))) {
      cancelled.signal.throwIfAborted();
      if (state.error) throw state.error;
      state.running = true;
      return;
    }
    await delay(250, undefined, { signal: cancelled.signal });
  }
  throw new Error(`${label} не запустился за 120 секунд.`);
}

process.on("SIGINT", () => {
  void stop(130);
});
process.on("SIGTERM", () => {
  void stop(143);
});

if (!windows) {
  process.on("SIGHUP", () => {
    void stop(129);
  });
}

try {
  const backend = new URL(process.env.BACKEND_URL || "http://127.0.0.1:8080");
  if (
    backend.protocol !== "http:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(backend.hostname) ||
    backend.username ||
    backend.password ||
    backend.pathname !== "/" ||
    backend.search ||
    backend.hash
  ) {
    throw new Error(
      "dev:all запускает локальный HTTP backend. Для внешнего backend используйте npm run dev.",
    );
  }
  const backendOverride =
    process.env.BACKEND_PORT ||
    process.env.SERVER_PORT ||
    (process.env.BACKEND_URL ? backend.port || "80" : process.env.PORT);
  const frontendOverride = process.env.FRONTEND_PORT;
  const backendPort = portNumber(backendOverride || "8080", "Backend");
  const frontendPort = portNumber(frontendOverride || "3000", "FRONTEND_PORT");
  const backendHost = backend.hostname.replace(/^\[|\]$/g, "");
  const frontendHost = "127.0.0.1";
  const backendOrigin = (port) => `http://${backend.hostname}:${port}`;
  const frontendOrigin = (port) => `http://${frontendHost}:${port}`;
  if (backendPort === frontendPort) {
    throw new Error("Порты Frontend и Backend должны различаться.");
  }
  await requireFreePort("Backend", backendPort, backendHost);
  await requireFreePort("Frontend", frontendPort, frontendHost);

  const identity = localIdentity();
  const javaEnv = javaEnvironment();
  const databaseEnv = await localPostgres();

  await launch(
    "Backend",
    backendPort,
    backendHost,
    (port) =>
      start(
        windows ? "mvnw.cmd" : "./mvnw",
        ["-B", "-ntp", "spring-boot:run"],
        resolve(root, "backend"),
        {
          ...process.env,
          ...javaEnv,
          ...databaseEnv,
          ...identity.backend,
          PORT: String(port),
          SERVER_PORT: String(port),
          SERVER_ADDRESS: backendHost,
        },
        new RegExp(`Tomcat started on port ${port}\\b`),
        windows,
      ),
    (port) => backendReady(backendOrigin(port)),
  );

  await launch("Frontend", frontendPort, frontendHost, (port) =>
    start(
      process.execPath,
      [
        resolve(root, "node_modules/next/dist/bin/next"),
        "dev",
        "--hostname",
        frontendHost,
        "--port",
        String(port),
      ],
      root,
      {
        ...process.env,
        ...identity.frontend,
        BACKEND_URL: backendOrigin(backendPort),
        AUTH_ORIGIN: frontendOrigin(port),
        DAMTAP_LOCAL_DEV_PORT: String(port),
      },
      /✓ Ready/,
    ),
  );
  console.log(
    `Backend: ${backendOrigin(backendPort)} · Frontend: ${frontendOrigin(frontendPort)}`,
  );
  console.log("Остановка обоих серверов: Ctrl+C");
} catch (error) {
  if (!cancelled.signal.aborted) {
    console.error(error.message);
    await stop(1);
  }
}
