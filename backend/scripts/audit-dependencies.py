#!/usr/bin/env python3
"""Query public runtime Maven coordinates against OSV; fail on findings or incomplete scans."""

import json
from datetime import date, datetime, timezone
from pathlib import Path
import sys
import re
import urllib.request


def main():
    coordinates = set()
    for line in Path("target/dependencies.txt").read_text().splitlines():
        fields = re.sub(r"\x1b\[[0-9;]*m", "", line).strip().split(":")
        if len(fields) >= 5 and fields[-1].split()[0] in {"compile", "runtime"}:
            coordinates.add((fields[0], fields[1], fields[-2]))
    if not coordinates:
        raise ValueError(
            "No runtime coordinates found; generate target/dependencies.txt first"
        )
    packages = sorted(coordinates)
    results = []
    for offset in range(0, len(packages), 100):
        batch = packages[offset : offset + 100]
        payload = {
            "queries": [
                {
                    "package": {
                        "ecosystem": "Maven",
                        "name": group + ":" + artifact,
                    },
                    "version": version,
                }
                for group, artifact, version in batch
            ]
        }
        request = urllib.request.Request(
            "https://api.osv.dev/v1/querybatch",
            data=json.dumps(payload).encode(),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=60) as response:
            response_results = json.load(response)["results"]
        if len(response_results) != len(batch):
            raise ValueError("OSV returned an incomplete batch")
        for coordinate, result in zip(batch, response_results):
            if not isinstance(result, dict) or result.get("error"):
                raise ValueError(
                    "OSV returned an invalid or failed package query"
                )
            results.append(
                {
                    "coordinate": ":".join(coordinate),
                    "vulnerabilities": result.get("vulns", []),
                }
            )
    reviewed = json.loads(Path("scripts/reviewed-advisories.json").read_text())
    exceptions = {
        (entry["coordinate"], entry["id"]): entry for entry in reviewed
    }
    today = datetime.now(timezone.utc).date()
    actionable = []
    for result in results:
        result["reviewedAdvisories"] = []
        for vuln in result["vulnerabilities"]:
            entry = exceptions.get((result["coordinate"], vuln["id"]))
            if entry and date.fromisoformat(entry["expires"]) >= today:
                result["reviewedAdvisories"].append(entry)
            else:
                actionable.append((result["coordinate"], vuln["id"]))
    Path("target/dependency-audit.json").write_text(
        json.dumps(
            {
                "source": "OSV",
                "complete": True,
                "checkedAt": datetime.now(timezone.utc).isoformat(),
                "packages": results,
                "actionable": actionable,
            },
            indent=2,
        )
    )
    findings = [result for result in results if result["vulnerabilities"]]
    print(
        f"OSV: checked {len(packages)} runtime packages; {len(findings)} packages with advisories"
    )
    for result in findings:
        print(
            result["coordinate"],
            ", ".join(vuln["id"] for vuln in result["vulnerabilities"]),
        )
    reviewed_count = sum(
        len(result["reviewedAdvisories"]) for result in results
    )
    print(
        f"{len(actionable)} unreviewed/expired findings; {reviewed_count} documented, time-limited exceptions (not patched)"
    )
    return 1 if actionable else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as error:
        print(
            f"Dependency audit incomplete: {type(error).__name__}: {error}",
            file=sys.stderr,
        )
        sys.exit(2)
