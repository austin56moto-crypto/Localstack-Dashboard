const state = {
  loading: false,
};

const elements = {
  bucketName: document.querySelector("#bucketName"),
  bucketSummary: document.querySelector("#bucketSummary"),
  edition: document.querySelector("#edition"),
  endpoint: document.querySelector("#endpoint"),
  license: document.querySelector("#license"),
  message: document.querySelector("#message"),
  objectCount: document.querySelector("#objectCount"),
  objectsBody: document.querySelector("#objectsBody"),
  refreshButton: document.querySelector("#refreshButton"),
  tableName: document.querySelector("#tableName"),
  tableSummary: document.querySelector("#tableSummary"),
  studentCount: document.querySelector("#studentCount"),
  studentsBody: document.querySelector("#studentsBody"),
  uptime: document.querySelector("#uptime"),
};

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatDate(value) {
  if (!value) return "Unknown";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatUptime(seconds) {
  if (!Number.isFinite(seconds)) return "Unknown";

  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${seconds}s`;
}

function setMessage(message, isError = false) {
  elements.message.textContent = message;
  elements.message.style.color = isError ? "#a43d2a" : "#0d7a6b";
}

function emptyRow(colspan, label) {
  return `<tr><td class="empty" colspan="${colspan}">${label}</td></tr>`;
}

function render(data) {
  elements.endpoint.textContent = data.endpoint;
  elements.edition.textContent = data.localstack.edition || "Unknown";
  elements.license.textContent = data.localstack.is_license_activated ? "Active" : "Inactive";
  elements.uptime.textContent = formatUptime(data.localstack.uptime);
  elements.bucketName.textContent = data.bucketName;
  elements.tableName.textContent = data.tableName;
  elements.objectCount.textContent = `${data.objects.length} ${data.objects.length === 1 ? "object" : "objects"}`;
  elements.studentCount.textContent = `${data.studentCount} ${data.studentCount === 1 ? "row" : "rows"}`;
  elements.bucketSummary.textContent = data.bucketName;
  elements.tableSummary.textContent = data.tableName;

  elements.objectsBody.innerHTML = data.objects.length
    ? data.objects
        .map(
          (object) => `
            <tr>
              <td><span class="objectKey">${escapeHtml(object.Key)}</span></td>
              <td>${escapeHtml(object.Size)} B</td>
              <td>${formatDate(object.LastModified)}</td>
            </tr>
          `,
        )
        .join("")
    : emptyRow(3, "No objects yet.");

  elements.studentsBody.innerHTML = data.students.length
    ? data.students
        .map(
          (item) => `
            <tr>
              <td><span class="objectKey">${escapeHtml(item.student_id?.S || "Unknown")}</span></td>
            </tr>
          `,
        )
        .join("")
    : emptyRow(1, "No students yet.");
}

async function loadOverview() {
  if (state.loading) return;
  state.loading = true;
  elements.refreshButton.disabled = true;

  try {
    const response = await fetch("/api/overview");
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to load LocalStack data.");
    }

    render(data);
    setMessage(`Last refreshed ${new Date().toLocaleTimeString()}`);
  } catch (error) {
    setMessage(error.message, true);
  } finally {
    state.loading = false;
    elements.refreshButton.disabled = false;
  }
}

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Request failed.");
  }

  return data;
}

document.querySelector("#objectForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    await postJson("/api/s3-object", {
      key: event.currentTarget.objectKey.value.trim(),
      body: event.currentTarget.objectBody.value,
    });
    setMessage("S3 object uploaded.");
    await loadOverview();
  } catch (error) {
    setMessage(error.message, true);
  }
});

document.querySelector("#studentForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    await postJson("/api/student", {
      studentId: event.currentTarget.studentId.value.trim(),
    });
    setMessage("Student row added.");
    await loadOverview();
  } catch (error) {
    setMessage(error.message, true);
  }
});

elements.refreshButton.addEventListener("click", loadOverview);
loadOverview();
