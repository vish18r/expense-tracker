"""Synthetic loopback drill. Never accepts a database address or a live dump."""
import os
from pathlib import Path
import secrets
import socket
import subprocess
import tempfile
from backup import backup


def run(*args, **options):
    return subprocess.run(args, check=True, capture_output=True, timeout=90, **options).stdout


def drill():
    for name in list(os.environ):
        if name.upper().startswith("PG"):
            del os.environ[name]
    folder = Path(tempfile.mkdtemp(prefix="moneylife-drill-"))
    data = str(folder / "pgdata")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = str(sock.getsockname()[1])
    password = secrets.token_urlsafe(32)
    os.environ.update(PGUSER="drill", PGHOST="127.0.0.1", PGPORT=port,
                      PGPASSWORD=password, PGDATABASE="postgres", PGCONNECT_TIMEOUT="4")
    # No network listener exists during initialization. Require SCRAM before starting it.
    run("initdb", "-D", data, "-U", "drill", "--auth=reject",
        "--encoding=UTF8", "--locale=C")
    run("postgres", "--single", "-D", data, "postgres",
        input=("ALTER ROLE drill PASSWORD '" + password + "';\n").encode())
    (Path(data) / "pg_hba.conf").write_text("host all drill 127.0.0.1/32 scram-sha-256\n")
    subprocess.run(["pg_ctl", "-D", data, "-l", str(folder / "postgres.log"), "-o",
                    "-h 127.0.0.1 -p " + port, "-w", "start"], check=True,
                   stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        run("psql", "-X", "-w", "-v", "ON_ERROR_STOP=1", "-c",
            "create table fixture(id integer primary key); insert into fixture select generate_series(1,1000)")
        archive = backup(folder)
        run("createdb", "-w", "restored")
        run("pg_restore", "-w", "--exit-on-error", "--no-owner", "-d", "restored", str(archive))
        result = run("psql", "-X", "-w", "-At", "-d", "restored", "-c",
                     "select count(*),sum(id) from fixture")
        if result.strip() != b"1000|500500":
            raise RuntimeError("Restored data mismatch")
        print("Synthetic PostgreSQL restore passed, count and checksum verified")
    finally:
        run("pg_ctl", "-D", data, "-m", "fast", "-w", "stop")
        print("Stopped isolated database. Drill files retained in", folder)


if __name__ == "__main__":
    try:
        drill()
    except subprocess.CalledProcessError as failure:
        raise SystemExit(f"{failure.cmd[0]} failed ({failure.returncode})") from None
