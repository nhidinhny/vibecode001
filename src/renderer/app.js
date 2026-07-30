let currentTickets = [];
let currentFilter = {};
let currentStatusOptions = null;

window.api = {
  saveCredentials: async (token, repoUrl) => {
    const res = await fetch('/api/save-credentials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, repoUrl })
    });
    return res.json();
  },
  loadCredentials: async () => {
    const res = await fetch('/api/load-credentials');
    return res.json();
  },
  fetchProjects: async () => {
    const res = await fetch('/api/fetch-projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    return res.json();
  },
    saveProject: async (projectId, statusFieldId, statusOptions) => {
    const res = await fetch('/api/save-project', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId, statusFieldId, statusOptions })
    });
    return res.json();
  },
  fetchProjectStatusField: async (projectId) => {
    const res = await fetch('/api/fetch-projects/status-field', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId })
    });
    return res.json();
  },
  fetchTickets: async () => {
    const res = await fetch('/api/fetch-tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    return res.json();
  },
  generateReportLeader: async (tickets, filter) => {
    const res = await fetch('/api/generate-report-leader', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tickets, filter })
    });
    return res.json();
  },
  generateReportPMO: async (tickets, filter) => {
    const res = await fetch('/api/generate-report-pmo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tickets, filter })
    });
    return res.json();
  },
  exportReport: async (report, format) => {
    const res = await fetch('/api/export-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ report, format })
    });
    return res.json();
  }
};

const credentialModal = document.getElementById('credential-modal');
const dashboardScreen = document.getElementById('dashboard-screen');
const githubTokenInput = document.getElementById('github-token');
const repoUrlInput = document.getElementById('repo-url');
const testBtn = document.getElementById('test-btn');
const credentialStatus = document.getElementById('credential-status');
const step1Form = document.getElementById('step1-form');
const step2Form = document.getElementById('step2-form');
const projectSelect = document.getElementById('project-select');
const selectProjectBtn = document.getElementById('select-project-btn');
const backBtn = document.getElementById('back-btn');
const modalCloseBtn = document.getElementById('modal-close-btn');
const projectStatus = document.getElementById('project-status');
const refreshBtn = document.getElementById('refresh-btn');
const editCredentialsBtn = document.getElementById('edit-credentials-btn');
const helpBtn = document.getElementById('help-btn');
const guideModal = document.getElementById('guide-modal');
const guideCloseBtn = document.getElementById('guide-close-btn');
const leaderReport = document.getElementById('leader-report');
const pmoReport = document.getElementById('pmo-report');
const applyFilterBtn = document.getElementById('apply-filter-btn');
const resetFilterBtn = document.getElementById('reset-filter-btn');
const selectAllLabelsBtn = document.getElementById('select-all-labels-btn');
const generateLeaderBtn = document.getElementById('generate-leader-btn');
const generatePmoBtn = document.getElementById('generate-pmo-btn');

function showToast(message, type = 'info') {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  if (type === 'success') toast.style.background = '#065f46';
  if (type === 'error') toast.style.background = '#991b1b';
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  restoreLastInputs();
  loadCredentials();
});

function restoreLastInputs() {
  const lastRepoUrl = localStorage.getItem('github-repo-url');
  if (lastRepoUrl) {
    repoUrlInput.value = lastRepoUrl;
  }
}

