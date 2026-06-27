import json
import os
import re
import sys
import uuid
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse
import mimetypes

ROOT_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = ROOT_DIR / 'public'
DATA_DIR = ROOT_DIR / 'data'
DB_PATH = DATA_DIR / 'db.json'
VALID_STATUSES = ['todo', 'in-progress', 'done']
VALID_PRIORITIES = ['low', 'medium', 'high']


def ensure_db():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not DB_PATH.exists():
        DB_PATH.write_text(json.dumps(seed_data(), indent=2), encoding='utf-8')


def seed_data():
    # Keep sample data consistent with the current JavaScript seed data.
    timestamp = '2026-06-27T10:06:06.151Z'
    return {
        'projects': [
            {'id': 'p1', 'name': 'Website Relaunch', 'color': '#FF6B5B', 'description': 'Redesign and rebuild the marketing site.', 'createdAt': timestamp},
            {'id': 'p2', 'name': 'Mobile App v2', 'color': '#2FBF8F', 'description': 'Next major release of the mobile app.', 'createdAt': timestamp},
            {'id': 'p3', 'name': 'Internal Tools', 'color': '#5B8DEF', 'description': 'Dashboards and tooling for the ops team.', 'createdAt': timestamp},
        ],
        'tasks': [
            {'id': 't1', 'projectId': 'p1', 'title': 'Define sitemap', 'description': 'Outline pages and navigation.', 'status': 'done', 'priority': 'medium', 'assignee': 'Asha', 'dueDate': '2026-06-10', 'createdAt': timestamp},
            {'id': 't2', 'projectId': 'p1', 'title': 'Design homepage', 'description': 'High-fidelity mockup for homepage.', 'status': 'in-progress', 'priority': 'high', 'assignee': 'Marco', 'dueDate': '2026-07-02', 'createdAt': timestamp},
            {'id': 't3', 'projectId': 'p1', 'title': 'Set up CMS', 'description': 'Configure headless CMS content models.', 'status': 'todo', 'priority': 'medium', 'assignee': 'Priya', 'dueDate': '2026-07-10', 'createdAt': timestamp},
            {'id': 't4', 'projectId': 'p2', 'title': 'Offline sync', 'description': 'Implement local cache + sync queue.', 'status': 'in-progress', 'priority': 'high', 'assignee': 'Diego', 'dueDate': '2026-07-05', 'createdAt': timestamp},
            {'id': 't5', 'projectId': 'p2', 'title': 'Push notifications', 'description': 'Wire up provider and permission flow.', 'status': 'todo', 'priority': 'low', 'assignee': 'Asha', 'dueDate': '2026-07-20', 'createdAt': timestamp},
            {'id': 't6', 'projectId': 'p3', 'title': 'Audit log viewer', 'description': 'Searchable table of admin actions.', 'status': 'todo', 'priority': 'medium', 'assignee': 'Marco', 'dueDate': '2026-07-15', 'createdAt': timestamp},
            {'id': 't7', 'projectId': 'p3', 'title': 'Role permissions', 'description': 'Granular role-based access control.', 'status': 'done', 'priority': 'high', 'assignee': 'Priya', 'dueDate': '2026-06-18', 'createdAt': timestamp},
        ],
    }


def read_db():
    ensure_db()
    with DB_PATH.open('r', encoding='utf-8') as f:
        return json.load(f)


def write_db(data):
    ensure_db()
    with DB_PATH.open('w', encoding='utf-8') as f:
        json.dump(data, f, indent=2)


def gen_id(prefix):
    return f"{prefix}_{uuid.uuid4().hex[:8]}"


def json_response(handler, status, data):
    body = json.dumps(data).encode('utf-8')
    handler.send_response(status)
    handler.send_header('Content-Type', 'application/json; charset=utf-8')
    handler.send_header('Content-Length', str(len(body)))
    handler.send_header('Access-Control-Allow-Origin', '*')
    handler.send_header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
    handler.send_header('Access-Control-Allow-Headers', 'Content-Type')
    handler.end_headers()
    handler.wfile.write(body)


def bad_request(handler, message):
    json_response(handler, HTTPStatus.BAD_REQUEST, {'error': message})


def not_found(handler, what):
    json_response(handler, HTTPStatus.NOT_FOUND, {'error': f'{what} not found'})


def parse_body(handler):
    length = int(handler.headers.get('Content-Length', 0))
    if length <= 0:
        return {}
    body = handler.rfile.read(length).decode('utf-8')
    try:
        return json.loads(body)
    except json.JSONDecodeError:
        raise ValueError('Invalid JSON body')


def get_mime_type(path):
    return mimetypes.guess_type(path)[0] or 'application/octet-stream'


