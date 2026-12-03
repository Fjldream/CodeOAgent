# modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
"""SQLite access for the KF project service's Node 18 runtime."""
import json
import os
import sqlite3
import sys


def save(db, account, record):
    db.execute("BEGIN IMMEDIATE")
    key = (account, record["id"])
    row = db.execute("SELECT payload FROM records WHERE account=? AND id=?", key).fetchone()
    if row:
        previous = json.loads(row[0])
        # modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
        if any(previous.get(field) != record.get(field) for field in ("kind", "topicId", "question", "reference")):
            return {"conflict": True}
        # end
        if previous["kind"] == "topic" or previous["answer"]["status"] != "active":
            return {"id": record["id"]}
    payload = json.dumps(record, ensure_ascii=False, separators=(",", ":"))
    db.execute("INSERT OR REPLACE INTO records(account,id,payload) VALUES(?,?,?)", (*key, payload))
    return {"id": record["id"]}


def page(db, account, before):
    rows = db.execute(
        "SELECT id,payload FROM records WHERE account=? AND id<? ORDER BY id DESC LIMIT 13",
        (account, before or "~"))
    records = []
    size = 0
    for _, payload in rows:
        size += len(payload.encode("utf-8"))
        if len(records) == 12 or (len(records) >= 3 and size > 2 * 1024 * 1024):
            return {"before": records[-1]["id"], "records": records[::-1]}
        records.append(json.loads(payload))
    return {"before": None, "records": records[::-1]}


def main():
    os.umask(0o077)
    request = json.load(sys.stdin)
    folder = os.path.join(sys.argv[1], "conversations")
    os.makedirs(folder, mode=0o700, exist_ok=True)
    with sqlite3.connect(os.path.join(folder, "history.sqlite"), timeout=10) as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("""CREATE TABLE IF NOT EXISTS records (
            account TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL,
            PRIMARY KEY(account,id)
        ) WITHOUT ROWID""")
        if request["operation"] == "put":
            result = save(db, request["account"], request["record"])
        else:
            result = page(db, request["account"], request.get("before"))
    json.dump(result, sys.stdout, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
# end
