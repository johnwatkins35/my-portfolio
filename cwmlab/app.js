import {
  KEY,
  RANGE_START,
  RANGE_END,
  USERS,
  STATES,
  SPACE_ROLES,
  PLAN_NAME,
  SCENARIOS,
  seedState,
  userById,
} from "./data.js";

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.tasks?.length && parsed.members && parsed.doc && parsed.flags) return parsed;
    }
  } catch {}
  return seedState();
}

let state = loadState();
let toastMsg = null;
let toastTimer = null;

function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

function toast(msg) {
  toastMsg = msg;
  render();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastMsg = null;
    render();
  }, 2400);
}

function currentUser() {
  return userById(state.impersonateId) || USERS[0];
}

function memberOf(userId) {
  return state.members.find((m) => m.userId === userId);
}

function canOpenSpace() {
  const user = currentUser();
  if (user.id === "admin") return true;
  return Boolean(memberOf(user.id));
}

function canEditSpace() {
  const user = currentUser();
  if (user.id === "admin") return true;
  const m = memberOf(user.id);
  return m && (m.role === "Owner" || m.role === "Editor");
}

function hasLock(task) {
  if (!task.assignedTo || task.source === "incident") return false;
  return !memberOf(task.assignedTo);
}

function taskById(id) {
  return state.tasks.find((t) => t.id === id);
}

function incidentById(id) {
  return state.incidents.find((r) => r.id === id);
}

function boardRows() {
  const connected = state.connectedIds.map((id) => {
    const inc = incidentById(id);
    if (!inc) return null;
    return {
      id: inc.id,
      type: "Incident",
      short: inc.short,
      assignedTo: inc.assignedTo,
      state: inc.state === "New" ? "Open" : inc.state === "Resolved" || inc.state === "Closed" ? "Closed Complete" : inc.state,
      start: inc.start,
      end: inc.end,
      team: inc.assignmentGroup,
      source: "incident",
      rawState: inc.state,
    };
  }).filter(Boolean);
  return [...state.tasks, ...connected];
}

function rowById(id) {
  return boardRows().find((r) => r.id === id);
}

function assigneeLabel(id) {
  const u = userById(id);
  return u ? u.name : "—";
}

function dayValue(iso) {
  return new Date(`${iso}T00:00:00`).getTime();
}

function ganttStyle(start, end) {
  const rangeStart = dayValue(RANGE_START);
  const rangeEnd = dayValue(RANGE_END);
  const span = Math.max(rangeEnd - rangeStart, 1);
  const left = Math.max(0, ((dayValue(start) - rangeStart) / span) * 100);
  const right = Math.min(100, ((dayValue(end) - rangeStart) / span) * 100);
  const width = Math.max(right - left, 3);
  return `left:${left}%;width:${width}%`;
}

function percentComplete() {
  const items = state.tasks;
  if (!items.length) return 0;
  const done = items.filter((t) => t.state === "Closed Complete").length;
  return Math.round((done / items.length) * 100);
}