class RequestHandler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/api/'):
            self.handle_api('GET', parsed)
            return
        self.serve_static(parsed.path)

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/api/'):
            self.handle_api('POST', parsed)
            return
        self.send_error(HTTPStatus.NOT_FOUND, 'Route not found')

    def do_PUT(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/api/'):
            self.handle_api('PUT', parsed)
            return
        self.send_error(HTTPStatus.NOT_FOUND, 'Route not found')

    def do_DELETE(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/api/'):
            self.handle_api('DELETE', parsed)
            return
        self.send_error(HTTPStatus.NOT_FOUND, 'Route not found')

    def handle_api(self, method, parsed):
        try:
            if parsed.path == '/api/projects' and method == 'GET':
                return self.list_projects()
            if parsed.path == '/api/projects' and method == 'POST':
                return self.create_project()
            project_match = re.match(r'^/api/projects/([^/]+)$', parsed.path)
            if project_match:
                project_id = project_match.group(1)
                if method == 'GET':
                    return self.get_project(project_id)
                if method == 'PUT':
                    return self.update_project(project_id)
                if method == 'DELETE':
                    return self.delete_project(project_id)
            if parsed.path == '/api/tasks' and method == 'GET':
                return self.list_tasks(parsed.query)
            if parsed.path == '/api/tasks' and method == 'POST':
                return self.create_task()
            task_match = re.match(r'^/api/tasks/([^/]+)$', parsed.path)
            if task_match:
                task_id = task_match.group(1)
                if method == 'GET':
                    return self.get_task(task_id)
                if method == 'PUT':
                    return self.update_task(task_id)
                if method == 'DELETE':
                    return self.delete_task(task_id)
            if parsed.path == '/api/summary' and method == 'GET':
                return self.get_summary()
            self.send_response(HTTPStatus.NOT_FOUND)
            self.end_headers()
        except ValueError as exc:
            bad_request(self, str(exc))
        except Exception as exc:
            json_response(self, HTTPStatus.INTERNAL_SERVER_ERROR, {'error': str(exc)})

    def list_projects(self):
        db = read_db()
        projects = []
        for project in db['projects']:
            tasks = [t for t in db['tasks'] if t['projectId'] == project['id']]
            done_count = sum(1 for t in tasks if t['status'] == 'done')
            projects.append({
                **project,
                'taskCount': len(tasks),
                'doneCount': done_count,
                'progress': round((done_count / len(tasks)) * 100) if tasks else 0,
            })
        json_response(self, HTTPStatus.OK, projects)

    def get_project(self, project_id):
        db = read_db()
        project = next((p for p in db['projects'] if p['id'] == project_id), None)
        if not project:
            return not_found(self, 'Project')
        json_response(self, HTTPStatus.OK, project)

    def create_project(self):
        body = parse_body(self)
        name = body.get('name', '')
        description = body.get('description', '')
        color = body.get('color', '#5B8DEF')
        if not name or not str(name).strip():
            return bad_request(self, 'Project name is required')
        db = read_db()
        project = {
            'id': gen_id('p'),
            'name': str(name).strip(),
            'description': description,
            'color': color,
            'createdAt': self.timestamp(),
        }
        db['projects'].append(project)
        write_db(db)
        json_response(self, HTTPStatus.CREATED, project)

    def update_project(self, project_id):
        db = read_db()
        project = next((p for p in db['projects'] if p['id'] == project_id), None)
        if not project:
            return not_found(self, 'Project')
        body = parse_body(self)
        if 'name' in body:
            if not str(body.get('name', '')).strip():
                return bad_request(self, 'Project name cannot be empty')
            project['name'] = str(body['name']).strip()
        if 'description' in body:
            project['description'] = body['description']
        if 'color' in body:
            project['color'] = body['color']
        write_db(db)
        json_response(self, HTTPStatus.OK, project)

    def delete_project(self, project_id):
        db = read_db()
        if not any(p['id'] == project_id for p in db['projects']):
            return not_found(self, 'Project')
        db['projects'] = [p for p in db['projects'] if p['id'] != project_id]
        db['tasks'] = [t for t in db['tasks'] if t['projectId'] != project_id]
        write_db(db)
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()

    def list_tasks(self, query_string):
        db = read_db()
        query = parse_qs(query_string)
        tasks = db['tasks']
        if 'projectId' in query:
            tasks = [t for t in tasks if t['projectId'] == query['projectId'][0]]
        if 'status' in query:
            tasks = [t for t in tasks if t['status'] == query['status'][0]]
        if 'assignee' in query:
            tasks = [t for t in tasks if t['assignee'] == query['assignee'][0]]
        json_response(self, HTTPStatus.OK, tasks)

    def get_task(self, task_id):
        db = read_db()
        task = next((t for t in db['tasks'] if t['id'] == task_id), None)
        if not task:
            return not_found(self, 'Task')
        json_response(self, HTTPStatus.OK, task)

    def create_task(self):
        body = parse_body(self)
        project_id = body.get('projectId')
        title = body.get('title', '')
        description = body.get('description', '')
        status = body.get('status', 'todo')
        priority = body.get('priority', 'medium')
        assignee = body.get('assignee', '')
        due_date = body.get('dueDate')
        if not project_id:
            return bad_request(self, 'projectId is required')
        if not title or not str(title).strip():
            return bad_request(self, 'Task title is required')
        if status not in VALID_STATUSES:
            return bad_request(self, f"status must be one of {', '.join(VALID_STATUSES)}")
        if priority not in VALID_PRIORITIES:
            return bad_request(self, f"priority must be one of {', '.join(VALID_PRIORITIES)}")
        db = read_db()
        if not any(p['id'] == project_id for p in db['projects']):
            return bad_request(self, 'projectId does not match an existing project')
        task = {
            'id': gen_id('t'),
            'projectId': project_id,
            'title': str(title).strip(),
            'description': description,
            'status': status,
            'priority': priority,
            'assignee': assignee,
            'dueDate': due_date,
            'createdAt': self.timestamp(),
        }
        db['tasks'].append(task)
        write_db(db)
        json_response(self, HTTPStatus.CREATED, task)

    def update_task(self, task_id):
        db = read_db()
        task = next((t for t in db['tasks'] if t['id'] == task_id), None)
        if not task:
            return not_found(self, 'Task')
        body = parse_body(self)
        if 'title' in body:
            if not str(body.get('title', '')).strip():
                return bad_request(self, 'Task title cannot be empty')
            task['title'] = str(body['title']).strip()
        if 'description' in body:
            task['description'] = body['description']
        if 'status' in body:
            if body['status'] not in VALID_STATUSES:
                return bad_request(self, f"status must be one of {', '.join(VALID_STATUSES)}")
            task['status'] = body['status']
        if 'priority' in body:
            if body['priority'] not in VALID_PRIORITIES:
                return bad_request(self, f"priority must be one of {', '.join(VALID_PRIORITIES)}")
            task['priority'] = body['priority']
        if 'assignee' in body:
            task['assignee'] = body['assignee']
        if 'dueDate' in body:
            task['dueDate'] = body['dueDate']
        if 'projectId' in body:
            if not any(p['id'] == body['projectId'] for p in db['projects']):
                return bad_request(self, 'projectId does not match an existing project')
            task['projectId'] = body['projectId']
        write_db(db)
        json_response(self, HTTPStatus.OK, task)

    def delete_task(self, task_id):
        db = read_db()
        if not any(t['id'] == task_id for t in db['tasks']):
            return not_found(self, 'Task')
        db['tasks'] = [t for t in db['tasks'] if t['id'] != task_id]
        write_db(db)
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()

    def get_summary(self):
        db = read_db()
        total = len(db['tasks'])
        by_status = {status: sum(1 for t in db['tasks'] if t['status'] == status) for status in VALID_STATUSES}
        overdue = sum(1 for t in db['tasks'] if t.get('dueDate') and t['status'] != 'done' and self.is_overdue(t['dueDate']))
        json_response(self, HTTPStatus.OK, {
            'totalProjects': len(db['projects']),
            'totalTasks': total,
            'byStatus': by_status,
            'overdue': overdue,
            'completionRate': round((by_status['done'] / total) * 100) if total else 0,
        })

    def serve_static(self, path):
        if path == '/':
            path = '/index.html'
        file_path = PUBLIC_DIR / path.lstrip('/')
        if file_path.exists() and file_path.is_file():
            self.send_response(HTTPStatus.OK)
            mime_type = get_mime_type(str(file_path))
            self.send_header('Content-Type', mime_type)
            self.end_headers()
            with file_path.open('rb') as f:
                self.wfile.write(f.read())
            return
        index_path = PUBLIC_DIR / 'index.html'
        if index_path.exists():
            self.send_response(HTTPStatus.OK)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.end_headers()
            with index_path.open('rb') as f:
                self.wfile.write(f.read())
            return
        self.send_error(HTTPStatus.NOT_FOUND, 'Not found')

    def timestamp(self):
        from datetime import datetime, timezone
        return datetime.now(timezone.utc).astimezone().isoformat(timespec='milliseconds').replace('+00:00', 'Z')

    @staticmethod
    def is_overdue(due_date):
        from datetime import datetime
        try:
            due = datetime.fromisoformat(due_date)
            return due.date() < datetime.utcnow().date()
        except Exception:
            return False

    def log_message(self, format, *args):
        sys.stderr.write(f"{self.address_string()} - - [{self.log_date_time_string()}] {format % args}\n")


def run(server_class=HTTPServer, handler_class=RequestHandler, port=4000):
    ensure_db()
    server_address = ('', port)
    httpd = server_class(server_address, handler_class)
    print(f'Serving on http://localhost:{port}')
    httpd.serve_forever()


if __name__ == '__main__':
    run()
