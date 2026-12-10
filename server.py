"""Запуск: SOR_TEACHER_KEY=... python3 server.py"""
import copy
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from content import QUESTIONS, RUBRIC, VARIANTS

ROOT = Path(__file__).resolve().parent
DB = os.environ.get("SOR_DB", str(ROOT / "results.sqlite"))
KEY = os.environ.get("SOR_TEACHER_KEY") or secrets.token_urlsafe(24)


def class_code(letter):
    return hmac.new(KEY.encode(), letter.encode(), hashlib.sha256).hexdigest()[:8].upper()


def database():
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    return db


def payload(row):
    return dict(
        token=row["token"], name=row["name"], letter=row["letter"],
        questions=json.loads(row["questions"]), variant=VARIANTS[row["letter"]],
        answers=json.loads(row["answers"]), drawing=json.loads(row["drawing"]),
        stage=row["stage"], theory=row["theory"], rubric=json.loads(row["rubric"]),
        activity=row["activity"], flags=row["flags"], edits=json.loads(row["edits"]),
        seen=row["seen"], revision=row["revision"],
    )


def make_questions():
    result = copy.deepcopy(QUESTIONS)
    for q in result:
        indices = list(range(len(q["options"])))
        secrets.SystemRandom().shuffle(indices)
        q["options"] = [q["options"][i] for i in indices]
        value = q["answer"]
        q["answer"] = [indices.index(i) for i in value] if isinstance(value, list) else indices.index(value)
    return result


def score(questions, answers):
    def correct(index, q):
        actual = answers.get(str(index))
        if q["kind"] == "multi":
            return isinstance(actual, list) and sorted(q["answer"]) == sorted(x for x in actual if type(x) is int) and len(actual) == len(q["answer"])
        return actual == q["answer"]
    return sum(correct(i, q) for i, q in enumerate(questions))


def complete(questions, answers):
    for index, q in enumerate(questions):
        value = answers.get(str(index))
        count = len(q["options"])
        if q["kind"] == "one":
            valid = type(value) is int and 0 <= value < count
        else:
            required = 2 if q["kind"] == "multi" else len(q["rows"])
            valid = (isinstance(value, list) and len(value) == required
                     and all(type(x) is int and 0 <= x < count for x in value)
                     and len(set(value)) == required)
        if not valid:
            return False
    return True


