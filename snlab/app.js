import {
  KEY,
  GROUPS,
  USERS,
  ACL_ROLE_CHOICES,
  IDENTITY_SCOPES,
  SCENARIOS,
  seedState,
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

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.incidents?.length && parsed.acl && parsed.identity) return parsed;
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
  return USERS.find((u) => u.id === state.impersonateId) || USERS[0];
}

function hasRole(role) {
  const roles = currentUser().roles;
  if (roles.includes("admin")) return true;
  if (role === "itil_user" && (roles.includes("itil") || roles.includes("itil_user"))) return true;
  return roles.includes(role);
}

function canReadSir() {
  if (hasRole("admin") || currentUser().roles.includes("sn_si.analyst")) return true;
  if (!state.acl.active) return false;
  return hasRole(state.acl.requiredRole);
}

function incidentById(id) {
  return state.incidents.find((r) => r.id === id);
}
function problemById(id) {
  return state.problems.find((r) => r.id === id);
}
function changeById(id) {
  return state.changes.find((r) => r.id === id);
}
function sirById(id) {
  return state.securityIncidents.find((r) => r.id === id);
}
function vulById(id) {
  return state.vulnerabilities.find((r) => r.id === id);
}

function slaInfo(inc) {
  const elapsed = inc.openedAgoMin + Math.floor((Date.now() - state.startedAt) / 60000);
  const left = inc.slaMinutes - elapsed;
  const cls = left <= 0 ? "bad" : left < 60 ? "warn" : "ok";
  const label = left <= 0 ? "SLA breached" : `${left} min left`;
  return { left, cls, label, elapsed };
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

function shell(inner, page) {
  const user = currentUser();
  const impersonating = user.id !== "admin";
  const passed = SCENARIOS.filter((s) => state.grades[s.id]?.pass).length;
  return `
    <header class="top">
      <a class="logo" href="#/home"><span class="logo-mark">SN</span> SNLab</a>
      <span class="instance">cloud-dimensions.lab · simulated workspace</span>
      <span class="grow"></span>
      <label>Impersonate
        <select data-action="impersonate">
          ${USERS.map((u) => `<option value="${escapeHtml(u.id)}" ${u.id === user.id ? "selected" : ""}>${escapeHtml(u.name)} · ${escapeHtml(u.roles.join(", "))}</option>`).join("")}
        </select>
      </label>
      <a href="../snlab.html">Write-up</a>
      <a href="../index.html">Portfolio</a>
      <button type="button" data-action="reset">Reset lab</button>
    </header>
    ${impersonating ? `<div class="banner">Impersonating ${escapeHtml(user.name)} (${escapeHtml(user.roles.join(", "))}). Records follow the simulated ACL. End impersonation to return to the lab operator.</div>` : ""}
    <div class="shell">
      <nav class="side">
        <div class="nav-label">Workspace</div>
        <a class="${navClass("home", page)}" href="#/home">Home</a>
        <a class="${navClass("incident", page) || navClass("incidents", page)}" href="#/incidents">Incidents</a>
        <a class="${navClass("problem", page) || navClass("problems", page)}" href="#/problems">Problems</a>
        <a class="${navClass("change", page) || navClass("changes", page)}" href="#/changes">Changes</a>
        <div class="nav-label">SecOps</div>
        <a class="${navClass("sir", page) || navClass("sirs", page)}" href="#/sirs">Security incidents</a>
        <a class="${navClass("vuln", page) || navClass("vulns", page)}" href="#/vulns">Vulnerabilities</a>
        <a class="${navClass("cmdb", page)}" href="#/cmdb">CMDB</a>
        <div class="nav-label">Platform</div>
        <a class="${navClass("acl", page)}" href="#/acl">Access control</a>
        <a class="${navClass("identity", page)}" href="#/identity">Machine identities</a>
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

function viewHome() {
  const p2 = incidentById("INC0010412");
  const sla = slaInfo(p2);
  return `
    <div class="page-head">
      <div>
        <p class="kicker">Service Operations Workspace</p>
        <h1>Cloud Dimensions operations</h1>
        <p class="lede">Work the four scenarios in the right rail. Open the record, make the change a fulfiller would make, then Grade all.</p>
      </div>
    </div>
    <div class="kpis">
      <div class="card kpi"><b>1</b><span>Open P2 incident</span></div>
      <div class="card kpi"><b class="sla ${sla.cls}">${escapeHtml(sla.label)}</b><span>INC0010412 SLA</span></div>
      <div class="card kpi"><b>${canReadSir() ? state.securityIncidents.length : 0}</b><span>Security incidents you can read</span></div>
      <div class="card kpi"><b>${state.identity.expiresInDays}d</b><span>svc_tenable_sync expiry</span></div>
    </div>
    <div class="home-cards">
      ${SCENARIOS.map((s) => `<a href="${s.href}"><div class="kicker">${escapeHtml(s.module)}</div><h2>${escapeHtml(s.title)}</h2><p class="note">${escapeHtml(s.task)}</p></a>`).join("")}
    </div>
  `;
}

function listTable(headers, rows) {
  return `<table class="table"><thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>`;
}

function rowLink(href, text) {
  return `<a class="rowlink" href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
}

function syncIncidentForm(form) {
  const r = incidentById(form.getAttribute("data-id"));
  if (!r) return;
  r.state = form.state.value;
  r.assignmentGroup = form.assignmentGroup.value;
  r.problemId = form.problemId.value;
  r.workNotes = form.workNotes.value;
  r.resolution = form.resolution.value;
  save();
}

function viewIncidents() {
  const rows = state.incidents.map((r) => {
    const sla = slaInfo(r);
    return `<tr>
      <td>${rowLink(`#/incident/${r.id}`, r.id)}</td>
      <td>${rowLink(`#/incident/${r.id}`, r.short)}</td>
      <td><span class="pill ${r.priority.startsWith("2") ? "p2" : ""}">${escapeHtml(r.priority)}</span></td>
      <td>${escapeHtml(r.state)}</td>
      <td>${escapeHtml(r.assignmentGroup)}</td>
      <td class="sla ${sla.cls}">${escapeHtml(sla.label)}</td>
    </tr>`;
  }).join("");
  return `<div class="page-head"><div><p class="kicker">ITSM</p><h1>Incidents</h1></div></div>
    ${listTable(["Number", "Short description", "Priority", "State", "Assignment group", "SLA"], rows)}`;
}

function viewIncident(id) {
  const r = incidentById(id);
  if (!r) return `<p>Incident not found.</p>`;
  const sla = slaInfo(r);
  const problems = state.problems.map((p) => `<option value="${escapeHtml(p.id)}" ${r.problemId === p.id ? "selected" : ""}>${escapeHtml(p.id)} · ${escapeHtml(p.short)}</option>`).join("");
  return `
    <div class="page-head">
      <div>
        <p class="kicker">Incident</p>
        <h1>${escapeHtml(r.id)}</h1>
        <p class="lede">${escapeHtml(r.short)}</p>
      </div>
      <div class="sla ${sla.cls}">${escapeHtml(sla.label)}</div>
    </div>
    <form class="form" data-form="incident" data-id="${escapeHtml(r.id)}">
      <div class="form-grid">
        <div class="field"><label>Caller</label><input value="${escapeHtml(r.caller)}" disabled /></div>
        <div class="field"><label>Configuration item</label><input value="${escapeHtml(r.ci)}" disabled /></div>
        <div class="field"><label>Priority</label><input value="${escapeHtml(r.priority)}" disabled /></div>
        <div class="field"><label>State</label>
          <select name="state">${["New", "In Progress", "On Hold", "Resolved", "Closed"].map((s) => `<option ${r.state === s ? "selected" : ""}>${s}</option>`).join("")}</select>
        </div>
        <div class="field"><label>Assignment group</label>
          <select name="assignmentGroup">${GROUPS.map((g) => `<option ${r.assignmentGroup === g ? "selected" : ""}>${escapeHtml(g)}</option>`).join("")}</select>
        </div>
        <div class="field"><label>Problem</label>
          <select name="problemId"><option value="">— None —</option>${problems}</select>
        </div>
        <div class="field wide"><label>Description</label><textarea disabled>${escapeHtml(r.description)}</textarea></div>
        <div class="field wide"><label>Work notes</label><textarea name="workNotes">${escapeHtml(r.workNotes)}</textarea></div>
        <div class="field wide"><label>Resolution notes</label><textarea name="resolution">${escapeHtml(r.resolution)}</textarea></div>
      </div>
      <div class="form-actions">
        <button class="btn" type="submit">Update</button>
        <button class="btn secondary" type="submit" name="grade" value="itsm">Grade ITSM scenario</button>
        <a class="btn secondary" href="#/incidents">Back to list</a>
      </div>
    </form>
  `;
}

function viewProblems() {
  const rows = state.problems.map((r) => `<tr>
    <td>${rowLink(`#/problem/${r.id}`, r.id)}</td><td>${rowLink(`#/problem/${r.id}`, r.short)}</td><td>${escapeHtml(r.state)}</td><td>${escapeHtml(r.ci)}</td>
  </tr>`).join("");
  return `<div class="page-head"><div><p class="kicker">ITSM</p><h1>Problems</h1></div></div>
    ${listTable(["Number", "Short description", "State", "CI"], rows)}`;
}

function viewProblem(id) {
  const r = problemById(id);
  if (!r) return `<p>Problem not found.</p>`;
  return `
    <div class="page-head"><div><p class="kicker">Problem</p><h1>${escapeHtml(r.id)}</h1><p class="lede">${escapeHtml(r.short)}</p></div></div>
    <div class="form">
      <div class="form-grid">
        <div class="field"><label>State</label><input value="${escapeHtml(r.state)}" disabled /></div>
        <div class="field"><label>Configuration item</label><input value="${escapeHtml(r.ci)}" disabled /></div>
        <div class="field wide"><label>Workaround</label><textarea disabled>${escapeHtml(r.workaround)}</textarea></div>
      </div>
      <div class="form-actions"><a class="btn secondary" href="#/problems">Back to list</a></div>
    </div>
  `;
}

function viewChanges() {
  const rows = state.changes.map((r) => `<tr>
    <td>${rowLink(`#/change/${r.id}`, r.id)}</td><td>${rowLink(`#/change/${r.id}`, r.short)}</td><td>${escapeHtml(r.type)}</td><td>${escapeHtml(r.state)}</td><td>${escapeHtml(r.assignmentGroup)}</td>
  </tr>`).join("");
  return `<div class="page-head"><div><p class="kicker">ITSM</p><h1>Changes</h1></div></div>
    ${listTable(["Number", "Short description", "Type", "State", "Assignment group"], rows)}`;
}

function viewChange(id) {
  const r = changeById(id);
  if (!r) return `<p>Change not found.</p>`;
  return `
    <div class="page-head"><div><p class="kicker">Change</p><h1>${escapeHtml(r.id)}</h1><p class="lede">${escapeHtml(r.short)}</p></div></div>
    <div class="form">
      <div class="form-grid">
        <div class="field"><label>Type</label><input value="${escapeHtml(r.type)}" disabled /></div>
        <div class="field"><label>State</label><input value="${escapeHtml(r.state)}" disabled /></div>
        <div class="field"><label>Assignment group</label><input value="${escapeHtml(r.assignmentGroup)}" disabled /></div>
        <div class="field"><label>Configuration item</label><input value="${escapeHtml(r.ci)}" disabled /></div>
        <div class="field"><label>Vulnerability</label><input value="${escapeHtml(r.vulId || "—")}" disabled /></div>
        <div class="field wide"><label>Notes</label><textarea disabled>${escapeHtml(r.notes)}</textarea></div>
      </div>
      <div class="form-actions"><a class="btn secondary" href="#/changes">Back to list</a></div>
    </div>
  `;
}

function viewSirs() {
  if (state.impersonateId === "maya.ortiz" && canReadSir()) state.flags.sawMayaSir = true;
  if (state.impersonateId === "sam.reed" && canReadSir()) state.flags.sawSamSir = true;
  if (state.impersonateId === "maya.ortiz" && !canReadSir() && state.acl.requiredRole === "sn_si.analyst") {
    state.flags.retestedMayaDenied = true;
  }
  save();
  if (!canReadSir()) {
    return `<div class="page-head"><div><p class="kicker">Security Incident Response</p><h1>Security incidents</h1></div></div>
      <div class="denied">Read denied on sn_si_incident. The ACL requires role <strong>${escapeHtml(state.acl.requiredRole)}</strong>. ${escapeHtml(currentUser().name)} does not have that role.</div>`;
  }
  const rows = state.securityIncidents.map((r) => `<tr>
    <td>${rowLink(`#/sir/${r.id}`, r.id)}</td><td>${rowLink(`#/sir/${r.id}`, r.short)}</td><td>${escapeHtml(r.severity)}</td><td>${escapeHtml(r.state)}</td>
  </tr>`).join("");
  return `<div class="page-head"><div><p class="kicker">Security Incident Response</p><h1>Security incidents</h1>
    <p class="lede">Table sn_si_incident. Visible because the current user meets the read ACL.</p></div></div>
    ${listTable(["Number", "Short description", "Severity", "State"], rows)}`;
}

function viewSir(id) {
  if (!canReadSir()) return viewSirs();
  const r = sirById(id);
  if (!r) return `<p>Security incident not found.</p>`;
  return `
    <div class="page-head"><div><p class="kicker">Security incident</p><h1>${escapeHtml(r.id)}</h1><p class="lede">${escapeHtml(r.short)}</p></div></div>
    <div class="form">
      <div class="form-grid">
        <div class="field"><label>Severity</label><input value="${escapeHtml(r.severity)}" disabled /></div>
        <div class="field"><label>State</label><input value="${escapeHtml(r.state)}" disabled /></div>
        <div class="field"><label>Assignment group</label><input value="${escapeHtml(r.assignmentGroup)}" disabled /></div>
        <div class="field"><label>Configuration item</label><input value="${escapeHtml(r.ci)}" disabled /></div>
      </div>
      <div class="form-actions"><a class="btn secondary" href="#/sirs">Back to list</a></div>
    </div>
  `;
}

function viewVulns() {
  const rows = state.vulnerabilities.map((r) => `<tr>
    <td>${rowLink(`#/vuln/${r.id}`, r.id)}</td><td>${rowLink(`#/vuln/${r.id}`, r.short)}</td>
    <td><span class="pill ${r.severity === "Critical" ? "crit" : ""}">${escapeHtml(r.severity)}</span></td>
    <td>${escapeHtml(r.state)}</td><td>${escapeHtml(r.source)}</td>
  </tr>`).join("");
  return `<div class="page-head"><div><p class="kicker">Vulnerability Response</p><h1>Vulnerable items</h1></div></div>
    ${listTable(["Number", "Short description", "Severity", "State", "Source"], rows)}`;
}

function viewVuln(id) {
  const r = vulById(id);
  if (!r) return `<p>Vulnerability not found.</p>`;
  const ciRows = r.cis.map((cid) => {
    const ci = state.cis.find((c) => c.id === cid);
    return `<tr><td>${escapeHtml(cid)}</td><td>${escapeHtml(ci?.className || "")}</td><td>${escapeHtml(ci?.enclave || "")}</td></tr>`;
  }).join("");
  return `
    <div class="page-head"><div><p class="kicker">Vulnerability</p><h1>${escapeHtml(r.id)}</h1><p class="lede">${escapeHtml(r.short)}</p></div></div>
    <form class="form" data-form="vuln" data-id="${escapeHtml(r.id)}">
      <div class="form-grid">
        <div class="field"><label>Source</label><input value="${escapeHtml(r.source)}" disabled /></div>
        <div class="field"><label>Severity</label><input value="${escapeHtml(r.severity)}" disabled /></div>
        <div class="field"><label>CVE</label><input value="${escapeHtml(r.cve)}" disabled /></div>
        <div class="field"><label>IAVA</label><input value="${escapeHtml(r.iava || "—")}" disabled /></div>
        <div class="field"><label>State</label><input value="${escapeHtml(r.state)}" disabled /></div>
        <div class="field"><label>CI group</label><input value="${escapeHtml(r.ciGroup || "Not grouped")}" disabled /></div>
        <div class="field"><label>Change</label><input value="${escapeHtml(r.changeId || "None")}" disabled /></div>
      </div>
      <h2 style="margin:16px 0 8px;font-size:1rem">Affected configuration items</h2>
      ${listTable(["CI", "Class", "Enclave"], ciRows)}
      <div class="form-actions">
        ${r.id === "VUL0008812" ? `<button class="btn" type="submit" name="action" value="group-cis">Group vulnerable CIs</button>
        <button class="btn" type="submit" name="action" value="create-change">Create standard change</button>
        <button class="btn secondary" type="submit" name="action" value="grade-secops">Grade SecOps scenario</button>` : ""}
        <a class="btn secondary" href="#/vulns">Back to list</a>
      </div>
    </form>
  `;
}

function viewCmdb() {
  const rows = state.cis.map((r) => `<tr>
    <td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.className)}</td><td>${escapeHtml(r.env)}</td><td>${escapeHtml(r.enclave)}</td>
  </tr>`).join("");
  return `<div class="page-head"><div><p class="kicker">CMDB</p><h1>Configuration items</h1>
    <p class="lede">Classified enclave servers stay in the classified row. Patch work on those CIs goes through change.</p></div></div>
    ${listTable(["Name", "Class", "Environment", "Enclave"], rows)}`;
}

function viewAcl() {
  state.flags.openedAcl = true;
  save();
  const a = state.acl;
  return `
    <div class="page-head"><div><p class="kicker">SNAF · Access control</p><h1>ACL rule</h1>
      <p class="lede">Simulated read ACL on sn_si_incident. Restrict it so only a Security Incident analyst can open those records.</p></div></div>
    <form class="form" data-form="acl">
      <div class="form-grid">
        <div class="field"><label>Table</label><input value="${escapeHtml(a.table)}" disabled /></div>
        <div class="field"><label>Operation</label><input value="${escapeHtml(a.operation)}" disabled /></div>
        <div class="field"><label>Requires role</label>
          <select name="requiredRole">${ACL_ROLE_CHOICES.map((c) => `<option value="${escapeHtml(c.id)}" ${a.requiredRole === c.id ? "selected" : ""}>${escapeHtml(c.label)}</option>`).join("")}</select>
        </div>
        <div class="field"><label>Active</label>
          <select name="active"><option value="true" ${a.active ? "selected" : ""}>true</option><option value="false" ${!a.active ? "selected" : ""}>false</option></select>
        </div>
      </div>
      <p class="note">Current evaluation: ${escapeHtml(currentUser().name)} ${canReadSir() ? "can" : "cannot"} read sn_si_incident.</p>
      <div class="form-actions">
        <button class="btn" type="submit" name="action" value="save">Update ACL</button>
        <button class="btn secondary" type="submit" name="action" value="grade">Grade SNAF scenario</button>
        <a class="btn secondary" href="#/sirs">Open security incidents</a>
      </div>
    </form>
  `;
}

function viewIdentity() {
  const idn = state.identity;
  return `
    <div class="page-head"><div><p class="kicker">Platform Security &amp; Identity</p><h1>${escapeHtml(idn.id)}</h1>
      <p class="lede">Integration account for Tenable / ACAS sync. It expires in ${idn.expiresInDays} days.</p></div></div>
    <form class="form" data-form="identity">
      <div class="form-grid">
        <div class="field"><label>Type</label><input value="${escapeHtml(idn.type)}" disabled /></div>
        <div class="field"><label>Owner</label><input value="${escapeHtml(idn.owner)}" disabled /></div>
        <div class="field"><label>Token</label><input value="${escapeHtml(idn.tokenId)}${idn.tokenRotated ? " · rotated" : " · original"}" disabled /></div>
        <div class="field"><label>Log Export Service</label><input value="${idn.lesActive ? "Active · last export " + idn.lastExport : "Inactive"}" disabled /></div>
        <div class="field wide"><label>Roles / scope</label>
          <div>${IDENTITY_SCOPES.map((s) => `<label style="display:flex;gap:8px;align-items:center;margin:4px 0;text-transform:none;font-weight:500;color:var(--ink)">
            <input type="checkbox" name="role" value="${escapeHtml(s.id)}" ${idn.roles.includes(s.id) ? "checked" : ""} /> ${escapeHtml(s.label)}${s.least ? " · least privilege" : ""}
          </label>`).join("")}</div>
        </div>
      </div>
      <div class="form-actions">
        <button class="btn" type="submit" name="action" value="save">Save scope</button>
        <button class="btn" type="submit" name="action" value="rotate">Rotate token</button>
        <button class="btn" type="submit" name="action" value="les">Verify Log Export Service</button>
        <button class="btn secondary" type="submit" name="action" value="grade">Grade identity scenario</button>
      </div>
    </form>
  `;
}

function gradeItsm() {
  const r = incidentById("INC0010412");
  const sla = slaInfo(r);
  const checks = [
    { ok: r.assignmentGroup === "Tier 2 Identity & Access", text: "Assignment group is Tier 2 Identity & Access" },
    { ok: r.problemId === "PRB0040019", text: "Linked to Known Error PRB0040019" },
    { ok: (r.workNotes || "").trim().length >= 40, text: "Work notes are at least 40 characters" },
    { ok: (r.resolution || "").trim().length >= 40, text: "Resolution notes are at least 40 characters" },
    { ok: r.state === "Resolved" || r.state === "Closed", text: "Incident is Resolved or Closed" },
    { ok: sla.left > 0, text: "SLA has not breached" },
  ];
  return { pass: checks.every((c) => c.ok), checks };
}

function gradeRbac() {
  const checks = [
    { ok: state.flags.openedAcl, text: "Opened the sn_si_incident ACL" },
    { ok: state.flags.sawMayaSir, text: "Impersonated Maya Ortiz and confirmed she could read Security Incidents under the open ACL" },
    { ok: state.flags.sawSamSir, text: "Impersonated Sam Reed and confirmed sn_si.analyst can read Security Incidents" },
    { ok: state.acl.requiredRole === "sn_si.analyst" && state.acl.active, text: "ACL read requires sn_si.analyst" },
    { ok: state.flags.retestedMayaDenied, text: "Re-tested Maya Ortiz and confirmed she can no longer read Security Incidents" },
  ];
  return { pass: checks.every((c) => c.ok), checks };
}

function gradeSecops() {
  const v = vulById("VUL0008812");
  const chg = changeById("CHG0030115");
  const checks = [
    { ok: v.ciGroup === "enclave-openssl", text: "Grouped the classified enclave CIs" },
    { ok: Boolean(chg), text: "Created Standard Change CHG0030115" },
    { ok: chg?.type === "Standard", text: "Change type is Standard" },
    { ok: chg?.vulId === "VUL0008812", text: "Change is linked to VUL0008812" },
    { ok: v.changeId === "CHG0030115", text: "Vulnerable item points at the change" },
  ];
  return { pass: checks.every((c) => c.ok), checks };
}

function gradeIdentity() {
  const idn = state.identity;
  const roles = [...idn.roles].sort().join(",");
  const checks = [
    { ok: !idn.roles.includes("admin") && !idn.roles.includes("itil"), text: "Removed admin and ITIL from the machine identity" },
    { ok: roles === "cmdb_read,sn_vul.import", text: "Scope is sn_vul.import and cmdb_read only" },
    { ok: idn.tokenRotated, text: "Rotated the integration token" },
    { ok: idn.lesActive && state.flags.verifiedLes, text: "Log Export Service telemetry is active" },
  ];
  return { pass: checks.every((c) => c.ok), checks };
}

const GRADERS = { itsm: gradeItsm, rbac: gradeRbac, secops: gradeSecops, identity: gradeIdentity };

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
  else if (page === "incidents") inner = viewIncidents();
  else if (page === "incident") inner = viewIncident(id);
  else if (page === "problems") inner = viewProblems();
  else if (page === "problem") inner = viewProblem(id);
  else if (page === "changes") inner = viewChanges();
  else if (page === "change") inner = viewChange(id);
  else if (page === "sirs") inner = viewSirs();
  else if (page === "sir") inner = viewSir(id);
  else if (page === "vulns") inner = viewVulns();
  else if (page === "vuln") inner = viewVuln(id);
  else if (page === "cmdb") inner = viewCmdb();
  else if (page === "acl") inner = viewAcl();
  else if (page === "identity") inner = viewIdentity();
  else inner = viewHome();

  const gradeId = page === "incident" && id === "INC0010412" ? "itsm"
    : page === "acl" || page === "sirs" ? "rbac"
    : page === "vuln" && id === "VUL0008812" ? "secops"
    : page === "identity" ? "identity"
    : null;
  if (gradeId && state.grades[gradeId]) {
    const g = state.grades[gradeId];
    inner += `<div class="card" style="margin-top:12px"><strong>${g.pass ? "Scenario passed" : "Scenario needs work"}</strong>
      <ul class="checks">${g.checks.map((c) => `<li class="${c.ok ? "ok" : "bad"}">${escapeHtml(c.text)}</li>`).join("")}</ul></div>`;
  }

  document.getElementById("app").innerHTML = shell(inner, page);
}

function groupCis() {
  const v = vulById("VUL0008812");
  v.ciGroup = "enclave-openssl";
  v.state = "In Review";
  state.flags.groupedCis = true;
  save();
  toast("Grouped ws-enclave-01, 02, and 03");
}

function createChange() {
  const v = vulById("VUL0008812");
  if (v.ciGroup !== "enclave-openssl") {
    toast("Group the vulnerable CIs first");
    return;
  }
  if (!changeById("CHG0030115")) {
    state.changes.unshift({
      id: "CHG0030115",
      short: "Standard patch: OpenSSL IAVA on classified enclave Windows Servers",
      type: "Standard",
      state: "New",
      assignmentGroup: "Vulnerability Response",
      ci: "ws-enclave-01",
      vulId: "VUL0008812",
      notes: "Deploy the approved OpenSSL package to ws-enclave-01, ws-enclave-02, and ws-enclave-03. Classified enclave. Standard change, no CAB wait.",
    });
  }
  v.changeId = "CHG0030115";
  v.state = "Fix in Progress";
  state.flags.createdChange = true;
  save();
  toast("Opened CHG0030115");
  go("#/change/CHG0030115");
}

function onClick(e) {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  if (btn.getAttribute("data-action") !== "reset") return;
  if (!confirm("Reset SNLab to the starting records?")) return;
  state = seedState();
  save();
  toast("Lab reset");
  go("#/home");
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
  const form = e.target.closest("form[data-form='incident']");
  if (form) syncIncidentForm(form);
}

function onInput(e) {
  const form = e.target.closest("form[data-form='incident']");
  if (form) syncIncidentForm(form);
}

function onSubmit(e) {
  const form = e.target.closest("form[data-form]");
  if (!form) return;
  e.preventDefault();
  const kind = form.getAttribute("data-form");
  const submitter = e.submitter;
  const action = submitter?.value || submitter?.getAttribute("name") || "";
  if (kind === "incident") {
    syncIncidentForm(form);
    if (submitter?.name === "grade") {
      const result = applyGrade("itsm");
      toast(result.pass ? "Scenario passed" : "Scenario needs work");
      return;
    }
    toast(`Updated ${form.getAttribute("data-id")}`);
    return;
  }
  if (kind === "acl") {
    state.acl.requiredRole = form.requiredRole.value;
    state.acl.active = form.active.value === "true";
    save();
    if (action === "grade") {
      const result = applyGrade("rbac");
      toast(result.pass ? "Scenario passed" : "Scenario needs work");
      return;
    }
    toast("Updated sn_si_incident read ACL");
    return;
  }
  if (kind === "vuln") {
    if (action === "group-cis") groupCis();
    else if (action === "create-change") createChange();
    else if (action === "grade-secops") {
      const result = applyGrade("secops");
      toast(result.pass ? "Scenario passed" : "Scenario needs work");
    }
    return;
  }
  if (kind === "identity") {
    state.identity.roles = [...form.querySelectorAll("input[name=role]:checked")].map((el) => el.value);
    if (action === "rotate") {
      state.identity.tokenRotated = true;
      state.identity.tokenId = "tok_9f2e";
      save();
      toast("Rotated svc_tenable_sync token");
      return;
    }
    if (action === "les") {
      state.identity.lesActive = true;
      state.identity.lastExport = "just now";
      state.flags.verifiedLes = true;
      save();
      toast("Log Export Service is active");
      return;
    }
    save();
    if (action === "grade") {
      const result = applyGrade("identity");
      toast(result.pass ? "Scenario passed" : "Scenario needs work");
      return;
    }
    toast("Saved machine-identity scope");
    return;
  }
  if (kind === "grade-all") {
    const incidentForm = document.querySelector("form[data-form='incident']");
    if (incidentForm) syncIncidentForm(incidentForm);
    SCENARIOS.forEach((s) => applyGrade(s.id));
    const passed = SCENARIOS.filter((s) => state.grades[s.id]?.pass).length;
    toast(`${passed} / 4 passed`);
  }
}

document.addEventListener("click", onClick);
document.addEventListener("change", onChange);
document.addEventListener("input", onInput);
document.addEventListener("submit", onSubmit);
window.addEventListener("hashchange", render);
if (!location.hash) location.hash = "#/home";
render();
setInterval(() => {
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  const page = route().page;
  if (page === "home" || page === "incident" || page === "incidents") render();
}, 30000);