function setupEventListeners() {
  testBtn.addEventListener('click', handleTestConnection);
  selectProjectBtn.addEventListener('click', handleSelectProject);
  backBtn.addEventListener('click', () => {
    step2Form.style.display = 'none';
    step1Form.style.display = 'block';
  });
  modalCloseBtn.addEventListener('click', closeModal);
  credentialModal.addEventListener('click', (e) => {
    if (e.target === credentialModal) closeModal();
  });
  refreshBtn.addEventListener('click', handleRefreshData);
  editCredentialsBtn.addEventListener('click', handleEditCredentials);
  applyFilterBtn.addEventListener('click', handleApplyFilter);
  resetFilterBtn.addEventListener('click', handleResetFilter);
  selectAllLabelsBtn.addEventListener('click', handleSelectAllLabels);
  generateLeaderBtn.addEventListener('click', handleGenerateLeader);
  generatePmoBtn.addEventListener('click', handleGeneratePmo);

  helpBtn.addEventListener('click', () => { guideModal.style.display = 'flex'; });
  guideCloseBtn.addEventListener('click', () => { guideModal.style.display = 'none'; });
  guideModal.addEventListener('click', (e) => { if (e.target === guideModal) guideModal.style.display = 'none'; });

  document.getElementById('export-leader-text')?.addEventListener('click', () => exportReport('leader', 'text'));
  document.getElementById('export-leader-html')?.addEventListener('click', () => exportReport('leader', 'html'));
  document.getElementById('copy-leader')?.addEventListener('click', () => copyToClipboard('leader-report'));
  document.getElementById('export-pmo-text')?.addEventListener('click', () => exportReport('pmo', 'text'));
  document.getElementById('export-pmo-html')?.addEventListener('click', () => exportReport('pmo', 'html'));
  document.getElementById('copy-pmo')?.addEventListener('click', () => copyToClipboard('pmo-report'));
}

function setButtonLoading(btn, loading, originalText) {
  if (loading) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Loading...';
  } else {
    btn.disabled = false;
    btn.textContent = originalText;
  }
}

function openModal() {
  credentialModal.style.display = 'flex';
  step1Form.style.display = 'block';
  step2Form.style.display = 'none';
  credentialStatus.innerHTML = '';
  credentialStatus.className = 'status';
  restoreLastInputs();
}

function closeModal() {
  credentialModal.style.display = 'none';
}

async function loadCredentials() {
  try {
    const result = await window.api.loadCredentials();
    if (result.success) {
      if (result.credentials.maskedToken) {
        githubTokenInput.placeholder = `Saved (${result.credentials.maskedToken}) — leave blank to keep`;
        githubTokenInput.dataset.savedToken = result.credentials.maskedToken;
      }
      if (result.credentials.repoUrl) {
        repoUrlInput.value = result.credentials.repoUrl;
      }
      currentStatusOptions = result.credentials.statusOptions || null;

      if (result.credentials.projectId) {
        dashboardScreen.classList.add('active');
        await handleRefreshData();
      } else {
        openModal();
      }
    } else {
      openModal();
    }
  } catch (error) {
    console.error('Failed to load credentials:', error);
    openModal();
  }
}

async function handleTestConnection() {
  const token = githubTokenInput.value.trim();
  const repoUrl = repoUrlInput.value.trim();

  if (!token && !githubTokenInput.dataset.savedToken) {
    showStatus('Please fill in all fields', 'error');
    return;
  }
  if (!repoUrl) {
    showStatus('Please fill in all fields', 'error');
    return;
  }

  const actualToken = token || '';

  showStatus('Testing connection...', 'loading');
  setButtonLoading(testBtn, true, 'Test Connection');

  try {
    const result = await window.api.saveCredentials(actualToken, repoUrl);
    if (result.success) {
      localStorage.setItem('github-repo-url', repoUrl);
      showStatus('Connection successful!', 'success');
      await fetchAndShowProjects();
    } else {
      showStatus(result.error, 'error');
    }
  } catch (error) {
    showStatus(error.message, 'error');
  } finally {
    setButtonLoading(testBtn, false, 'Test Connection');
  }
}

async function fetchAndShowProjects() {
  try {
    const result = await window.api.fetchProjects();
    if (result.success) {
      projectSelect.innerHTML = '<option value="">Select a project...</option>';
      result.projects.forEach(proj => {
        const option = document.createElement('option');
        option.value = JSON.stringify({ id: proj.id, title: proj.title, owner: proj.owner });
        option.textContent = `${proj.owner ? proj.owner + '/' : ''}${proj.title}`;
        projectSelect.appendChild(option);
      });
      step1Form.style.display = 'none';
      step2Form.style.display = 'block';
    } else {
      showStatus(result.error, 'error');
    }
  } catch (error) {
    showStatus(error.message, 'error');
  }
}

