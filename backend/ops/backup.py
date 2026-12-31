"""Run with a libpq service and a restricted, encrypted backup volume."""
from datetime import datetime, timezone
import os
from pathlib import Path
import subprocess
import sys
import uuid


def backup(folder):
    if not folder.is_absolute() or not folder.is_dir():
        raise ValueError("BACKUP_DIR must be an existing absolute directory")
    stem = datetime.now(timezone.utc).strftime("moneylife-%Y%m%dT%H%M%SZ-") + uuid.uuid4().hex
    archive = folder / (stem + ".dump")
    with archive.open("xb") as output:
        subprocess.run(["pg_dump", "-w", "-Fc", "--lock-wait-timeout=10s"],
                       stdout=output, stderr=subprocess.DEVNULL, check=True, timeout=3600)
    subprocess.run(["pg_restore", "--list", str(archive)], stdout=subprocess.DEVNULL,
                   stderr=subprocess.DEVNULL, check=True, timeout=120)
    # Consumers must select only archives with this completion marker.
    archive.with_suffix(".ready").touch(exist_ok=False)
    return archive


if __name__ == "__main__":
    if not os.getenv("PGSERVICE") or not os.getenv("BACKUP_DIR"):
        sys.exit("Configure PGSERVICE and BACKUP_DIR first")
    if os.name == "posix":
        os.umask(0o077)
    try:
        backup(Path(os.environ["BACKUP_DIR"]))
    except (OSError, ValueError, subprocess.SubprocessError):
        sys.exit("Backup or archive inspection failed")
    print("PostgreSQL backup and archive inspection passed")
