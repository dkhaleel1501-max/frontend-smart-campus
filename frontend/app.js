/* ============================================================
   SMART CAMPUS AI — FRONTEND APP
   Talks to the backend API defined in config.js (API_BASE_URL).
   ============================================================ */

// ---------- tiny markdown renderer (bold + bullet lists) ----------
function renderInline(md) {
  const escaped = String(md)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const withBold = escaped.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  const lines = withBold.split("\n");
  let html = "";
  let inList = false;
  for (const line of lines) {
    if (line.startsWith("- ")) {
      if (!inList) { html += "<ul>"; inList = true; }
      html += `<li>${line.slice(2)}</li>`;
    } else {
      if (inList) { html += "</ul>"; inList = false; }
      if (line.trim()) html += `<p>${line}</p>`;
    }
  }
  if (inList) html += "</ul>";
  return html;
}

async function apiGet(path) {
  const res = await fetch(`${API_BASE_URL}${path}`);
  if (!res.ok) throw new Error(`GET ${path} failed (${res.status})`);
  return res.json();
}

async function apiPost(path, body) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `POST ${path} failed (${res.status})`);
  return data;
}

/* ============================================================
   TABS
   ============================================================ */
const tabs = document.querySelectorAll(".tab");
const panels = document.querySelectorAll(".panel");

function activateTab(tabName) {
  tabs.forEach((t) => t.classList.toggle("is-active", t.dataset.tab === tabName));
  panels.forEach((p) => p.classList.toggle("is-active", p.id === `panel-${tabName}`));
  if (tabName === "campusinfo") loadCampusInfo();
  if (tabName === "attendance") loadPolicy();
}

tabs.forEach((t) => t.addEventListener("click", () => activateTab(t.dataset.tab)));
document.querySelectorAll("[data-goto]").forEach((btn) => {
  btn.addEventListener("click", () => activateTab(btn.dataset.goto));
});
document.getElementById("hodPortalBtn").addEventListener("click", () => activateTab("hod"));

/* ============================================================
   AI ASSISTANT TAB
   ============================================================ */
const askForm = document.getElementById("askForm");
const askInput = document.getElementById("askInput");
const askLog = document.getElementById("askLog");

async function ask(question) {
  const trimmed = question.trim();
  if (!trimmed) return;
  askInput.value = "";

  const item = document.createElement("div");
  item.className = "ask-item";
  item.innerHTML = `<div class="ask-item__q">${trimmed}</div><p>Thinking…</p>`;
  askLog.prepend(item);

  try {
    const { answer } = await apiPost("/ask", { question: trimmed });
    item.innerHTML = `<div class="ask-item__q">${trimmed}</div>${renderInline(answer)}`;
  } catch (err) {
    item.innerHTML = `<div class="ask-item__q">${trimmed}</div><p>Couldn't reach the campus backend. Is it running on port 4000?</p>`;
  }
}

askForm.addEventListener("submit", (e) => {
  e.preventDefault();
  ask(askInput.value);
});

document.querySelectorAll(".fast-item").forEach((btn) => {
  btn.addEventListener("click", () => ask(btn.dataset.q));
});

/* ============================================================
   ATTENDANCE TAB
   ============================================================ */
const attendanceForm = document.getElementById("attendanceForm");
const attendanceResult = document.getElementById("attendanceResult");
const policyList = document.getElementById("policyList");

async function loadPolicy() {
  try {
    const { attended, total, policy } = await apiPost("/attendance/calculate", { attended: 0, total: 1 })
      .then((r) => r)
      .catch(() => ({ policy: null }));
    if (policy) {
      policyList.innerHTML = `
        <li><span>Minimum required</span><strong>${policy.minPercent}%</strong></li>
        <li><span>Condonation floor</span><strong>${policy.condonationMin}%</strong></li>
      `;
    }
  } catch {
    policyList.innerHTML = `<li>Couldn't load policy.</li>`;
  }
}

attendanceForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const attended = document.getElementById("attAttended").value;
  const total = document.getElementById("attTotal").value;
  attendanceResult.innerHTML = `<p class="muted">Calculating…</p>`;
  try {
    const data = await apiPost("/attendance/calculate", { attended, total });
    attendanceResult.innerHTML = `
      <div class="result-card ${data.status}">
        <div class="result-card__percent">${data.percentage}%</div>
        <div class="result-card__status">${data.status}</div>
        <p class="result-card__msg">${data.message}</p>
        ${data.classesNeededForEligibility != null
          ? `<p class="result-card__msg">Attending the next <strong>${data.classesNeededForEligibility}</strong> classes in a row (assuming no more misses) would bring you back to ${data.policy.minPercent}%.</p>`
          : ""}
      </div>
    `;
  } catch (err) {
    attendanceResult.innerHTML = `<p class="muted">${err.message}</p>`;
  }
});

/* ============================================================
   CAMPUS INFO TAB
   ============================================================ */
let campusInfoLoaded = false;

