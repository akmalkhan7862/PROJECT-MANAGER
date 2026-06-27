// app.js
const API = '/api';

const state = {
  projects: [],
  tasks: [],
  view: 'board',
  activeProjectFilter: '',
  editingTaskId: null
};

const COLORS = ['#FF6B5B', '#2FBF8F', '#5B8DEF', '#B5780A', '#9B6BFF', '#2E3A46'];

// ---------- API helpers ----------
async function api(path, opts = {}) {
  const res = await fetch(`${API}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...opts
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  if (res.status === 204) return null;
  return res.json();
}

const getProjects = () => api('/projects');
const getTasks = () => api('/tasks');
const createProject = (data) => api('/projects', { method: 'POST', body: JSON.stringify(data) });
const createTask = (data) => api('/tasks', { method: 'POST', body: JSON.stringify(data) });
const updateTask = (id, data) => api(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(data) });
const deleteTask = (id) => api(`/tasks/${id}`, { method: 'DELETE' });

// ---------- Toast ----------
let toastTimer;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
}

// ---------- Loading & rendering ----------
async function loadAll() {
  try {
    const [projects, tasks] = await Promise.all([getProjects(), getTasks()]);
    state.projects = projects;
    state.tasks = tasks;
    renderSidebarProjects();
    renderProjectSelects();
    renderProjectFilter();
    renderBoard();
    renderOverview();
  } catch (err) {
    showToast(err.message || 'Failed to load data');
  }
}

function projectById(id) {
  return state.projects.find((p) => p.id === id);
}

function visibleTasks() {
  if (!state.activeProjectFilter) return state.tasks;
  return state.tasks.filter((t) => t.projectId === state.activeProjectFilter);
}

function renderSidebarProjects() {
  const ul = document.getElementById('projectList');
  ul.innerHTML = '';
  const allLi = document.createElement('li');
  allLi.className = !state.activeProjectFilter ? 'is-active' : '';
  allLi.innerHTML = `<span class="project-swatch" style="background:#8A93A1"></span><span class="pname">All projects</span><span class="pcount">${state.tasks.length}</span>`;
  allLi.onclick = () => { state.activeProjectFilter = ''; afterFilterChange(); };
  ul.appendChild(allLi);

  state.projects.forEach((p) => {
    const li = document.createElement('li');
    li.className = state.activeProjectFilter === p.id ? 'is-active' : '';
    li.innerHTML = `<span class="project-swatch" style="background:${p.color}"></span><span class="pname">${escapeHtml(p.name)}</span><span class="pcount">${p.taskCount}</span>`;
    li.onclick = () => { state.activeProjectFilter = p.id; afterFilterChange(); };
    ul.appendChild(li);
  });
}

function afterFilterChange() {
  document.getElementById('projectFilter').value = state.activeProjectFilter;
  renderSidebarProjects();
  renderBoard();
  renderOverview();
}

function renderProjectFilter() {
  const sel = document.getElementById('projectFilter');
  sel.innerHTML = '<option value="">All projects</option>' +
    state.projects.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');
  sel.value = state.activeProjectFilter;
}

function renderProjectSelects() {
  const sel = document.getElementById('taskProject');
  sel.innerHTML = state.projects.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');
}

function renderBoard() {
  const tasks = visibleTasks();
  ['todo', 'in-progress', 'done'].forEach((status) => {
    const col = document.getElementById(`col-${status}`);
    const list = tasks.filter((t) => t.status === status);
    document.getElementById(`count-${status}`).textContent = list.length;
    col.innerHTML = '';
    if (!list.length) {
      col.innerHTML = `<div class="empty-col">Nothing here yet</div>`;
      return;
    }
    list.forEach((t) => col.appendChild(renderTaskCard(t)));
  });
}

function renderTaskCard(task) {
  const project = projectById(task.projectId);
  const card = document.createElement('div');
  card.className = 'task-card';
  card.draggable = true;
  card.dataset.id = task.id;

  const overdue = task.dueDate && task.status !== 'done' && new Date(task.dueDate) < new Date();
  const dueLabel = task.dueDate ? formatDate(task.dueDate) : '';

  card.innerHTML = `
    <div class="task-card-top">
      <span class="task-title">${escapeHtml(task.title)}</span>
      <span class="task-project-tag" style="background:${project ? project.color : '#8A93A1'}">${project ? escapeHtml(project.name) : ''}</span>
    </div>
    ${task.description ? `<div class="task-desc">${escapeHtml(task.description)}</div>` : ''}
    <div class="task-meta">
      <span class="priority-pill priority-${task.priority}">${task.priority}</span>
      <span class="task-assignee">${task.assignee ? escapeHtml(task.assignee) : '—'}</span>
      ${dueLabel ? `<span class="task-due ${overdue ? 'overdue' : ''}">${dueLabel}</span>` : ''}
    </div>
  `;

  card.addEventListener('click', () => openTaskModal(task));
  card.addEventListener('dragstart', () => {
    card.classList.add('dragging');
    card.dataset.dragging = 'true';
  });
  card.addEventListener('dragend', () => card.classList.remove('dragging'));

  return card;
}

function renderOverview() {
  const tasks = visibleTasks();
  const total = tasks.length;
  const byStatus = {
    todo: tasks.filter((t) => t.status === 'todo').length,
    'in-progress': tasks.filter((t) => t.status === 'in-progress').length,
    done: tasks.filter((t) => t.status === 'done').length
  };
  const overdue = tasks.filter((t) => t.dueDate && t.status !== 'done' && new Date(t.dueDate) < new Date()).length;

  const statGrid = document.getElementById('statGrid');
  statGrid.innerHTML = `
    <div class="stat-card"><div class="num">${state.projects.length}</div><div class="label">Active projects</div></div>
    <div class="stat-card"><div class="num">${total}</div><div class="label">Total tasks</div></div>
    <div class="stat-card"><div class="num">${total ? Math.round((byStatus.done / total) * 100) : 0}%</div><div class="label">Completion rate</div></div>
    <div class="stat-card"><div class="num" style="color:${overdue ? 'var(--accent)' : 'var(--ink)'}">${overdue}</div><div class="label">Overdue tasks</div></div>
  `;

  const ringGrid = document.getElementById('projectRings');
  ringGrid.innerHTML = state.projects.map((p) => ringSVG(p)).join('');

  const bars = document.getElementById('statusBars');
  const maxVal = Math.max(1, ...Object.values(byStatus));
  const barColors = { todo: '#8A93A1', 'in-progress': '#5B8DEF', done: '#2FBF8F' };
  const labels = { todo: 'To do', 'in-progress': 'In progress', done: 'Done' };
  bars.innerHTML = Object.keys(byStatus).map((s) => `
    <div class="bar-row">
      <div class="bar-label"><span>${labels[s]}</span><span class="mono">${byStatus[s]}</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${(byStatus[s] / maxVal) * 100}%; background:${barColors[s]}"></div></div>
    </div>
  `).join('');
}

function ringSVG(project) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const pct = project.progress || 0;
  const offset = c - (pct / 100) * c;
  return `
    <div class="ring-item">
      <svg width="76" height="76" viewBox="0 0 76 76">
        <circle cx="38" cy="38" r="${r}" fill="none" stroke="rgba(27,36,48,0.08)" stroke-width="7" />
        <circle cx="38" cy="38" r="${r}" fill="none" stroke="${project.color}" stroke-width="7"
          stroke-dasharray="${c}" stroke-dashoffset="${offset}" stroke-linecap="round"
          transform="rotate(-90 38 38)" />
        <text x="38" y="43" text-anchor="middle" font-family="JetBrains Mono" font-size="14" fill="#1B2430">${pct}%</text>
      </svg>
      <span class="pname">${escapeHtml(project.name)}</span>
      <span class="pmeta">${project.doneCount}/${project.taskCount} done</span>
    </div>
  `;
}

// ---------- Drag & drop ----------
function setupDragAndDrop() {
  document.querySelectorAll('.column-body').forEach((col) => {
    col.addEventListener('dragover', (e) => {
      e.preventDefault();
      col.classList.add('drag-over');
    });
    col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
    col.addEventListener('drop', async (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      const dragging = document.querySelector('.task-card.dragging');
      if (!dragging) return;
      const id = dragging.dataset.id;
      const newStatus = col.closest('.column').dataset.status;
      const task = state.tasks.find((t) => t.id === id);
      if (!task || task.status === newStatus) return;
      task.status = newStatus; // optimistic
      renderBoard();
      try {
        await updateTask(id, { status: newStatus });
        showToast('Task moved');
        await loadAll();
      } catch (err) {
        showToast(err.message || 'Could not move task');
        await loadAll();
      }
    });
  });
}

// ---------- Modals ----------
function openTaskModal(task = null) {
  closeModals();
  state.editingTaskId = task ? task.id : null;
  document.getElementById('taskModalTitle').textContent = task ? 'Edit task' : 'New task';
  document.getElementById('deleteTaskBtn').hidden = !task;
  document.getElementById('taskId').value = task ? task.id : '';
  document.getElementById('taskTitle').value = task ? task.title : '';
  document.getElementById('taskDescription').value = task ? task.description : '';
  document.getElementById('taskProject').value = task ? task.projectId : (state.activeProjectFilter || (state.projects[0] && state.projects[0].id) || '');
  document.getElementById('taskStatus').value = task ? task.status : 'todo';
  document.getElementById('taskPriority').value = task ? task.priority : 'medium';
  document.getElementById('taskDueDate').value = task && task.dueDate ? task.dueDate : '';
  document.getElementById('taskAssignee').value = task ? task.assignee : '';
  const modal = document.getElementById('taskModal');
  modal.hidden = false;
  modal.style.display = 'flex';
}

function closeModals() {
  ['taskModal', 'projectModal'].forEach((id) => {
    const modal = document.getElementById(id);
    if (modal) {
      modal.hidden = true;
      modal.style.display = 'none';
    }
  });
}

function openProjectModal() {
  closeModals();
  document.getElementById('projectForm').reset();
  renderColorRow('#FF6B5B');
  const modal = document.getElementById('projectModal');
  modal.hidden = false;
  modal.style.display = 'flex';
}

function renderColorRow(selected) {
  const row = document.getElementById('colorRow');
  document.getElementById('projectColor').value = selected;
  row.innerHTML = COLORS.map((c) => `<span class="color-dot ${c === selected ? 'is-selected' : ''}" style="background:${c}" data-color="${c}"></span>`).join('');
  row.querySelectorAll('.color-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      document.getElementById('projectColor').value = dot.dataset.color;
      row.querySelectorAll('.color-dot').forEach((d) => d.classList.remove('is-selected'));
      dot.classList.add('is-selected');
    });
  });
}

// ---------- Form handlers ----------
async function handleTaskSubmit(e) {
  e.preventDefault();
  const payload = {
    title: document.getElementById('taskTitle').value,
    description: document.getElementById('taskDescription').value,
    projectId: document.getElementById('taskProject').value,
    status: document.getElementById('taskStatus').value,
    priority: document.getElementById('taskPriority').value,
    dueDate: document.getElementById('taskDueDate').value || null,
    assignee: document.getElementById('taskAssignee').value
  };
  try {
    if (state.editingTaskId) {
      await updateTask(state.editingTaskId, payload);
      showToast('Task updated');
    } else {
      await createTask(payload);
      showToast('Task created');
    }
    closeModals();
    await loadAll();
  } catch (err) {
    showToast(err.message || 'Could not save task');
  }
}

async function handleDeleteTask() {
  if (!state.editingTaskId) return;
  try {
    await deleteTask(state.editingTaskId);
    showToast('Task deleted');
    closeModals();
    await loadAll();
  } catch (err) {
    showToast(err.message || 'Could not delete task');
  }
}

async function handleProjectSubmit(e) {
  e.preventDefault();
  const payload = {
    name: document.getElementById('projectName').value,
    description: document.getElementById('projectDescription').value,
    color: document.getElementById('projectColor').value
  };
  try {
    await createProject(payload);
    showToast('Project created');
    closeModals();
    await loadAll();
  } catch (err) {
    showToast(err.message || 'Could not create project');
  }
}

// ---------- View switching ----------
function setView(view) {
  state.view = view;
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('is-active', b.dataset.view === view));
  document.getElementById('boardSection').hidden = view !== 'board';
  document.getElementById('overviewSection').hidden = view !== 'overview';
  document.getElementById('viewTitle').textContent = view === 'board' ? 'PROJECT MANAGER' : 'Overview';
  document.getElementById('viewSubtitle').textContent = view === 'board'
    ? 'Everything in motion, at a glance.'
    : 'How each project is tracking.';
}

// ---------- Utils ----------
function escapeHtml(str = '') {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// ---------- Init ----------
function init() {
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => setView(btn.dataset.view));
  });
  document.getElementById('newTaskBtn').addEventListener('click', () => openTaskModal(null));
  document.getElementById('newProjectBtn').addEventListener('click', openProjectModal);
  document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModals));
  document.getElementById('taskForm').addEventListener('submit', handleTaskSubmit);
  document.getElementById('projectForm').addEventListener('submit', handleProjectSubmit);
  document.getElementById('deleteTaskBtn').addEventListener('click', handleDeleteTask);
  document.getElementById('projectFilter').addEventListener('change', (e) => {
    state.activeProjectFilter = e.target.value;
    renderSidebarProjects();
    renderBoard();
    renderOverview();
  });
  document.querySelectorAll('.modal-overlay').forEach((overlay) => {
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModals(); });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModals(); });

  setupDragAndDrop();
  setView('board');
  loadAll();
}

document.addEventListener('DOMContentLoaded', init);
