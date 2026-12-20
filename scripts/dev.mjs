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
  const state = { child, ready: false, running: false, bindFailed: false };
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
  child.on("close", (code) => {
    state.error ??= new Error(`Сервер завершился (код ${code ?? "—"}).`);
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

async function launch(
  label,
  { first, fixed, host, reserved },
  spawnServer,
  probe,
) {
  const last = Math.min(fixed ? first : first + 99, 65535);
  for (let port = first; port <= last; port++) {
    cancelled.signal.throwIfAborted();
    if (port === reserved || !(await freePort(port, host))) continue;
    cancelled.signal.throwIfAborted();
    const state = spawnServer(port);
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline) {
      cancelled.signal.throwIfAborted();
      if (state.bindFailed) break;
      if (state.error) throw state.error;
      if (state.ready && (!probe || (await probe(port)))) {
        cancelled.signal.throwIfAborted();
        if (state.error) throw state.error;
        state.running = true;
        return port;
      }
      await delay(250, undefined, { signal: cancelled.signal });
    }
    if (!state.bindFailed)
      throw new Error(`${label} не запустился за 120 секунд.`);
    await terminate(state.child);
  }
  const range = fixed ? first : `${first}–${last}`;
  throw new Error(`${label}: нет свободного порта ${host} (${range}).`);
}

process.on("SIGINT", () => {
  void stop(130);
});
process.on("SIGTERM", () => {
  void stop(143);
});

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
  const backendFirst = portNumber(backendOverride || "8080", "Backend");
  const frontendFirst = portNumber(frontendOverride || "3000", "FRONTEND_PORT");
  const backendHost = backend.hostname.replace(/^\[|\]$/g, "");
  const frontendHost = "127.0.0.1";
  const backendOrigin = (port) => `http://${backend.hostname}:${port}`;
  const frontendOrigin = (port) => `http://${frontendHost}:${port}`;
  const javaEnv = javaEnvironment();
  const databaseEnv = await localPostgres();

  const backendPort = await launch(
    "Backend",
    {
      first: backendFirst,
      fixed: Boolean(backendOverride),
      host: backendHost,
      reserved: frontendOverride ? frontendFirst : undefined,
    },
    (port) =>
      start(
        windows ? "mvnw.cmd" : "./mvnw",
        ["-B", "-ntp", "spring-boot:run"],
        resolve(root, "backend"),
        {
          ...process.env,
          ...javaEnv,
          ...databaseEnv,
          PORT: String(port),
          SERVER_PORT: String(port),
          SERVER_ADDRESS: backendHost,
        },
        new RegExp(`Tomcat started on port ${port}\\b`),
        windows,
      ),
    (port) => backendReady(backendOrigin(port)),
  );

  const frontendPort = await launch(
    "Frontend",
    {
      first: frontendFirst,
      fixed: Boolean(frontendOverride),
      host: frontendHost,
    },
    (port) =>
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
