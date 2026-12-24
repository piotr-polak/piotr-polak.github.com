"""Compare each CEN and CENELEC row of data/cra_standards.yaml with its public project record.
Run from the repository root: python3 -I scripts/site-copy-review/cen-records.py"""
import html
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor

text = open("data/cra_standards.yaml").read()
rows = [m for m in re.findall(r'- ref: "?([^"\n]+)"?\n(.*?)url: (\S+)', text, re.S) if "cencenelec" in m[2]]


def field(page, start, end):
    m = re.search(rf"{start}\s+(.*?)\s+{end}", page)
    return m.group(1)[:45] if m else "?"


def check(row):
    ref, body, url = row
    raw = subprocess.run(["curl", "-sL", "-m", "20", url], capture_output=True, text=True, errors="replace").stdout
    page = re.sub(r"\s+", " ", html.unescape(re.sub("<[^>]*>", " ", raw)))
    stage = re.search(r"stage: (\w+)", body).group(1)
    tag = "no-citation tag" if "oj: false" in body else "-"
    return (f"{ref:25} {stage:10} {tag:16} | {field(page, 'Project Reference', 'Title'):33} "
            f"{field(page, 'Status', 'Reference Document'):16} {field(page, 'Citation in OJEU', 'Implementation')}")


with ThreadPoolExecutor(5) as pool:
    print("\n".join(pool.map(check, rows)))
