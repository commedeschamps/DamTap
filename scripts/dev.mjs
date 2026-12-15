import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = fileURLToPath(new URL("../", import.meta.url));
const windows = process.platform === "win32";
const children = [];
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
  if (windows) return child.exitCode === null && child.signalCode === null;
  try {
    process.kill(-child.pid, 0);
    return true;
  } catch {
    return false;
  }
}

function stop(code) {
  if (shutdown) return shutdown;
  cancelled.abort();
  process.exitCode = code;
  shutdown = (async () => {
    for (const child of children) signal(child, "SIGTERM");
    const deadline = Date.now() + 5000;
    while (children.some(alive) && Date.now() < deadline) await delay(100);
    for (const child of children.filter(alive)) signal(child, "SIGKILL");
  })();
  return shutdown;
}

function start(label, command, args, cwd, env, shell = false) {
  const child = spawn(command, args, {
    cwd,
    env,
    shell,
    stdio: "inherit",
    detached: !windows,
  });
  children.push(child);
  child.on("error", (error) => {
    console.error(`${label}: ${error.message}`);
    void stop(1);
  });
  child.on("exit", (code) => {
    if (cancelled.signal.aborted) return;
    console.error(`${label} завершился. Останавливаю второй сервер.`);
    void stop(code ?? 1);
  });
  return child;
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

function freePort(port, host) {
  return new Promise((accept, reject) => {
    const server = createServer();
    server.once("error", () =>
      reject(
        new Error(
          `Порт ${host}:${port} занят или недоступен. Остановите предыдущий запуск или выберите другой порт.`,
        ),
      ),
    );
    server.listen(port, host, () => server.close(accept));
  });
}

async function waitForBackend(origin) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline && !cancelled.signal.aborted) {
    try {
      const response = await fetch(`${origin}/actuator/health/readiness`, {
        signal: AbortSignal.any([cancelled.signal, AbortSignal.timeout(1000)]),
      });
      const body = await response.json();
      if (response.ok && body?.status === "UP") return;
    } catch {
      /* Spring is still starting; process failures are handled by start(). */
    }
    await delay(250, undefined, { signal: cancelled.signal });
  }
  if (cancelled.signal.aborted) throw cancelled.signal.reason;
  throw new Error(
    "Backend не запустился за 120 секунд. Подробности — в логе выше.",
  );
}

process.once("SIGINT", () => {
  void stop(130);
});
process.once("SIGTERM", () => {
  void stop(143);
});

try {
  const backend = new URL(
    process.env.BACKEND_URL || `http://127.0.0.1:${process.env.PORT || 8080}`,
  );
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
  const backendPort = Number(backend.port || 80);
  const frontendPort = Number(process.env.FRONTEND_PORT || 3000);
  if (
    !Number.isInteger(frontendPort) ||
    frontendPort < 1 ||
    frontendPort > 65535
  )
    throw new Error("FRONTEND_PORT должен быть целым числом от 1 до 65535.");
  const env = {
    ...process.env,
    ...javaEnvironment(),
    BACKEND_URL: backend.origin,
    PORT: String(backendPort),
    SERVER_ADDRESS: backend.hostname.replace(/^\[|\]$/g, ""),
  };
  await Promise.all([
    freePort(backendPort, env.SERVER_ADDRESS),
    freePort(frontendPort, "127.0.0.1"),
  ]);
  console.log(
    `Backend: ${backend.origin} · Frontend: http://localhost:${frontendPort}\nОстановка обоих серверов: Ctrl+C`,
  );
  if (!cancelled.signal.aborted) {
    start(
      "Backend",
      windows ? "mvnw.cmd" : "./mvnw",
      ["-B", "-ntp", "spring-boot:run"],
      resolve(root, "backend"),
      env,
      windows,
    );
    await waitForBackend(backend.origin);
    if (!cancelled.signal.aborted)
      start(
        "Frontend",
        process.execPath,
        [
          resolve(root, "node_modules/next/dist/bin/next"),
          "dev",
          "--hostname",
          "127.0.0.1",
          "--port",
          String(frontendPort),
        ],
        root,
        env,
      );
  }
} catch (error) {
  if (!cancelled.signal.aborted) {
    console.error(error.message);
    await stop(1);
  }
}
