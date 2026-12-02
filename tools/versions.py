"""List every released version of the app in versions.json, so Settings can offer them.

Run from the repo root after a release is committed:  python tools/versions.py
A release is a commit that changed VERSION in sw.js. For each one this records
the commit, its date and message, the files that version's sw.js precached,
and each file's git id, which the app checks every download against.
The app downloads an old version's files from GitHub at that commit (see sw.js),
so nothing is copied into the repo.
"""
import json
import re
import subprocess

REPO = "IlaiAharon/gym-log"


def git(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True, encoding="utf-8", check=True).stdout


def files_in(sw):
    """The FILES list from a version's sw.js, with ${SDK} filled in."""
    sdk = re.search(r"const SDK = '([^']+)'", sw)
    body = re.search(r"const FILES = \[(.*?)\];", sw, re.S).group(1)
    files = []
    for quoted in re.findall(r"['`]([^'`]+)['`]", body):
        if sdk:
            quoted = quoted.replace("${SDK}", sdk.group(1))
        files.append(quoted)
    return files


def blob_ids(commit):
    """Git's id for every file at a commit, so the app can check what it downloads."""
    ids = {}
    for line in git("ls-tree", "-r", commit).splitlines():
        info, path = line.split("\t", 1)
        ids["./" + path] = info.split()[2]
    return ids


releases = {}
for line in git("log", "--format=%H%x09%cs%x09%s", "-G", "const VERSION", "--", "sw.js").splitlines():
    commit, date, summary = line.split("\t", 2)
    sw = git("show", f"{commit}:sw.js")
    version = re.search(r"const VERSION = '([^']+)'", sw).group(1)
    # The log runs newest first, so the oldest commit with a version (the release) wins.
    files = files_in(sw)
    ids = blob_ids(commit)
    blobs = {f: ids[f] for f in files + ["./index.html"] if f in ids}
    releases[version] = {"version": version, "commit": commit, "date": date, "summary": summary, "files": files, "blobs": blobs}

ordered = sorted(releases.values(), key=lambda r: int(r["version"].lstrip("v")), reverse=True)
with open("versions.json", "w", encoding="utf-8", newline="\n") as out:
    json.dump({"repo": REPO, "versions": ordered}, out, indent=1, ensure_ascii=False)
    out.write("\n")
print(f"versions.json: {len(ordered)} versions, newest {ordered[0]['version']}")
