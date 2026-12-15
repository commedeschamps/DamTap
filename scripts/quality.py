#!/usr/bin/env python3
"""Pinned repository quality tools. No global installs; no source modification."""

import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".cache" / "quality"


def run(command, **kwargs):
    subprocess.run(
        [str(item) for item in command], check=True, cwd=ROOT, **kwargs
    )


def binary(name):
    entry = json.loads((ROOT / "scripts/quality-tools.json").read_text())[name]
    system = {"Darwin": "darwin", "Linux": "linux", "Windows": "windows"}.get(
        platform.system()
    )
    arch = {
        "x86_64": "amd64",
        "AMD64": "amd64",
        "aarch64": "arm64",
        "arm64": "arm64",
    }.get(platform.machine())
    asset = entry["assets"].get(f"{system}-{arch}")
    if asset is None:
        raise RuntimeError(
            "Unsupported platform; use the documented Maven/npm checks and supported CI runner"
        )
    executable = name + (".exe" if system == "windows" else "")
    destination = CACHE / f"{name}-{entry['version']}" / executable
    if not destination.exists():
        with urllib.request.urlopen(asset["url"], timeout=60) as response:
            archive = response.read()
        if hashlib.sha256(archive).hexdigest() != asset["sha256"]:
            raise ValueError(
                f"Checksum mismatch for {name}; refusing to execute"
            )
        # Read exactly one expected regular-file member; never extract paths from an archive.
        if system == "windows":
            with zipfile.ZipFile(io.BytesIO(archive)) as archive_file:
                data = archive_file.read(executable)
        else:
            with tarfile.open(
                fileobj=io.BytesIO(archive), mode="r:gz"
            ) as archive_file:
                member = archive_file.getmember(executable)
                if not member.isfile():
                    raise ValueError(
                        "Expected regular executable archive member"
                    )
                stream = archive_file.extractfile(member)
                if stream is None:
                    raise ValueError("Missing executable archive member")
                with stream:
                    data = stream.read()
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(data)
        destination.chmod(0o755)
    return destination


def quality_python():
    venv = CACHE / "venv"
    executable = venv / (
        "Scripts/python.exe" if os.name == "nt" else "bin/python"
    )
    lock = ROOT / "scripts/requirements-quality.txt"
    digest = hashlib.sha256(lock.read_bytes()).hexdigest()
    stamp = venv / "requirements.sha256"
    if not executable.exists():
        run([sys.executable, "-m", "venv", venv])
    if not stamp.exists() or stamp.read_text() != digest:
        run(
            [
                executable,
                "-m",
                "pip",
                "install",
                "--disable-pip-version-check",
                "--require-hashes",
                "-r",
                lock,
            ]
        )
        stamp.write_text(digest)
    return executable


def source_files():
    result = subprocess.run(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"],
        check=True,
        cwd=ROOT,
        capture_output=True,
    )
    return sorted(
        set(Path(name.decode()) for name in result.stdout.split(b"\0") if name)
    )


def python_format(check=True):
    options = ["--check"] if check else []
    run(
        [
            quality_python(),
            "-m",
            "ruff",
            "format",
            "--no-cache",
            *options,
            "scripts",
            "backend/scripts",
        ]
    )


def readability():
    """Report line lengths without treating data or prose as code violations."""
    import math
    import statistics

    extensions = {
        ".ts",
        ".tsx",
        ".mjs",
        ".js",
        ".jsx",
        ".cjs",
        ".css",
        ".java",
        ".xml",
        ".py",
        ".properties",
        ".yaml",
        ".yml",
        ".json",
    }
    lengths = []
    files = 0
    for path in source_files():
        if path.suffix not in extensions or not (ROOT / path).is_file():
            continue
        if (
            path.parts[0] in {"public", "docs", ".vscode"}
            or ".mvn" in path.parts
        ):
            continue
        if path.name in {"package-lock.json", "generated-images.json"}:
            continue
        files += 1
        for number, line in enumerate(
            (ROOT / path).read_text(encoding="utf-8").splitlines(), 1
        ):
            lengths.append(len(line))
            if len(line) > 120:
                print(f"{path}:{number} ({len(line)})")

    lengths.sort()
    print(f"{files} files, {len(lengths)} physical lines")
    print(
        f"mean {statistics.mean(lengths):.2f}, median {statistics.median(lengths)}, "
        f"P95 {lengths[math.ceil(0.95 * len(lengths)) - 1]}, max {lengths[-1]}"
    )
    for threshold in (80, 100, 120, 150, 200):
        print(f">{threshold}: {sum(length > threshold for length in lengths)}")


def yaml_check():
    files = [
        path
        for path in source_files()
        if path.suffix in {".yml", ".yaml"} and (ROOT / path).is_file()
    ]
    if files:
        run(
            [
                quality_python(),
                "-m",
                "yamllint",
                "--strict",
                "--config-file",
                ROOT / ".yamllint.yml",
                *files,
            ]
        )


def secret_check(history=False):
    CACHE.mkdir(parents=True, exist_ok=True)
    scanner = binary("gitleaks")
    common = [
        "--no-banner",
        "--redact=100",
        "--config",
        ROOT / ".gitleaks.toml",
        "--report-format",
        "json",
    ]
    if history:
        run(
            [
                scanner,
                "git",
                *common,
                "--log-opts=--all",
                "--report-path",
                CACHE / "gitleaks-history.json",
                ROOT,
            ]
        )
    else:
        # Scan tracked + new non-ignored files, including unstaged changes, without traversing
        # dependencies, local databases, .env files or other ignored personal data.
        with tempfile.TemporaryDirectory(
            prefix="damtap-secret-scan-"
        ) as directory:
            snapshot = Path(directory)
            for relative in source_files():
                source = ROOT / relative
                if not source.is_file() or source.is_symlink():
                    continue
                target = snapshot / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, target)
            run(
                [
                    scanner,
                    "dir",
                    *common,
                    "--report-path",
                    CACHE / "gitleaks-worktree.json",
                    snapshot,
                ]
            )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "check",
        choices=[
            "format",
            "format-check",
            "readability",
            "bootstrap",
            "yaml",
            "workflows",
            "secrets",
            "secrets-history",
            "repository",
        ],
    )
    args = parser.parse_args()
    if args.check == "readability":
        readability()
    if args.check in {"repository", "format", "format-check"}:
        python_format(check=args.check != "format")
    if args.check == "bootstrap":
        for name in ["actionlint", "gitleaks"]:
            print(f"Ready: {binary(name).name}")
        quality_python()
    if args.check in {"yaml", "repository"}:
        yaml_check()
    if args.check in {"workflows", "repository"}:
        run([binary("actionlint"), "-color"])
    if args.check in {"secrets", "repository"}:
        secret_check()
    if args.check == "secrets-history":
        secret_check(history=True)


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as failure:
        sys.exit(failure.returncode)
    except Exception as failure:
        print(
            f"Quality check incomplete: {type(failure).__name__}: {failure}",
            file=sys.stderr,
        )
        sys.exit(2)
