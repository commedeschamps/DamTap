#!/usr/bin/env python3
"""Exercise expected failures in disposable fixtures; never weaken or edit application sources."""

import argparse
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".cache" / "quality" / "probes"


def execute(command, cwd, input_text=None):
    return subprocess.run(
        [str(item) for item in command],
        cwd=cwd,
        input=input_text,
        text=True,
        capture_output=True,
        timeout=180,
    )


def expect_failure(name, command, cwd, evidence, results, input_text=None):
    result = execute(command, cwd, input_text)
    output = result.stdout + result.stderr
    (CACHE / (name + ".log")).write_text(output)
    if result.returncode == 0 or evidence.lower() not in output.lower():
        raise AssertionError(
            f"{name}: expected nonzero status with {evidence}; inspect local probe log"
        )
    results.append(
        {"gate": name, "exitCode": result.returncode, "evidence": evidence}
    )
    print(f"Verified expected failure: {name} (exit {result.returncode})")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--maven-repo", help="Optional writable Maven local repository"
    )
    parser.add_argument(
        "--network",
        action="store_true",
        help="Also exercise known vulnerable public Maven/npm coordinates",
    )
    args = parser.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    results = []
    spec = importlib.util.spec_from_file_location(
        "quality_tools", ROOT / "scripts/quality.py"
    )
    quality = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(quality)
    env_home = os.environ.get("JAVA_HOME")
    if not env_home and sys.platform == "darwin":
        env_home = subprocess.check_output(
            ["/usr/libexec/java_home", "-v", "17"], text=True
        ).strip()
        os.environ["JAVA_HOME"] = env_home
    with tempfile.TemporaryDirectory(
        prefix="damtap-quality-probes-"
    ) as directory:
        scratch = Path(directory)
        backend = scratch / "backend"
        shutil.copytree(
            ROOT / "backend",
            backend,
            ignore=shutil.ignore_patterns("target", "data", "*.log", ".env*"),
        )
        maven = [
            backend / ("mvnw.cmd" if os.name == "nt" else "mvnw"),
            "-B",
            "-ntp",
        ]
        if args.maven_repo:
            maven.append("-Dmaven.repo.local=" + args.maven_repo)
        probe = (
            backend / "src/main/java/kz/damtap/backend/QualityGateProbe.java"
        )
        probe.write_text(
            "package kz.damtap.backend; public final class QualityGateProbe{public int value(){return 1;}}\n"
        )
        expect_failure(
            "spotless",
            [*maven, "spotless:check"],
            backend,
            "format violations",
            results,
        )
        probe.write_text(
            "package kz.damtap.backend; public final class QualityGateProbe { public void broken( }\n"
        )
        expect_failure(
            "java-compilation",
            [*maven, "compile"],
            backend,
            "COMPILATION ERROR",
            results,
        )
        probe.write_text(
            "package kz.damtap.backend; "
            "public final class QualityGateProbe { "
            "public int value() { Object missing = null; return missing.hashCode(); } }\n"
        )
        compiled = execute([*maven, "compile"], backend)
        if compiled.returncode:
            raise AssertionError(
                "Probe compilation failed before SpotBugs could analyze it"
            )
        expect_failure(
            "spotbugs",
            [*maven, "spotbugs:check"],
            backend,
            "NP_ALWAYS_NULL",
            results,
        )
        probe.write_text(
            "package kz.damtap.backend; "
            "public final class QualityGateProbe { "
            "public byte[] hash(byte[] input) "
            "throws java.security.NoSuchAlgorithmException { "
            'return java.security.MessageDigest.getInstance("MD5").digest(input); } }\n'
        )
        compiled = execute([*maven, "compile"], backend)
        if compiled.returncode:
            raise AssertionError("Security fixture failed to compile")
        expect_failure(
            "findsecbugs",
            [*maven, "spotbugs:check"],
            backend,
            "WEAK_MESSAGE_DIGEST_MD5",
            results,
        )
        probe.write_text(
            "package kz.damtap.backend; "
            "public final class QualityGateProbe { "
            'public void read() { try { Integer.parseInt("invalid"); } '
            "catch (NumberFormatException failure) { } } }\n"
        )
        expect_failure(
            "pmd", [*maven, "pmd:check"], backend, "EmptyCatchBlock", results
        )
        probe.unlink()
        duplicate_body = (
            "public int transform(int input) { int result = input; "
            + " ".join(
                f"result += {i}; result *= {i + 1};" for i in range(1, 45)
            )
            + " return result; }"
        )
        for name in ["FirstDuplicate", "SecondDuplicate"]:
            probe.with_name(name + ".java").write_text(
                "package kz.damtap.backend; public final class "
                + name
                + " { "
                + duplicate_body
                + " }\n"
            )
        expect_failure(
            "cpd", [*maven, "pmd:cpd-check"], backend, "duplication", results
        )
        pom = backend / "pom.xml"
        original_pom = pom.read_text()
        pom.write_text(
            original_pom.replace(
                "<version>[3.9.9,4)</version>", "<version>[99,100)</version>"
            )
        )
        expect_failure(
            "enforcer",
            [*maven, "validate"],
            backend,
            "RequireMavenVersion",
            results,
        )
        pom.write_text(original_pom)
        for name in ["FirstDuplicate", "SecondDuplicate"]:
            probe.with_name(name + ".java").unlink()
        # Build the positive coverage basis inside this isolated copy. Never trust mutable
        # target/classes or stale execution data from another compiler/IDE process.
        positive = execute(
            [*maven, "clean", "test", "jacoco:check@coverage-check"], backend
        )
        (CACHE / "coverage-positive.log").write_text(
            positive.stdout + positive.stderr
        )
        if positive.returncode or "do not match" in positive.stdout:
            raise AssertionError(
                "Coverage positive control failed before forcing any threshold"
            )
        expect_failure(
            "coverage",
            [
                *maven,
                "-Dcoverage.line.minimum=1",
                "jacoco:check@coverage-check",
            ],
            backend,
            "coverage checks have not been met",
            results,
        )
        pom.write_text(
            original_pom.replace(
                "<minimum>0.90</minimum>", "<minimum>1</minimum>", 1
            )
        )
        expect_failure(
            "pricing-package-coverage",
            [*maven, "jacoco:check@coverage-check"],
            backend,
            "coverage checks have not been met",
            results,
        )
        pom.write_text(original_pom)
        # Existing JUnit regression fixtures evaluate the real architecture rules against bad code.
        architecture = execute(
            [*maven, "-Dtest=ArchitectureGateRegressionTest", "test"], backend
        )
        (CACHE / "architecture.log").write_text(
            architecture.stdout + architecture.stderr
        )
        if architecture.returncode or "Tests run: 2" not in architecture.stdout:
            raise AssertionError(
                "Architecture violation regression tests failed"
            )
        results.append(
            {
                "gate": "architecture",
                "exitCode": 0,
                "evidence": "Two regression tests assert violations from the real architecture rules",
            }
        )
        eslint = (
            ROOT
            / "node_modules/.bin"
            / ("eslint.cmd" if os.name == "nt" else "eslint")
        )
        expect_failure(
            "typed-eslint",
            [
                eslint,
                "--stdin",
                "--stdin-filename",
                "lib/api.ts",
                "--max-warnings=0",
            ],
            ROOT,
            "@typescript-eslint/no-floating-promises",
            results,
            "export function broken(): void { Promise.resolve(1); }\n",
        )
        expect_failure(
            "eslint-warning-limit",
            [
                eslint,
                "--stdin",
                "--stdin-filename",
                "components/OfferPhoto.tsx",
                "--max-warnings=0",
            ],
            ROOT,
            "too many warnings",
            results,
            'export default function Probe() { return <img src="/images/probe.png" />; }\n',
        )
        typescript = (
            ROOT
            / "node_modules/.bin"
            / ("tsc.cmd" if os.name == "nt" else "tsc")
        )
        bad_type = scratch / "bad-type.ts"
        bad_type.write_text('export const price: number = "invalid";\n')
        expect_failure(
            "typescript",
            [typescript, "--noEmit", "--strict", "--skipLibCheck", bad_type],
            ROOT,
            "TS2322",
            results,
        )
        bad_yaml = scratch / "bad.yaml"
        bad_yaml.write_text("price: 1\nprice: 2\n")
        expect_failure(
            "yaml",
            [
                quality.quality_python(),
                "-m",
                "yamllint",
                "--strict",
                "-c",
                ROOT / ".yamllint.yml",
                bad_yaml,
            ],
            ROOT,
            "key-duplicates",
            results,
        )
        bad_workflow = scratch / "workflow.yml"
        bad_workflow.write_text(
            "name: controlled probe\n"
            "on: push\n"
            "jobs:\n"
            "  test:\n"
            "    runs-on: ubuntu-latest\n"
            "    steps:\n"
            "      - run: echo ${{ nonexistent.value }}\n"
        )
        expect_failure(
            "actionlint",
            [quality.binary("actionlint"), bad_workflow],
            ROOT,
            "undefined variable",
            results,
        )
        fake = scratch / "canary.txt"
        fake.write_text(
            "github_token = "
            + "ghp_"
            + __import__("secrets").token_hex(18)
            + "\n"
        )
        secret_report = CACHE / "gitleaks-canary.json"
        leak = execute(
            [
                quality.binary("gitleaks"),
                "dir",
                "--no-banner",
                "--redact=100",
                "--config",
                ROOT / ".gitleaks.toml",
                "--report-format",
                "json",
                "--report-path",
                secret_report,
                scratch,
            ],
            ROOT,
        )
        (CACHE / "gitleaks.log").write_text(leak.stdout + leak.stderr)
        if leak.returncode != 1 or not json.loads(secret_report.read_text()):
            raise AssertionError(
                "Synthetic non-credential canary was not rejected"
            )
        results.append(
            {
                "gate": "gitleaks",
                "exitCode": leak.returncode,
                "evidence": "Synthetic GitHub-format canary rejected; report redacted",
            }
        )
        print("Verified expected failure: gitleaks (redacted synthetic canary)")
        if args.network:
            (backend / "target/dependencies.txt").write_text(
                "org.apache.commons:commons-lang3:jar:3.17.0:compile\n"
            )
            expect_failure(
                "osv",
                [sys.executable, "scripts/audit-dependencies.py"],
                backend,
                "GHSA-j288-q9x7-2f5v",
                results,
            )
            npm_probe = scratch / "npm-audit"
            npm_probe.mkdir()
            (npm_probe / "package.json").write_text(
                json.dumps(
                    {
                        "name": "damtap-controlled-audit-probe",
                        "version": "0.0.0",
                        "private": True,
                        "dependencies": {"lodash": "4.17.20"},
                    }
                )
            )
            prepared = execute(
                [
                    "npm",
                    "install",
                    "--package-lock-only",
                    "--ignore-scripts",
                    "--no-audit",
                    "--no-fund",
                    "--cache",
                    CACHE / "npm",
                ],
                npm_probe,
            )
            if prepared.returncode:
                raise AssertionError(
                    "Could not prepare the lock-only npm audit probe"
                )
            npm_audit = execute(
                ["npm", "audit", "--json", "--audit-level=info"], npm_probe
            )
            (CACHE / "npm-audit.json").write_text(npm_audit.stdout)
            if npm_audit.returncode != 1 or not json.loads(
                npm_audit.stdout
            ).get("vulnerabilities", {}).get("lodash"):
                raise AssertionError(
                    "npm audit did not reject the known affected lockfile"
                )
            results.append(
                {
                    "gate": "npm-audit",
                    "exitCode": npm_audit.returncode,
                    "evidence": "Known affected lodash lockfile rejected; no dependency code installed or executed",
                }
            )
            print("Verified expected failure: npm-audit (lockfile only)")
    (CACHE / "results.json").write_text(json.dumps(results, indent=2) + "\n")
    print(f"Quality gate controls verified: {len(results)}; fixtures removed")


if __name__ == "__main__":
    try:
        main()
    except Exception as failure:
        print(
            f"Quality gate probe failed: {type(failure).__name__}: {failure}",
            file=sys.stderr,
        )
        sys.exit(1)