function route() {
  const parts = (location.hash.replace(/^#/, "") || "/").split("/").filter(Boolean);
  return { page: parts[0] || "home", id: parts[1] || null };
}

function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

function navClass(page, current) {
  return page === current ? "on" : "";
}

function fireCloseNotice(task) {
  if (task.state !== "Closed Complete") return;
  const exists = state.notifications.some((n) => n.taskId === task.id);
  if (exists) return;
  state.notifications.unshift({
    id: `n-${task.id}-${Date.now()}`,
    taskId: task.id,
    text: `${task.short} is Closed Complete. Space owners were notified.`,
  });
  if (task.id === "TSK0102") {
    state.flags.closedScript = true;
    state.flags.sawCloseNotice = true;
  }
}

function setTaskState(id, next) {
  const task = taskById(id);
  if (!task || !canEditSpace()) return;
  if (task.state !== next) state.flags.movedTask = true;
  task.state = next;
  fireCloseNotice(task);
  save();
}

function setIncidentState(id, next) {
  const inc = incidentById(id);
  if (!inc || !canEditSpace()) return;
  inc.state = next;
  if (state.connectedIds.includes(id)) state.flags.updatedConnected = true;
  save();
}

function shell(inner, page) {
  const user = currentUser();
  const impersonating = user.id !== "admin";
  const passed = SCENARIOS.filter((s) => state.grades[s.id]?.pass).length;
  const latest = state.notifications[0];
  return `
    <header class="top">
      <a class="logo" href="#/home"><span class="logo-mark">CW</span> CWMLab</a>
      <span class="instance">cloud-dimensions.lab · simulated board</span>
      <span class="grow"></span>
      <label>Impersonate
        <select data-action="impersonate">
          ${USERS.map((u) => `<option value="${escapeHtml(u.id)}" ${u.id === user.id ? "selected" : ""}>${escapeHtml(u.name)} · ${escapeHtml(u.title)}</option>`).join("")}
        </select>
      </label>
      <a href="../cwmlab.html">Write-up</a>
      <a href="../index.html">Portfolio</a>
      <button type="button" data-action="reset">Reset lab</button>
    </header>
    ${impersonating ? `<div class="banner">Impersonating ${escapeHtml(user.name)} (${escapeHtml(user.title)}). Space access follows the member list. End impersonation to return to the lab operator.</div>` : ""}
    ${latest ? `<div class="notice-bar">${escapeHtml(latest.text)}</div>` : ""}
    <div class="shell">
      <nav class="side">
        <div class="nav-label">Space</div>
        <a class="${navClass("home", page)}" href="#/home">Home</a>
        <a class="${navClass("space", page)}" href="#/space">Field office MFA enrollment</a>
        <a class="${navClass("board", page) || navClass("task", page)}" href="#/board">Enrollment work</a>
        <a class="${navClass("doc", page)}" href="#/doc">Enrollment notes</a>
        <div class="nav-label">Platform</div>
        <a class="${navClass("incidents", page)}" href="#/incidents">Incidents</a>
        <a class="${navClass("planning", page)}" href="#/planning">Planning</a>
        <a class="${navClass("admin", page)}" href="#/admin">Admin notes</a>
      </nav>
      <main class="main">${inner}</main>
      <aside class="rail">
        <h2>Graded scenarios</h2>
        <p class="score">${passed} / 4 passed</p>
        ${SCENARIOS.map((s) => {
          const g = state.grades[s.id];
          const flag = !g ? "Not graded" : g.pass ? "Passed" : "Needs work";
          const cls = !g ? "" : g.pass ? "pass" : "fail";
          return `<div class="scenario">
            <div class="kicker">${escapeHtml(s.module)}</div>
            <h3>${escapeHtml(s.title)}</h3>
            <p>${escapeHtml(s.task)}</p>
            <div class="flag ${cls}">${flag}</div>
            <p><a href="${s.href}">Open ${escapeHtml(s.record)}</a></p>
          </div>`;
        }).join("")}
        <form data-form="grade-all">
          <div class="actions">
            <button class="btn" type="submit">Grade all</button>
          </div>
        </form>
        <p class="note" style="margin-top:10px">Lab state stays in this browser. Cloud Dimensions is fictional. This is not a live ServiceNow instance.</p>
      </aside>
    </div>
    ${toastMsg ? `<div class="toast">${escapeHtml(toastMsg)}</div>` : ""}
  `;
}

function spaceDenied() {
  return `<div class="page-head"><div><p class="kicker">Space</p><h1>Field office MFA enrollment</h1></div></div>
    <div class="denied">${escapeHtml(currentUser().name)} is not a member of this space. Impersonate the lab operator or grant access from Share.</div>`;
}

function viewHome() {
  const locked = state.tasks.filter(hasLock).length;
  return `
    <div class="page-head">
      <div>
        <p class="kicker">Collaborative work board</p>
        <h1>Cloud Dimensions field enrollment</h1>
        <p class="lede">Work the four scenarios in the right rail. Open the space, make the change a board owner would make, then Grade all.</p>
      </div>
    </div>
    <div class="kpis">
      <div class="card kpi"><b>${state.tasks.filter((t) => t.state !== "Closed Complete").length}</b><span>Open board tasks</span></div>
      <div class="card kpi"><b>${locked}</b><span>Assignees without space access</span></div>
      <div class="card kpi"><b>${state.connectedIds.length}</b><span>Connected incidents</span></div>
      <div class="card kpi"><b>${percentComplete()}%</b><span>Board percent complete</span></div>
    </div>
    <div class="home-cards">
      ${SCENARIOS.map((s) => `<a href="${s.href}"><div class="kicker">${escapeHtml(s.module)}</div><h2>${escapeHtml(s.title)}</h2><p class="note">${escapeHtml(s.task)}</p></a>`).join("")}
    </div>
  `;
}

function viewSpace() {
  if (!canOpenSpace()) return spaceDenied();
  const memberRows = state.members.map((m) => {
    const u = userById(m.userId);
    return `<div class="member-row"><span>${escapeHtml(u?.name || m.userId)} · ${escapeHtml(u?.title || "")}</span><strong>${escapeHtml(m.role)}</strong></div>`;
  }).join("");
  const pending = state.tasks.filter(hasLock);
  return `
    <div class="page-head">
      <div>
        <p class="kicker">Shared space</p>
        <h1>${escapeHtml(state.space.name)}</h1>
        <p class="lede">${escapeHtml(state.space.description)}</p>
      </div>
    </div>
    <div class="card">
      <h2 style="margin-top:0;font-size:1rem">People with access</h2>
      ${memberRows}
      <p class="note">Owner manages access. Editor can change boards and docs. Viewer can read and comment.</p>
    </div>
    <form class="form" data-form="share" style="margin-top:12px">
      <h2 style="margin-top:0;font-size:1rem">Share</h2>
      <div class="form-grid">
        <div class="field"><label>Person</label>
          <select name="userId">
            ${USERS.filter((u) => u.id !== "admin").map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name)}</option>`).join("")}
          </select>
        </div>
        <div class="field"><label>Space role</label>
          <select name="role">${SPACE_ROLES.map((r) => `<option>${r}</option>`).join("")}</select>
        </div>
      </div>
      ${pending.length ? `<p class="note">Pending access: ${pending.map((t) => `${escapeHtml(assigneeLabel(t.assignedTo))} on ${escapeHtml(t.short)}`).join("; ")}.</p>` : `<p class="note">No pending access on assigned tasks.</p>`}
      <div class="form-actions">
        <button class="btn" type="submit" ${canEditSpace() ? "" : "disabled"}>Grant access</button>
        <a class="btn secondary" href="#/board">Open the board</a>
      </div>
    </form>
  `;
}

function viewTabs() {
  return `<div class="tabs">
    ${["list", "kanban", "gantt"].map((v) => `<button type="button" data-action="view" data-view="${v}" class="${state.boardView === v ? "on" : ""}">${v[0].toUpperCase()}${v.slice(1)}</button>`).join("")}
  </div>`;
}

function lockHtml(task) {
  return hasLock(task) ? ` <span class="pill lock" title="Assignee has no space access">Lock · no access</span>` : "";
}

function viewList(rows) {
  const body = rows.map((r) => `<tr>
    <td>${r.source === "incident" ? `<span class="pill inc">Incident</span>` : escapeHtml(r.type)}</td>
    <td><a class="rowlink" href="#/task/${escapeHtml(r.id)}">${escapeHtml(r.short)}</a></td>
    <td>${escapeHtml(assigneeLabel(r.assignedTo))}${lockHtml(r)}</td>
    <td>${r.source === "incident"
      ? `<select data-action="inc-state" data-id="${escapeHtml(r.id)}" ${canEditSpace() ? "" : "disabled"}>${["New", "In Progress", "On Hold", "Resolved"].map((s) => `<option ${r.rawState === s ? "selected" : ""}>${s}</option>`).join("")}</select>`
      : `<select data-action="task-state" data-id="${escapeHtml(r.id)}" ${canEditSpace() ? "" : "disabled"}>${STATES.map((s) => `<option ${r.state === s ? "selected" : ""}>${s}</option>`).join("")}</select>`}</td>
    <td>${escapeHtml(r.start)}</td>
    <td>${escapeHtml(r.end)}</td>
    <td>${escapeHtml(r.team)}</td>
  </tr>`).join("");
  return `<table class="table"><thead><tr><th>Type</th><th>Short description</th><th>Assigned to</th><th>State</th><th>Start</th><th>End</th><th>Team</th></tr></thead><tbody>${body}</tbody></table>`;
}

function kanbanState(row) {
  if (row.source === "incident") {
    if (row.rawState === "New") return "Open";
    if (row.rawState === "Resolved" || row.rawState === "Closed") return "Closed Complete";
    return "In Progress";
  }
  return row.state;
}

function viewKanban(rows) {
  return `<div class="kanban">${STATES.map((lane) => {
    const cards = rows.filter((r) => kanbanState(r) === lane).map((r) => `<article class="kcard">
      <h3><a class="rowlink" href="#/task/${escapeHtml(r.id)}">${escapeHtml(r.short)}</a></h3>
      <p>${escapeHtml(assigneeLabel(r.assignedTo))}${lockHtml(r)}</p>
      ${r.source === "board" ? `<p style="margin-top:8px"><select data-action="task-state" data-id="${escapeHtml(r.id)}" ${canEditSpace() ? "" : "disabled"}>${STATES.map((s) => `<option ${r.state === s ? "selected" : ""}>${s}</option>`).join("")}</select></p>` : `<p class="note">Connected incident · ${escapeHtml(r.rawState)}</p>`}
    </article>`).join("") || `<p class="note">No items</p>`;
    return `<section class="lane"><h2>${escapeHtml(lane)}</h2>${cards}</section>`;
  }).join("")}</div>`;
}

function viewGantt(rows) {
  const body = rows.map((r) => `<div class="gantt-row">
    <div class="gantt-label"><a class="rowlink" href="#/task/${escapeHtml(r.id)}">${escapeHtml(r.short)}</a></div>
    <div class="gantt-track"><div class="gantt-bar ${r.source === "incident" ? "inc" : ""} ${kanbanState(r) === "Closed Complete" ? "done" : ""}" style="${ganttStyle(r.start, r.end)}" title="${escapeHtml(r.start)} to ${escapeHtml(r.end)}"></div></div>
  </div>`).join("");
  return `<div class="gantt">
    <div class="gantt-row head"><div class="gantt-label">Item · ${escapeHtml(RANGE_START)} to ${escapeHtml(RANGE_END)}</div><div class="gantt-label">Schedule</div></div>
    ${body}
  </div>`;
}

function viewBoard() {
  if (!canOpenSpace()) return spaceDenied();
  if (state.boardView === "list") state.flags.sawList = true;
  if (state.boardView === "kanban") state.flags.sawKanban = true;
  if (state.boardView === "gantt") state.flags.sawGantt = true;
  save();
  const rows = boardRows();
  const view = state.boardView === "kanban" ? viewKanban(rows) : state.boardView === "gantt" ? viewGantt(rows) : viewList(rows);
  return `
    <div class="page-head">
      <div>
        <p class="kicker">Board</p>
        <h1>${escapeHtml(state.board.name)}</h1>
        <p class="lede">${escapeHtml(state.board.department)} · ${escapeHtml(state.board.goal)}${state.board.portfolio ? ` · ${escapeHtml(state.board.portfolio)}` : ""}</p>
      </div>
    </div>
    ${viewTabs()}
    <div class="form-actions" style="margin:0 0 12px">
      <button class="btn" type="button" data-action="connect" ${canEditSpace() ? "" : "disabled"}>${state.connectedIds.length ? "Refresh connected incidents" : "Connect Identity incidents"}</button>
      <a class="btn secondary" href="#/space">Share space</a>
    </div>
    ${view}
    <form class="form" data-form="board" style="margin-top:12px">
      <h2 style="margin-top:0;font-size:1rem">Board details</h2>
      <div class="form-grid">
        <div class="field"><label>Department</label><input value="${escapeHtml(state.board.department)}" disabled /></div>
        <div class="field"><label>Primary goal</label><input value="${escapeHtml(state.board.goal)}" disabled /></div>
        <div class="field wide"><label>Portfolio</label>
          <select name="portfolio" ${canEditSpace() ? "" : "disabled"}>
            <option value="">— None —</option>
            <option value="${escapeHtml(PLAN_NAME)}" ${state.board.portfolio === PLAN_NAME ? "selected" : ""}>${escapeHtml(PLAN_NAME)}</option>
          </select>
        </div>
      </div>
      <div class="form-actions">
        <button class="btn" type="submit" ${canEditSpace() ? "" : "disabled"}>Update board</button>
        <a class="btn secondary" href="#/planning">Open planning</a>
      </div>
    </form>
  `;
}

function viewTask(id) {
  if (!canOpenSpace()) return spaceDenied();
  const row = rowById(id);
  if (!row) return `<p>Item not found.</p>`;
  if (row.source === "incident") {
    const inc = incidentById(id);
    return `
      <div class="page-head"><div><p class="kicker">Connected incident</p><h1>${escapeHtml(inc.id)}</h1><p class="lede">${escapeHtml(inc.short)}</p></div></div>
      <form class="form" data-form="incident" data-id="${escapeHtml(inc.id)}">
        <div class="form-grid">
          <div class="field"><label>Priority</label><input value="${escapeHtml(inc.priority)}" disabled /></div>
          <div class="field"><label>Assignment group</label><input value="${escapeHtml(inc.assignmentGroup)}" disabled /></div>
          <div class="field"><label>Assigned to</label><input value="${escapeHtml(assigneeLabel(inc.assignedTo))}" disabled /></div>
          <div class="field"><label>State</label>
            <select name="state" ${canEditSpace() ? "" : "disabled"}>${["New", "In Progress", "On Hold", "Resolved"].map((s) => `<option ${inc.state === s ? "selected" : ""}>${s}</option>`).join("")}</select>
          </div>
        </div>
        <p class="note">This row is a view of the incident. Removing it from the board would leave the incident record in place. Updates here write back to the incident.</p>
        <div class="form-actions">
          <button class="btn" type="submit" ${canEditSpace() ? "" : "disabled"}>Update incident</button>
          <a class="btn secondary" href="#/board">Back to board</a>
        </div>
      </form>
    `;
  }
  const task = taskById(id);
  return `
    <div class="page-head"><div><p class="kicker">Board task</p><h1>${escapeHtml(task.id)}</h1><p class="lede">${escapeHtml(task.short)}</p></div></div>
    <form class="form" data-form="task" data-id="${escapeHtml(task.id)}">
      <div class="form-grid">
        <div class="field"><label>Assigned to</label><input value="${escapeHtml(assigneeLabel(task.assignedTo))}${hasLock(task) ? " · lock, no space access" : ""}" disabled /></div>
        <div class="field"><label>Team</label><input value="${escapeHtml(task.team)}" disabled /></div>
        <div class="field"><label>Start</label><input value="${escapeHtml(task.start)}" disabled /></div>
        <div class="field"><label>End</label><input value="${escapeHtml(task.end)}" disabled /></div>
        <div class="field"><label>State</label>
          <select name="state" ${canEditSpace() ? "" : "disabled"}>${STATES.map((s) => `<option ${task.state === s ? "selected" : ""}>${s}</option>`).join("")}</select>
        </div>
      </div>
      <div class="form-actions">
        <button class="btn" type="submit" ${canEditSpace() ? "" : "disabled"}>Update task</button>
        <a class="btn secondary" href="#/board">Back to board</a>
        ${hasLock(task) ? `<a class="btn secondary" href="#/space">Grant space access</a>` : ""}
      </div>
    </form>
  `;
}

function mentionHtml() {
  if (!state.doc.mentions.length) return `<p class="note">No live task mentions yet.</p>`;
  return state.doc.mentions.map((id) => {
    const task = taskById(id);
    if (!task) return `<span class="mention">Missing record ${escapeHtml(id)}</span>`;
    return `<a class="mention" href="#/task/${escapeHtml(task.id)}">${escapeHtml(task.id)} · ${escapeHtml(task.short)} · ${escapeHtml(task.state)}</a>`;
  }).join("");
}

function viewDoc() {
  if (!canOpenSpace()) return spaceDenied();
  return `
    <div class="page-head">
      <div>
        <p class="kicker">Doc</p>
        <h1>${escapeHtml(state.doc.name)}</h1>
        <p class="lede">${escapeHtml(state.doc.page)}. A mention reads the live board task. Change the task state, then return here.</p>
      </div>
    </div>
    <form class="form" data-form="doc">
      <div class="field wide"><label>Page body</label><textarea name="body" ${canEditSpace() ? "" : "disabled"}>${escapeHtml(state.doc.body)}</textarea></div>
      <h2 style="margin:16px 0 8px;font-size:1rem">Live mentions</h2>
      <div>${mentionHtml()}</div>
      <div class="form-grid" style="margin-top:12px">
        <div class="field wide"><label>Mention a board task</label>
          <select name="mention" ${canEditSpace() ? "" : "disabled"}>
            <option value="">— Select a task —</option>
            ${state.tasks.map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.id)} · ${escapeHtml(t.short)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="form-actions">
        <button class="btn" type="submit" name="action" value="save" ${canEditSpace() ? "" : "disabled"}>Save doc</button>
        <button class="btn" type="submit" name="action" value="mention" ${canEditSpace() ? "" : "disabled"}>Insert mention</button>
      </div>
    </form>
  `;
}

function viewIncidents() {
  const rows = state.incidents.map((r) => `<tr>
    <td>${escapeHtml(r.id)}</td>
    <td>${escapeHtml(r.short)}</td>
    <td>${escapeHtml(r.priority)}</td>
    <td>${escapeHtml(r.state)}</td>
    <td>${escapeHtml(r.assignmentGroup)}</td>
    <td>${state.connectedIds.includes(r.id) ? "On board" : "Not connected"}</td>
  </tr>`).join("");
  return `<div class="page-head"><div><p class="kicker">Incident</p><h1>Identity incidents</h1>
    <p class="lede">These records compete with enrollment work. Connect them from the board so the same people can see both queues.</p></div></div>
    <table class="table"><thead><tr><th>Number</th><th>Short description</th><th>Priority</th><th>State</th><th>Assignment group</th><th>Board</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function viewPlanning() {
  state.flags.openedPlan = true;
  save();
  const linked = state.board.portfolio === PLAN_NAME;
  return `
    <div class="page-head">
      <div>
        <p class="kicker">Planning</p>
        <h1>${escapeHtml(PLAN_NAME)}</h1>
        <p class="lede">Portfolio plan for field identity work. A collaborative board appears here after it is linked as a planning item.</p>
      </div>
    </div>
    ${linked ? `<article class="plan-item">
      <p class="kicker">Planning item · Board</p>
      <h2 style="margin:0 0 6px;font-size:1.1rem">${escapeHtml(state.board.name)}</h2>
      <p class="lede">${escapeHtml(state.board.goal)}</p>
      <p><strong>${percentComplete()}%</strong> complete · ${state.tasks.filter((t) => t.state === "Closed Complete").length} of ${state.tasks.length} tasks Closed Complete</p>
      <p><a href="#/board">Open Enrollment work</a></p>
    </article>` : `<div class="card"><p class="lede">No planning items yet. Open Enrollment work, set Portfolio to ${escapeHtml(PLAN_NAME)}, and update the board.</p></div>`}
  `;
}

function viewAdmin() {
  return `
    <div class="page-head">
      <div>
        <p class="kicker">Admin notes</p>
        <h1>What an administrator sets before teams start</h1>
        <p class="lede">These are the setup choices behind this lab. The write-up covers the same four items in more detail.</p>
      </div>
    </div>
    <dl class="card">
      <p><strong>Group roles.</strong> Give the collaborative-work user role to the Identity group, then confirm a member can open the workspace.</p>
      <p><strong>Request access.</strong> Turn on the request-access property so a person without the role can ask from the workspace. Route that event to a catalog request when the grant needs an approval trail.</p>
      <p><strong>Docs mentions.</strong> By default a Doc can mention board tasks. Add Incident and other tables when writers need those records in the same page.</p>
      <p><strong>Planning.</strong> Allow the board as a planning item on the lens, put Portfolio on the board form, then link Enrollment work to Field identity 2027.</p>
    </dl>
    <p><a href="../cwmlab.html">Read the CWMLab write-up</a></p>
  `;
}

function gradeBoard() {
  const checks = [
    { ok: state.flags.sawList, text: "Opened Enrollment work in List" },
    { ok: state.flags.sawKanban, text: "Opened Enrollment work in Kanban" },
    { ok: state.flags.sawGantt, text: "Opened Enrollment work in Gantt" },
    { ok: state.flags.movedTask, text: "Moved one board task to a new state" },
  ];
  return { pass: checks.every((c) => c.ok), checks };
}

function gradeAccess() {
  const nina = memberOf("nina.calder");
  const task = taskById("TSK0104");
  const checks = [
    { ok: Boolean(nina), text: "Nina Calder is a member of the space" },
    { ok: nina?.role === "Editor" || nina?.role === "Owner", text: "Nina Calder has Editor or Owner access" },
    { ok: task && !hasLock(task), text: "The lock is gone on Train Juneau night shift" },
    { ok: state.flags.grantedNina, text: "Access was granted from Share" },
  ];
  return { pass: checks.every((c) => c.ok), checks };
}

function gradeCollab() {
  const script = taskById("TSK0102");
  const checks = [
    { ok: script?.state === "Closed Complete", text: "Draft field-office enrollment script is Closed Complete" },
    { ok: state.flags.sawCloseNotice && state.notifications.some((n) => n.taskId === "TSK0102"), text: "Owner notice fired for that close" },
    { ok: state.doc.mentions.length > 0, text: "Enrollment notes mentions a live board task" },
    { ok: state.flags.mentionedTask, text: "The mention was inserted from the Doc" },
  ];
  return { pass: checks.every((c) => c.ok), checks };
}

function gradePlan() {
  const checks = [
    { ok: state.connectedIds.length === 3 && state.flags.connectedIncidents, text: "The three Identity incidents are on the board" },
    { ok: state.flags.updatedConnected, text: "Updated one connected incident from the board" },
    { ok: state.board.portfolio === PLAN_NAME && state.flags.linkedPlan, text: "Enrollment work is linked to Field identity 2027" },
    { ok: state.flags.openedPlan, text: "Opened the planning item" },
  ];
  return { pass: checks.every((c) => c.ok), checks };
}

const GRADERS = { board: gradeBoard, access: gradeAccess, collab: gradeCollab, plan: gradePlan };

function applyGrade(id) {
  const result = GRADERS[id]();
  state.grades[id] = result;
  save();
  return result;
}

function render() {
  const { page, id } = route();
  let inner = "";
  if (page === "home") inner = viewHome();
  else if (page === "space") inner = viewSpace();
  else if (page === "board") inner = viewBoard();
  else if (page === "task") inner = viewTask(id);
  else if (page === "doc") inner = viewDoc();
  else if (page === "incidents") inner = viewIncidents();
  else if (page === "planning") inner = viewPlanning();
  else if (page === "admin") inner = viewAdmin();
  else inner = viewHome();

  const gradeId = page === "board" || page === "task" ? (page === "task" && String(id || "").startsWith("INC") ? "plan" : "board")
    : page === "space" ? "access"
    : page === "doc" ? "collab"
    : page === "planning" || page === "incidents" ? "plan"
    : null;
  if (gradeId && state.grades[gradeId]) {
    const g = state.grades[gradeId];
    inner += `<div class="card" style="margin-top:12px"><strong>${g.pass ? "Scenario passed" : "Scenario needs work"}</strong>
      <ul class="checks">${g.checks.map((c) => `<li class="${c.ok ? "ok" : "bad"}">${escapeHtml(c.text)}</li>`).join("")}</ul></div>`;
  }

  document.getElementById("app").innerHTML = shell(inner, page);
}

function onClick(e) {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.getAttribute("data-action");
  if (action === "reset") {
    if (!confirm("Reset CWMLab to the starting records?")) return;
    state = seedState();
    save();
    toast("Lab reset");
    go("#/home");
    return;
  }
  if (action === "view") {
    state.boardView = btn.getAttribute("data-view");
    save();
    render();
    return;
  }
  if (action === "connect") {
    if (!canEditSpace()) {
      toast("This user cannot edit the board");
      return;
    }
    state.connectedIds = state.incidents.map((r) => r.id);
    state.flags.connectedIncidents = true;
    save();
    toast("Connected three Identity incidents");
  }
}

function onChange(e) {
  const sel = e.target.closest("[data-action='impersonate']");
  if (sel) {
    state.impersonateId = sel.value;
    save();
    const user = currentUser();
    toast(user.id === "admin" ? "Returned to lab operator" : `Impersonating ${user.name}`);
    return;
  }
  const taskSel = e.target.closest("[data-action='task-state']");
  if (taskSel) {
    setTaskState(taskSel.getAttribute("data-id"), taskSel.value);
    toast(`Updated ${taskSel.getAttribute("data-id")}`);
    return;
  }
  const incSel = e.target.closest("[data-action='inc-state']");
  if (incSel) {
    setIncidentState(incSel.getAttribute("data-id"), incSel.value);
    toast(`Updated ${incSel.getAttribute("data-id")}`);
  }
}

function onSubmit(e) {
  const form = e.target.closest("form[data-form]");
  if (!form) return;
  e.preventDefault();
  const kind = form.getAttribute("data-form");
  const submitter = e.submitter;
  const action = submitter?.value || "";
  if (kind === "share") {
    if (!canEditSpace()) {
      toast("This user cannot share the space");
      return;
    }
    const userId = form.userId.value;
    const role = form.role.value;
    const existing = memberOf(userId);
    if (existing) existing.role = role;
    else state.members.push({ userId, role });
    if (userId === "nina.calder") state.flags.grantedNina = true;
    save();
    toast(`Granted ${role} to ${assigneeLabel(userId)}`);
    return;
  }
  if (kind === "task") {
    setTaskState(form.getAttribute("data-id"), form.state.value);
    toast(`Updated ${form.getAttribute("data-id")}`);
    return;
  }
  if (kind === "incident") {
    setIncidentState(form.getAttribute("data-id"), form.state.value);
    toast(`Updated ${form.getAttribute("data-id")}`);
    return;
  }
  if (kind === "board") {
    if (!canEditSpace()) {
      toast("This user cannot edit the board");
      return;
    }
    state.board.portfolio = form.portfolio.value;
    if (state.board.portfolio === PLAN_NAME) state.flags.linkedPlan = true;
    save();
    toast(state.board.portfolio ? `Linked board to ${state.board.portfolio}` : "Cleared portfolio");
    return;
  }
  if (kind === "doc") {
    if (!canEditSpace()) {
      toast("This user cannot edit the Doc");
      return;
    }
    state.doc.body = form.body.value;
    if (action === "mention") {
      const id = form.mention.value;
      if (!id) {
        toast("Select a board task to mention");
        save();
        return;
      }
      if (!state.doc.mentions.includes(id)) state.doc.mentions.push(id);
      state.flags.mentionedTask = true;
      save();
      toast("Inserted a live task mention");
      return;
    }
    save();
    toast("Saved Enrollment notes");
    return;
  }
  if (kind === "grade-all") {
    SCENARIOS.forEach((s) => applyGrade(s.id));
    const passed = SCENARIOS.filter((s) => state.grades[s.id]?.pass).length;
    toast(`${passed} / 4 passed`);
  }
}

document.addEventListener("click", onClick);
document.addEventListener("change", onChange);
document.addEventListener("submit", onSubmit);
window.addEventListener("hashchange", render);
if (!location.hash) location.hash = "#/home";
render();
