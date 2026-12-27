"""Cross-platform repository hygiene checks for Negar CI."""

import json
import pathlib
import re
import subprocess
import sys

BINARY_EXTS = {
    ".png", ".jpeg", ".jpg", ".gif", ".webp", ".ico",
    ".pptx", ".potx", ".docx", ".pdf",
    ".ttf", ".otf", ".woff", ".woff2", ".eot", ".fntdata",
    ".zip", ".vsix",
}
FORBIDDEN_NAMES = {"Project-Description.md", "BRAND.fa.md", ".env"}
FORBIDDEN_PREFIXES = ("node_modules/", "dist/", "coverage/", "out/", ".turbo/")
CONFLICT_RE = re.compile(rb"^(<{7} |={7}$|>{7} )", re.MULTILINE)


def main() -> int:
    files = subprocess.check_output(["git", "ls-files", "-z"]).decode("utf-8").split("\0")
    errors: list[str] = []

    for rel in files:
        if not rel:
            continue
        p = pathlib.Path(rel)
        name = p.name

        if rel in FORBIDDEN_NAMES or name in FORBIDDEN_NAMES:
            errors.append(f"{rel}: forbidden file is tracked")
        if name.startswith(".env.") and name != ".env.example":
            errors.append(f"{rel}: env file must not be tracked")
        if rel.startswith(FORBIDDEN_PREFIXES) or rel.endswith(".vsix"):
            errors.append(f"{rel}: build or dependency artifact is tracked")

        if p.suffix.lower() in BINARY_EXTS or not p.is_file():
            continue

        raw = p.read_bytes()
        if b"\r\n" in raw:
            errors.append(f"{rel}: contains CRLF line endings (expected LF)")

        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError as exc:
            errors.append(f"{rel}: invalid UTF-8 ({exc})")
            continue

        if raw and not raw.endswith(b"\n"):
            errors.append(f"{rel}: missing final newline")

        if CONFLICT_RE.search(raw):
            errors.append(f"{rel}: contains merge conflict markers")

        # Keep verbatim upstream font license files unmodified.
        is_third_party_license = rel.startswith("assets/fonts/") and name in {
            "OFL.txt",
            "AUTHORS.txt",
        }
        if p.suffix.lower() != ".md" and not is_third_party_license:
            for idx, line in enumerate(text.splitlines(), 1):
                if line.endswith((" ", "\t")):
                    errors.append(f"{rel}:{idx}: trailing whitespace")
                    break

        if p.suffix.lower() == ".json":
            try:
                json.loads(text)
            except json.JSONDecodeError as exc:
                errors.append(f"{rel}: invalid JSON ({exc})")

        if rel.startswith(".github/") and p.suffix.lower() in {".yml", ".yaml"}:
            for idx, line in enumerate(text.splitlines(), 1):
                stripped = line.lstrip(" ")
                if stripped.startswith("\t"):
                    errors.append(f"{rel}:{idx}: tab indentation in YAML")
                    break

    if errors:
        print("Repository hygiene check failed:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    count = len([f for f in files if f])
    print(f"Hygiene OK ({count} tracked files checked).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
