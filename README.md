<<<<<<< HEAD
# Pace — Project Management Dashboard

A full-stack project management dashboard: a kanban board for tasks, a project
overview with completion rings, and a small REST API behind it. No external
database required — data is stored in a local JSON file so the whole thing
runs with one `npm install`.

## Stack

- **Backend:** Python built-in `http.server` only — zero external dependencies, REST API, file-based JSON storage (`data/db.json`)
- **Frontend:** Vanilla HTML/CSS/JS (no build step, no framework), served as static files by the same server
- **Fonts:** Space Grotesk (display), Inter (body), JetBrains Mono (data/labels)

## Features

- Kanban board (To do / In progress / Done) with drag-and-drop status changes
- Create, edit, and delete tasks (title, description, project, status, priority, assignee, due date)
- Create projects with a name, description, and color
- Filter the board by project (sidebar or dropdown)
- Overview tab: total projects/tasks, completion rate, overdue count, per-project
  completion rings, and a status breakdown chart
- Overdue tasks are flagged visually on their cards
- Seeded with sample projects and tasks so it's useful immediately

## Project structure

```
pm-dashboard/
├── server.js          # Express app + REST API routes
├── db.js              # JSON file read/write helpers + seed data
├── package.json
├── data/
│   └── db.json         # created automatically on first run
└── public/
    ├── index.html
    ├── style.css
    └── app.js
```

## Getting started

Requires Python 3.10+ on your system. No external packages to install — the server uses only Python's built-in modules.

```bash
cd pm-dashboard
python server.py
```

Then open **http://localhost:4000** in your browser.

The server runs on port `4000` by default. To use a different port:

```bash
PORT=5000 npm start
```

## Resetting the data

The app stores its data in `data/db.json`. Delete that file and restart the
server to reset back to the seeded sample data.

```bash
rm data/db.json
npm start
```

## API reference

Base URL: `/api`

### Projects

| Method | Endpoint            | Description                          |
|--------|----------------------|---------------------------------------|
| GET    | `/projects`          | List all projects (with task stats)   |
| GET    | `/projects/:id`      | Get a single project                  |
| POST   | `/projects`          | Create a project                      |
| PUT    | `/projects/:id`      | Update a project                      |
| DELETE | `/projects/:id`      | Delete a project (and its tasks)      |

`POST /projects` body:
```json
{ "name": "Customer Portal", "description": "optional", "color": "#5B8DEF" }
```

### Tasks

| Method | Endpoint         | Description                                 |
|--------|-------------------|----------------------------------------------|
| GET    | `/tasks`          | List tasks (`?projectId=`, `?status=`, `?assignee=`) |
| GET    | `/tasks/:id`      | Get a single task                            |
| POST   | `/tasks`          | Create a task                                |
| PUT    | `/tasks/:id`      | Update a task (partial updates supported)    |
| DELETE | `/tasks/:id`      | Delete a task                                |

`POST /tasks` body:
```json
{
  "projectId": "p1",
  "title": "Wire up auth flow",
  "description": "optional",
  "status": "todo",
  "priority": "medium",
  "assignee": "Priya",
  "dueDate": "2026-07-10"
}
```

Valid `status` values: `todo`, `in-progress`, `done`
Valid `priority` values: `low`, `medium`, `high`

### Summary

| Method | Endpoint    | Description                                      |
|--------|-------------|---------------------------------------------------|
| GET    | `/summary`  | Aggregate counts: totals, status breakdown, overdue, completion rate |

## Notes on the storage layer

This uses a flat JSON file instead of a real database to keep setup to a
single `node server.js` with zero dependencies — no native modules, no
build step, no external services. The read/write logic lives entirely in
`db.js` — swapping in SQLite, Postgres, or MongoDB later just means
rewriting `readDb`/`writeDb`/`genId` and keeping the same shape
(`{ projects: [...], tasks: [...] }`), or updating the route handlers in
`server.js` to match your new data layer.

## Notes on the server layer

The backend is a single `http.createServer` instance with a small manual
router (no Express). This was a deliberate choice to make the whole app
runnable with nothing beyond Node itself. If you'd rather use Express for
familiarity or to add middleware, the route handler functions in
`server.js` are already separated from the routing/dispatch logic, so
porting them is mostly a matter of mapping each handler to an Express
route.

## License

Free to use and modify for your own projects.
=======
# PROJECT-MANAGER
>>>>>>> fa4b83b1cb4a4ab9cdf1517e0354ad17179e5369
