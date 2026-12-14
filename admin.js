let teacherPassword = "";
let allCourses = [];
let allAdmissions = [];
const $ = id => document.getElementById(id);
const money = value => "₹" + Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[ch]));

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", "x-teacher-password": teacherPassword, ...(options.headers || {}) }
  });
  let data;
  try { data = await response.json(); } catch { data = {}; }
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status}).`);
  return data;
}

$("loginBtn").addEventListener("click", login);
$("password").addEventListener("keydown", event => { if (event.key === "Enter") login(); });

async function login() {
  teacherPassword = $("password").value;
  $("loginMsg").textContent = "Verifying access...";
  $("loginBtn").disabled = true;
  try {
    await api("/api/admin/courses");
    $("loginBox").classList.add("hidden");
    $("dashboard").classList.remove("hidden");
    await refreshDashboard();
  } catch (error) {
    $("loginMsg").textContent = error.message;
    teacherPassword = "";
  } finally {
    $("loginBtn").disabled = false;
  }
}

async function refreshDashboard() {
  $("refreshBtn").textContent = "Refreshing...";
  try {
    const results = await Promise.all([
      api("/api/admin/courses"),
      api("/api/admin/admissions")
    ]);
    allCourses = results[0];
    allAdmissions = results[1];
    renderCourses();
    renderAdmissions();
    renderStats();
  } catch (error) {
    $("courseMsg").textContent = error.message;
  } finally {
    $("refreshBtn").textContent = "↻ Refresh";
  }
}
$("refreshBtn").addEventListener("click", refreshDashboard);
$("logoutBtn").addEventListener("click", () => {
  teacherPassword = "";
  allCourses = [];
  allAdmissions = [];
  $("password").value = "";
  $("dashboard").classList.add("hidden");
  $("loginBox").classList.remove("hidden");
  $("loginMsg").textContent = "You have signed out.";
});

function renderStats() {
  $("statTotal").textContent = allAdmissions.length;
  $("statPending").textContent = allAdmissions.filter(a => a.status === "Pending review").length;
  $("statApproved").textContent = allAdmissions.filter(a => a.status === "Approved").length;
  $("statCourses").textContent = allCourses.filter(c => c.active).length;
}

function renderCourses() {
  $("courseList").innerHTML = allCourses.length ? allCourses.map(course => `
    <article class="course-admin-card ${course.active ? "" : "course-inactive"}" data-id="${course._id}">
      <div class="course-card-heading">
        <div class="course-avatar">${esc(course.name.trim().slice(0, 1).toUpperCase() || "C")}</div>
        <div class="course-card-title"><b>${esc(course.name)}</b><small>${course.active ? "Visible to students" : "Hidden from students"}</small></div>
        <span class="course-state ${course.active ? "active" : "inactive"}">${course.active ? "Active" : "Hidden"}</span>
      </div>
      <div class="course-edit-grid">
        <label><span>Course name</span><input class="edit-name" value="${esc(course.name)}"></label>
        <label><span>Course fee (₹)</span><input class="edit-fee" type="number" min="0" step="1" value="${Number(course.fee)}"></label>
        <label><span>Scratch discount (%)</span><div class="percent-input"><input class="edit-discount" type="number" min="0" max="100" step="1" value="${Number(course.discountPercent)}"><b>%</b></div></label>
        <div class="course-card-actions"><button class="save-course primary-btn">Save changes</button><button class="toggle-course subtle-btn">${course.active ? "Hide course" : "Enable course"}</button></div>
      </div>
      <div class="course-card-foot"><span>Student offer: <b>${Number(course.discountPercent)}% off</b></span><span>${course.active ? "Students can select this course" : "Not shown on admission page"}</span></div>
    </article>`).join("") : `<div class="empty-state"><div>▦</div><b>No courses added yet</b><p>Add your first course using the form above.</p></div>`;

  $("courseList").querySelectorAll(".save-course").forEach(button => {
    button.addEventListener("click", async () => {
      const card = button.closest(".course-admin-card");
      const id = card.dataset.id;
      button.disabled = true;
      try {
        await api(`/api/admin/courses/${id}`, {
          method: "PUT",
          body: JSON.stringify({
            name: card.querySelector(".edit-name").value.trim(),
            fee: Number(card.querySelector(".edit-fee").value),
            discountPercent: Number(card.querySelector(".edit-discount").value)
          })
        });
        $("courseMsg").textContent = "Course details and scratch-card offer saved.";
        await refreshDashboard();
      } catch (error) {
        $("courseMsg").textContent = error.message;
      } finally { button.disabled = false; }
    });
  });

  $("courseList").querySelectorAll(".toggle-course").forEach(button => {
    button.addEventListener("click", async () => {
      const card = button.closest(".course-admin-card");
      const current = allCourses.find(c => c._id === card.dataset.id);
      button.disabled = true;
      try {
        await api(`/api/admin/courses/${current._id}`, {
          method: "PUT", body: JSON.stringify({ active: !current.active })
        });
        await refreshDashboard();
      } catch (error) { $("courseMsg").textContent = error.message; }
      finally { button.disabled = false; }
    });
  });
}

function filteredAdmissions() {
  const query = $("admissionSearch").value.trim().toLowerCase();
  const status = $("statusFilter").value;
  return allAdmissions.filter(admission => {
    const text = `${admission.studentName} ${admission.phone} ${admission.courseName}`.toLowerCase();
    return (!query || text.includes(query)) && (status === "all" || admission.status === status);
  });
}

function renderAdmissions() {
  const rows = filteredAdmissions();
  $("admissionCount").textContent = `${rows.length} of ${allAdmissions.length} requests`;
  $("admissionRows").innerHTML = rows.length ? rows.map(admission => `
    <tr>
      <td><div class="student-cell"><span class="student-avatar">${esc(admission.studentName.slice(0, 1).toUpperCase())}</span><span><b>${esc(admission.studentName)}</b><small>${esc(admission.phone)}</small></span></div></td>
      <td>${esc(admission.courseName)}</td>
      <td><span class="payment-tag">${admission.paymentPlan === "full" ? "One-time" : "Half payment"}</span></td>
      <td><b>${money(admission.payNow)}</b></td>
      <td>${Number(admission.discountPercent || 0)}%</td>
      <td><select class="status-select" data-id="${admission._id}" aria-label="Admission status">
        <option value="Pending review" ${admission.status === "Pending review" ? "selected" : ""}>Pending review</option>
        <option value="Approved" ${admission.status === "Approved" ? "selected" : ""}>Approved</option>
        <option value="Rejected" ${admission.status === "Rejected" ? "selected" : ""}>Rejected</option>
      </select></td>
      <td><button class="details-btn" data-id="${admission._id}">View ↗</button></td>
    </tr>`).join("") : `<tr><td colspan="7" class="empty-cell">No matching admission requests found.</td></tr>`;

  $("admissionRows").querySelectorAll(".status-select").forEach(select => {
    select.addEventListener("change", async () => {
      const previous = allAdmissions.find(a => a._id === select.dataset.id)?.status;
      select.disabled = true;
      try {
        await api(`/api/admin/admissions/${select.dataset.id}`, {
          method: "PATCH", body: JSON.stringify({ status: select.value })
        });
        const item = allAdmissions.find(a => a._id === select.dataset.id);
        if (item) item.status = select.value;
        renderStats();
      } catch (error) {
        alert(error.message);
        select.value = previous || "Pending review";
      } finally { select.disabled = false; }
    });
  });

  $("admissionRows").querySelectorAll(".details-btn").forEach(button => {
    button.addEventListener("click", () => openDetails(button.dataset.id));
  });
}

$("admissionSearch").addEventListener("input", renderAdmissions);
$("statusFilter").addEventListener("change", renderAdmissions);

function openDetails(id) {
  const item = allAdmissions.find(a => a._id === id);
  if (!item) return;
  const date = item.createdAt ? new Date(item.createdAt).toLocaleString("en-IN") : "Not available";
  $("detailTitle").textContent = item.studentName;
  $("detailContent").innerHTML = `
    <div class="detail-grid">
      <div><small>PHONE NUMBER</small><b>${esc(item.phone)}</b></div>
      <div><small>COURSE</small><b>${esc(item.courseName)}</b></div>
      <div class="detail-wide"><small>ADDRESS</small><b>${esc(item.address)}</b></div>
      <div><small>APPLIED ON</small><b>${esc(date)}</b></div>
      <div><small>PAYMENT PLAN</small><b>${item.paymentPlan === "full" ? "One-time payment" : "Half payment"}</b></div>
    </div>
    <div class="detail-fees">
      <div><span>Course fee</span><b>${money(item.courseFee)}</b></div>
      <div><span>Discount (${Number(item.discountPercent || 0)}%)</span><b>− ${money(item.discountAmount)}</b></div>
      <div><span>Final fee</span><b>${money(item.finalFee)}</b></div>
      <div class="detail-pay"><span>Pay now</span><b>${money(item.payNow)}</b></div>
      <div><span>Remaining</span><b>${money(item.remaining)}</b></div>
    </div>`;
  $("detailModal").classList.remove("hidden");
}
function closeDetails() { $("detailModal").classList.add("hidden"); }
$("closeModal").addEventListener("click", closeDetails);
$("detailModal").addEventListener("click", event => { if (event.target === $("detailModal")) closeDetails(); });
document.addEventListener("keydown", event => { if (event.key === "Escape") closeDetails(); });

$("exportBtn").addEventListener("click", () => {
  const rows = filteredAdmissions();
  if (!rows.length) { alert("No admission rows to export."); return; }
  const columns = ["Student Name", "Phone", "Address", "Course", "Course Fee", "Payment Plan", "Discount Percent", "Discount Amount", "Final Fee", "Pay Now", "Remaining", "Status", "Applied On"];
  const quote = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const lines = [columns.map(quote).join(",")];
  rows.forEach(a => lines.push([
    a.studentName, a.phone, a.address, a.courseName, a.courseFee, a.paymentPlan,
    a.discountPercent, a.discountAmount, a.finalFee, a.payNow, a.remaining,
    a.status, a.createdAt ? new Date(a.createdAt).toISOString() : ""
  ].map(quote).join(",")));
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = "rk-computer-class-admissions.csv"; link.click();
  URL.revokeObjectURL(url);
});

$("addForm").addEventListener("submit", async event => {
  event.preventDefault();
  const data = new FormData(event.target);
  const button = event.target.querySelector("button");
  button.disabled = true;
  try {
    await api("/api/admin/courses", {
      method: "POST",
      body: JSON.stringify({
        name: String(data.get("name")).trim(),
        fee: Number(data.get("fee")),
        discountPercent: Number(data.get("discountPercent"))
      })
    });
    event.target.reset();
    event.target.elements.discountPercent.value = 10;
    $("courseMsg").textContent = "New course added successfully.";
    await refreshDashboard();
  } catch (error) { $("courseMsg").textContent = error.message; }
  finally { button.disabled = false; }
});