async function handleSelectProject() {
  const selectedValue = projectSelect.value;
  if (!selectedValue) {
    showProjectStatus('Please select a project', 'error');
    return;
  }

  const selected = JSON.parse(selectedValue);
  setButtonLoading(selectProjectBtn, true, 'Select Project');

  try {
    const fieldResult = await window.api.fetchProjectStatusField(selected.id);

    if (!fieldResult.success) {
      showProjectStatus(fieldResult.error, 'error');
      return;
    }

    const saveResult = await window.api.saveProject(selected.id, fieldResult.fieldId, fieldResult.options);
    if (saveResult.success) {
      currentStatusOptions = fieldResult.options;
      localStorage.setItem('github-project-id', selected.id);
      closeModal();
      dashboardScreen.classList.add('active');
      handleRefreshData();
    } else {
      showProjectStatus(saveResult.error, 'error');
    }
  } catch (error) {
    showProjectStatus(error.message, 'error');
  } finally {
    setButtonLoading(selectProjectBtn, false, 'Select Project');
  }
}

async function handleRefreshData() {
  setButtonLoading(refreshBtn, true, 'Refresh Data');
  try {
    const result = await window.api.fetchTickets();
    if (result.success) {
      currentTickets = result.tickets;
      populateFilters();
      displayTickets(currentTickets);
      showToast(`Loaded ${currentTickets.length} tickets`, 'success');
    } else {
      showToast(result.error, 'error');
    }
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    setButtonLoading(refreshBtn, false, 'Refresh Data');
  }
}

async function handleGenerateLeader() {
  setButtonLoading(generateLeaderBtn, true, 'Generate');
  try {
    const result = await window.api.generateReportLeader(currentTickets, currentFilter);
    if (result.success) {
      leaderReport.textContent = result.report;
      showToast('Leader report generated!', 'success');
    } else {
      showToast(result.error, 'error');
    }
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    setButtonLoading(generateLeaderBtn, false, 'Generate');
  }
}

async function handleGeneratePmo() {
  setButtonLoading(generatePmoBtn, true, 'Generate');
  try {
    const result = await window.api.generateReportPMO(currentTickets, currentFilter);
    if (result.success) {
      pmoReport.textContent = result.report;
      showToast('PMO report generated!', 'success');
    } else {
      showToast(result.error, 'error');
    }
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    setButtonLoading(generatePmoBtn, false, 'Generate');
  }
}

function handleSelectAllLabels() {
  const checkboxes = document.querySelectorAll('#label-checkbox-group input[name="status"]');
  const allChecked = Array.from(checkboxes).every(cb => cb.checked);
  checkboxes.forEach(cb => { cb.checked = !allChecked; });
  selectAllLabelsBtn.textContent = allChecked ? 'Select All' : 'Deselect All';
}

function handleApplyFilter() {
  const statusCheckboxes = document.querySelectorAll('input[name="status"]:checked');
  const status = Array.from(statusCheckboxes).map(cb => cb.value);
  const assigneeSelect = document.getElementById('assignee-select');
  const assignee = assigneeSelect.value ? [assigneeSelect.value] : [];
  const dateFrom = document.getElementById('date-from').value;
  const dateTo = document.getElementById('date-to').value;

  currentFilter = { status, assignee, dateFrom, dateTo };
  const filtered = filterTickets(currentTickets, currentFilter);
  displayTickets(filtered);
  showToast(`Showing ${filtered.length} tickets`);
}

function handleResetFilter() {
  currentFilter = {};
  document.querySelectorAll('input[name="status"]').forEach(cb => cb.checked = false);
  document.getElementById('assignee-select').value = '';
  document.getElementById('date-from').value = '';
  document.getElementById('date-to').value = '';
  displayTickets(currentTickets);
  showToast('Filters cleared');
}

function handleEditCredentials() {
  openModal();
}

function populateFilters() {
  const statusContainer = document.getElementById('label-checkbox-group');
  statusContainer.innerHTML = '';

  const statusOptions = currentStatusOptions || ['Todo', 'In Progress', 'Done'];
  statusOptions.forEach(status => {
    const el = document.createElement('label');
    el.innerHTML = `<input type="checkbox" name="status" value="${escapeHtml(status)}"> ${escapeHtml(status)}`;
    statusContainer.appendChild(el);
  });

  const assignees = [...new Set(currentTickets.map(t => t.assignee).filter(Boolean))];
  const select = document.getElementById('assignee-select');
  select.innerHTML = '<option value="">All</option><option value="unassigned">Unassigned</option>';
  assignees.forEach(assignee => {
    const option = document.createElement('option');
    option.value = assignee;
    option.textContent = assignee;
    select.appendChild(option);
  });

  document.getElementById('tickets-count').textContent = `${currentTickets.length} tickets`;
}

