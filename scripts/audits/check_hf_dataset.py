#!/usr/bin/env python3
"""Compare data/outputs/ with the files in sgupta15/pcxn-explore-data.

Inputs:  data/outputs/ (local build) and the Hugging Face dataset listing (network).
Outputs: hf_files.txt (remote listing, gitignored) and a missing/extra report on stdout.
Run from the repo root; exits 1 if local files are missing from the dataset.
"""

import os
import sys

from huggingface_hub import HfApi
from huggingface_hub.hf_api import RepoFile

REPO = "sgupta15/pcxn-explore-data"
ROOT = "data/outputs"
REMOTE_LIST = "hf_files.txt"
SKIP_DIRS = {".cache"}


def local_files(root):
    paths = set()
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [name for name in dirnames if name not in SKIP_DIRS]
        for name in filenames:
            full = os.path.join(dirpath, name)
            paths.add(os.path.relpath(full, root))
    return paths


def main():
    remote = set()
    print("listing dataset files...", flush=True)
    with open(REMOTE_LIST, "w") as handle:
        for item in HfApi().list_repo_tree(REPO, repo_type="dataset", recursive=True):
            if not isinstance(item, RepoFile):
                continue
            remote.add(item.path)
            handle.write(item.path + "\n")
            if len(remote) % 1000 == 0:
                handle.flush()
                print(len(remote), flush=True)
        handle.flush()
    print(f"done {len(remote)}", flush=True)

    local = local_files(ROOT)
    missing = sorted(local - remote)
    extra = sorted(remote - local)

    print(f"local={len(local)} remote={len(remote)}")
    print(f"missing_from_dataset={len(missing)}")
    for path in missing:
        print(path)
    print(f"on_dataset_not_in_output={len(extra)}")
    for path in extra:
        print(path)

    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