def valid_drawing(drawing):
    def number(value):
        return type(value) in (int, float) and -5000 <= value <= 5000

    def identifier(value):
        return isinstance(value, str) and bool(re.fullmatch(r"[a-z0-9]{1,60}", value))

    if not isinstance(drawing, list) or len(drawing) > 120:
        return False
    ids = set()
    for shape in drawing:
        if not isinstance(shape, dict):
            return False
        kind = shape.get("type")
        identity = shape.get("id")
        if not identifier(identity) or identity in ids or type(shape.get("layer")) is not int or shape["layer"] not in (0, 1):
            return False
        ids.add(identity)
        if "group" in shape and not identifier(shape["group"]):
            return False
        if any(not isinstance(shape.get(k), str) or not re.fullmatch(r"(?:none|#[0-9a-fA-F]{6})", shape[k]) for k in ("fill", "stroke")):
            return False
        if not number(shape.get("width")) or not 0 <= shape["width"] <= 20:
            return False
        if kind == "pen":
            points = shape.get("points")
            if type(shape.get("closed")) is not bool or not isinstance(points, list) or not (3 if shape["closed"] else 2) <= len(points) <= 150:
                return False
            if any(not isinstance(p, dict) or not number(p.get("x")) or not number(p.get("y")) for p in points):
                return False
        elif kind == "text":
            if not number(shape.get("x")) or not number(shape.get("y")) or not isinstance(shape.get("caption"), str) or len(shape["caption"]) > 40:
                return False
        elif kind in ("rect", "round", "ellipse", "polygon", "line"):
            if any(not number(shape.get(key)) for key in ("x", "y", "w", "h")):
                return False
        else:
            return False
    return True


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, value, status=200, mime="application/json; charset=utf-8"):
        data = value if isinstance(value, bytes) else json.dumps(value, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        files = {"/": ("index.html", "text/html"), "/app.js": ("app.js", "text/javascript"), "/style.css": ("style.css", "text/css")}
        path = self.path.split("?")[0]
        if path in files:
            name, mime = files[path]
            return self.reply((ROOT / "web" / name).read_bytes(), mime=mime + "; charset=utf-8")
        self.reply({"error": "Страница не найдена"}, 404)

    def do_POST(self):
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 750_000:
                return self.reply({"error": "Недопустимый размер данных"}, 413)
            body = json.loads(self.rfile.read(size))
            if not isinstance(body, dict):
                raise ValueError()
            with database() as db:
                db.execute("BEGIN IMMEDIATE")
                result, status = self.dispatch(db, body)
            self.reply(result, status)
        except (ValueError, TypeError, KeyError, AttributeError, OverflowError):
            self.reply({"error": "Проверьте данные запроса"}, 400)
        except sqlite3.Error:
            self.reply({"error": "Хранилище временно недоступно. Повторите попытку."}, 503)

    def dispatch(self, db, body):
        path = self.path
        now = int(time.time())
        if path == "/api/start":
            letter = body["letter"]
            name = body["name"].strip()[:80]
            if not name or letter not in VARIANTS or body["code"].strip().upper() != class_code(letter):
                return {"error": "Проверь имя, класс и код, который выдал учитель."}, 403
            token = secrets.token_urlsafe(24)
            db.execute("INSERT INTO attempts(token,name,letter,questions,seen) VALUES(?,?,?,?,?)",
                       (token, name, letter, json.dumps(make_questions()), now))
            return self.student(db, token), 200

        if path in {"/api/teacher", "/api/grade"}:
            if not hmac.compare_digest(str(body.get("key", "")).encode(), KEY.encode()):
                return {"error": "Неверный ключ учителя."}, 403
            if path == "/api/grade":
                values = body["scores"]
                if len(values) != len(RUBRIC) or any(type(v) is not int or not 0 <= v <= 2 for v in values):
                    raise ValueError()
                result = db.execute("UPDATE attempts SET rubric=? WHERE token=? AND stage='done'",
                                    (json.dumps(values), body["token"]))
                if not result.rowcount:
                    return {"error": "Сначала ученик должен сдать работу."}, 409
            rows = [payload(row) for row in db.execute("SELECT * FROM attempts ORDER BY letter,name,seen DESC")]
            return {"attempts": rows, "codes": {c: class_code(c) for c in VARIANTS}, "rubric": RUBRIC}, 200

        token = body.get("token")
        row = db.execute("SELECT * FROM attempts WHERE token=?", (token,)).fetchone()
        if row is None:
            return {"error": "Попытка не найдена. Обратись к учителю."}, 404
        if path == "/api/save" and row["stage"] != "done":
            answers = body["answers"]
            drawing = body["drawing"]
            edits = body.get("edits", [])
            if not isinstance(answers, dict) or len(answers) > 8 or not valid_drawing(drawing) or not isinstance(edits, list):
                raise ValueError()
            action = body.get("action")
            stage = row["stage"]
            theory = row["theory"]
            revision = body["revision"]
            if type(revision) is not int or revision != row["revision"]:
                return {"error": "Работа открыта в другом окне. Обнови страницу, чтобы загрузить последнюю версию."}, 409
            if action == "practice" and stage == "theory":
                questions = json.loads(row["questions"])
                if not complete(questions, answers):
                    return {"error": "Ответь на все вопросы."}, 400
                theory = score(questions, answers)
                stage = "practice"
            elif stage == "practice":
                answers = json.loads(row["answers"])
                if action == "submit":
                    if not drawing:
                        return {"error": "Сначала создай рисунок."}, 400
                    stage = "done"
            db.execute("""UPDATE attempts SET answers=?,drawing=?,stage=?,theory=?,activity=?,flags=?,edits=?,seen=?,revision=revision+1
                          WHERE token=?""", (json.dumps(answers), json.dumps(drawing), stage, theory,
                          str(body.get("activity", ""))[:120], max(row["flags"], min(9999, int(body.get("flags", 0)))),
                          json.dumps(edits[-100:]), now, token))
        elif path not in {"/api/save", "/api/resume"}:
            return {"error": "Действие не найдено"}, 404
        return self.student(db, token), 200

    def student(self, db, token):
        result = payload(db.execute("SELECT * FROM attempts WHERE token=?", (token,)).fetchone())
        for q in result["questions"]:
            q.pop("answer")
        if result["stage"] != "done":
            result["theory"] = None
        return result


if __name__ == "__main__":
    with database() as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("""CREATE TABLE IF NOT EXISTS attempts(
          token TEXT PRIMARY KEY,name TEXT NOT NULL,letter TEXT NOT NULL,questions TEXT NOT NULL,
          answers TEXT NOT NULL DEFAULT '{}',drawing TEXT NOT NULL DEFAULT '[]',
          stage TEXT NOT NULL DEFAULT 'theory',theory INTEGER,rubric TEXT NOT NULL DEFAULT 'null',
          activity TEXT NOT NULL DEFAULT 'Начата теория',flags INTEGER NOT NULL DEFAULT 0,
          edits TEXT NOT NULL DEFAULT '[]',seen INTEGER NOT NULL,revision INTEGER NOT NULL DEFAULT 0)""")
    port = int(os.environ.get("PORT", "8000"))
    print(f"СОР запущен на порту {port}", flush=True)
    if not os.environ.get("SOR_TEACHER_KEY"):
        print(f"Временный ключ учителя: {KEY}", flush=True)
    ThreadingHTTPServer((os.environ.get("SOR_BIND", "127.0.0.1"), port), Handler).serve_forever()