function displayTickets(tickets) {
  const tbody = document.getElementById('tickets-tbody');
  const countSpan = document.getElementById('tickets-count');

  if (!tickets || tickets.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="empty-state"><div class="empty-state-text">No tickets match the current filters.</div></td></tr>';
    countSpan.textContent = '0 tickets';
    return;
  }

  countSpan.textContent = `${tickets.length} ticket${tickets.length !== 1 ? 's' : ''}`;

  tbody.innerHTML = tickets.map(ticket => {
    const progress = ticket.progress_percent || 0;
    const progressClass = progress < 30 ? 'low' : progress < 70 ? 'medium' : 'high';
    const labels = (ticket.labels || []).map(l =>
      `<span class="label-badge">${escapeHtml(l)}</span>`
    ).join(' ');
    const statusDisplay = ticket.project_status || ticket.state;
    return `
      <tr onclick="window.open('${ticket.url}', '_blank')">
        <td class="ticket-id">#${ticket.id}</td>
        <td>${escapeHtml(ticket.title)}</td>
        <td><span class="ticket-status">${escapeHtml(statusDisplay)}</span></td>
        <td>${labels || '<span style="color:#9ca3af;">—</span>'}</td>
        <td>${ticket.assignee ? escapeHtml(ticket.assignee) : '<span style="color:#9ca3af;">—</span>'}</td>
        <td>${ticket.target_date ? escapeHtml(ticket.target_date) : '<span style="color:#9ca3af;">N/A</span>'}</td>
        <td>
          <div class="progress-bar"><div class="progress-bar-fill ${progressClass}" style="width: ${progress}%"></div></div>
          <span style="font-size:11px;color:#6b7280;">${progress}%</span>
        </td>
        <td>${ticket.parent_epic ? `#${ticket.parent_epic}` : '<span style="color:#9ca3af;">—</span>'}</td>
      </tr>
    `;
  }).join('');
}

function filterTickets(tickets, filter) {
  let filtered = [...tickets];

  if (filter.status && filter.status.length > 0) {
    filtered = filtered.filter(t => filter.status.includes(t.project_status));
  }

  if (filter.assignee && filter.assignee.length > 0) {
    filtered = filtered.filter(t => {
      if (filter.assignee.includes('unassigned')) return !t.assignee;
      return filter.assignee.includes(t.assignee);
    });
  }

  if (filter.dateFrom && filter.dateTo) {
    const from = new Date(filter.dateFrom);
    const to = new Date(filter.dateTo + 'T23:59:59');
    filtered = filtered.filter(t => {
      if (!t.target_date) return false;
      const d = new Date(t.target_date);
      if (isNaN(d)) return false;
      return d >= from && d <= to;
    });
  }

  return filtered;
}

function showStatus(message, type) {
  credentialStatus.innerHTML = message;
  credentialStatus.className = `status show ${type}`;
}

function showProjectStatus(message, type) {
  projectStatus.innerHTML = message;
  projectStatus.className = `status show ${type}`;
}

function exportReport(reportType, format) {
  const reportId = reportType === 'leader' ? 'leader-report' : 'pmo-report';
  const reportText = document.getElementById(reportId).textContent;
  if (format === 'text') {
    downloadFile(reportText, `report-${reportType}.txt`, 'text/plain');
  } else if (format === 'html') {
    const html = `<html><body><pre>${escapeHtml(reportText)}</pre></body></html>`;
    downloadFile(html, `report-${reportType}.html`, 'text/html');
  }
  showToast('Report exported!', 'success');
}

function copyToClipboard(elementId) {
  const text = document.getElementById(elementId).textContent;
  navigator.clipboard.writeText(text).then(() => {
    showToast('Copied to clipboard!', 'success');
  }).catch(err => {
    console.error('Copy failed:', err);
    showToast('Failed to copy', 'error');
  });
}

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