async function loadCampusInfo() {
  if (campusInfoLoaded) return;
  campusInfoLoaded = true;

  // Locations
  apiGet("/locations").then((rows) => {
    document.getElementById("locationsList").innerHTML = rows.map((l) => `
      <div class="info-row">
        <strong>${l.name}</strong>
        <span class="meta">${l.block_name} · Room ${l.room} · Floor ${l.floor}</span>
      </div>
    `).join("") || "No locations found.";
  }).catch(() => { document.getElementById("locationsList").textContent = "Couldn't load locations."; });

  // Faculty
  apiGet("/faculty").then((rows) => {
    document.getElementById("facultyList").innerHTML = rows.map((f) => `
      <div class="info-row">
        <strong>${f.subject}</strong>
        <span class="meta">${f.faculty_name} · ${f.department}</span>
      </div>
    `).join("") || "No faculty records found.";
  }).catch(() => { document.getElementById("facultyList").textContent = "Couldn't load faculty."; });

  // Exams
  apiGet("/exams").then((rows) => {
    document.getElementById("examsList").innerHTML = rows.map((ex) => `
      <div class="info-row">
        <strong>${ex.subject}</strong>
        <span class="meta">${ex.exam_type} · ${new Date(ex.exam_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · ${ex.dept}</span>
      </div>
    `).join("") || "No upcoming exams.";
  }).catch(() => { document.getElementById("examsList").textContent = "Couldn't load exams."; });

  // Attendance rules
  apiGet("/rules/attendance").then((rows) => {
    document.getElementById("attendanceRulesList").innerHTML = rows.map((r) => `
      <div class="info-row">${r.rule}</div>
    `).join("");
  }).catch(() => { document.getElementById("attendanceRulesList").textContent = "Couldn't load rules."; });

  // Events
  apiGet("/events?range=upcoming").then((rows) => {
    document.getElementById("eventsList").innerHTML = rows.map((ev) => `
      <div class="info-row">
        <strong>${ev.title}</strong>
        <span class="meta">${new Date(ev.event_date).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · ${ev.event_time || "TBA"} · ${ev.location || "TBA"}</span>
      </div>
    `).join("") || "No upcoming events.";
  }).catch(() => { document.getElementById("eventsList").textContent = "Couldn't load events."; });

  loadDeptRules();
}

function loadDeptRules() {
  const dept = document.getElementById("deptRuleSelect").value;
  apiGet(`/rules/department/${dept}`).then((rows) => {
    document.getElementById("deptRulesList").innerHTML = rows.map((r) => `
      <div class="info-row">${r.rule}</div>
    `).join("") || "No rules on record for this department.";
  }).catch(() => { document.getElementById("deptRulesList").textContent = "Couldn't load rules."; });
}
document.getElementById("deptRuleSelect").addEventListener("change", loadDeptRules);

/* ============================================================
   HOD DEMO TAB
   ============================================================ */
let hodKey = null;

const hodLoginForm = document.getElementById("hodLoginForm");
const hodLoginCard = document.getElementById("hodLoginCard");
const hodDashboard = document.getElementById("hodDashboard");
const hodLoginError = document.getElementById("hodLoginError");

hodLoginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hodLoginError.textContent = "";
  const username = document.getElementById("hodUsername").value;
  const password = document.getElementById("hodPassword").value;
  try {
    const data = await apiPost("/hod/login", { username, password });
    hodKey = data.hodKey;
    hodLoginCard.classList.add("hidden");
    hodDashboard.classList.remove("hidden");
    loadHodDashboard();
  } catch (err) {
    hodLoginError.textContent = err.message;
  }
});

async function loadHodDashboard() {
  try {
    const overview = await apiGet("/hod/overview");
    document.getElementById("hodStats").innerHTML = `
      <div class="stat-box"><div class="stat-box__value">${overview.totalStudents}</div><div class="stat-box__label">Students on record</div></div>
      <div class="stat-box"><div class="stat-box__value">${overview.averageAttendance ?? "—"}%</div><div class="stat-box__label">Average attendance</div></div>
      <div class="stat-box"><div class="stat-box__value">${overview.upcomingExams}</div><div class="stat-box__label">Upcoming exams</div></div>
      <div class="stat-box"><div class="stat-box__value">${overview.todaysAnnouncements}</div><div class="stat-box__label">Announcements today</div></div>
    `;
  } catch { /* ignore */ }

  try {
    const students = await apiGet("/attendance/students");
    const tbody = document.querySelector("#studentTable tbody");
    tbody.innerHTML = students.map((s) => `
      <tr>
        <td>${s.roll_no}</td>
        <td>${s.name}</td>
        <td>${s.section}</td>
        <td>${s.attended}</td>
        <td>${s.total}</td>
        <td>${s.percentage ?? "—"}${s.percentage != null ? "%" : ""}</td>
      </tr>
    `).join("");
  } catch { /* ignore */ }
}

document.getElementById("hodAnnouncementForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const status = document.getElementById("hodAnnouncementStatus");
  const message = document.getElementById("hodAnnouncementText").value;
  status.textContent = "Publishing…";
  try {
    await apiPost("/hod/announcements", { hodKey, message });
    status.textContent = "Published.";
    document.getElementById("hodAnnouncementText").value = "";
    loadHodDashboard();
  } catch (err) {
    status.textContent = err.message;
  }
});

document.getElementById("hodEventForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const status = document.getElementById("hodEventStatus");
  const title = document.getElementById("hodEventTitle").value;
  const time = document.getElementById("hodEventTime").value;
  const location = document.getElementById("hodEventLocation").value;
  const date = document.getElementById("hodEventDate").value;
  status.textContent = "Adding…";
  try {
    await apiPost("/hod/events", { hodKey, title, time, location, date });
    status.textContent = "Event added.";
    ["hodEventTitle", "hodEventTime", "hodEventLocation", "hodEventDate"].forEach((id) => (document.getElementById(id).value = ""));
    campusInfoLoaded = false; // refresh campus info events next time it's viewed
  } catch (err) {
    status.textContent = err.message;
  }
});

/* ============================================================
   INITIAL STATE
   ============================================================ */
ask.__seeded = true;
(function seedWelcome() {
  const item = document.createElement("div");
  item.className = "ask-item";
  item.innerHTML = `<div class="ask-item__q">welcome</div><p>Hi — I'm your campus assistant, backed by a live PostgreSQL database. Ask me where a lab is, what's on today's timetable, or when the next exam is.</p>`;
  askLog.appendChild(item);
})();
