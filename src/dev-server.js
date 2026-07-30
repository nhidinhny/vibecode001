const express = require('express');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { GithubService } = require('./services/github');
const { ReportService } = require('./services/report');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'renderer')));

// Config directory
const CONFIG_DIR = path.join(os.homedir(), '.github-report-generator');
const CREDENTIALS_FILE = path.join(CONFIG_DIR, 'credentials.json');

// Ensure config directory exists
if (!fs.existsSync(CONFIG_DIR)) {
  fs.mkdirSync(CONFIG_DIR, { mode: 0o700, recursive: true });
}

// Store services in memory
let githubService = null;
let reportService = null;

// API Routes

// Save credentials and test connection
app.post('/api/save-credentials', async (req, res) => {
  try {
    const { token, repoUrl } = req.body;

    let finalToken = token;
    if (!finalToken && fs.existsSync(CREDENTIALS_FILE)) {
      const saved = JSON.parse(fs.readFileSync(CREDENTIALS_FILE, 'utf-8'));
      finalToken = saved.token;
    }

    if (!finalToken) {
      return res.json({ success: false, error: 'Token is required' });
    }

    githubService = new GithubService(finalToken, repoUrl);
    const isValid = await githubService.testConnection();

    if (!isValid) {
      return res.json({ success: false, error: 'Invalid token or repository URL' });
    }

    const existing = fs.existsSync(CREDENTIALS_FILE)
      ? JSON.parse(fs.readFileSync(CREDENTIALS_FILE, 'utf-8'))
      : {};
    const credentials = {
      token: finalToken,
      repoUrl,
      projectId: existing.projectId || null,
      statusFieldId: existing.statusFieldId || null,
      statusOptions: existing.statusOptions || null
    };
    fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify(credentials), { mode: 0o600 });

    reportService = new ReportService(githubService);
    return res.json({ success: true });
  } catch (error) {
    return res.json({ success: false, error: error.message });
  }
});

// Fetch user's GitHub Projects v2
app.post('/api/fetch-projects', async (req, res) => {
  try {
    if (!githubService) {
      return res.json({ success: false, error: 'GitHub service not initialized' });
    }
    const projects = await githubService.fetchProjects();
    return res.json({ success: true, projects });
  } catch (error) {
    console.error('fetch-projects error:', error.status, error.message, JSON.stringify(error.response?.data?.errors || error.errors || []));
    return res.json({ success: false, error: error.message, status: error.status, errors: error.response?.data?.errors || error.errors || null });
  }
});

// Fetch project Status field options
app.post('/api/fetch-projects/status-field', async (req, res) => {
  try {
    if (!githubService) {
      return res.json({ success: false, error: 'GitHub service not initialized' });
    }
    const { projectId } = req.body;
    const result = await githubService.fetchProjectStatusField(projectId);
    return res.json({ success: true, ...result });
  } catch (error) {
    return res.json({ success: false, error: error.message });
  }
});

// Save project selection
app.post('/api/save-project', async (req, res) => {
  try {
    const { projectId, statusFieldId, statusOptions } = req.body;

    if (!githubService) {
      return res.json({ success: false, error: 'GitHub service not initialized' });
    }

    const credentials = { token: githubService.token, repoUrl: githubService.repoUrl, projectId, statusFieldId, statusOptions };
    fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify(credentials), { mode: 0o600 });

    githubService = new GithubService(githubService.token, githubService.repoUrl, projectId, statusFieldId, statusOptions);
    reportService = new ReportService(githubService);

    return res.json({ success: true });
  } catch (error) {
    return res.json({ success: false, error: error.message });
  }
});

// Load credentials
app.get('/api/load-credentials', async (req, res) => {
  try {
    if (fs.existsSync(CREDENTIALS_FILE)) {
      const credentials = JSON.parse(fs.readFileSync(CREDENTIALS_FILE, 'utf-8'));
      githubService = new GithubService(
        credentials.token,
        credentials.repoUrl,
        credentials.projectId || null,
        credentials.statusFieldId || null,
        credentials.statusOptions || null
      );
      reportService = new ReportService(githubService);

      const maskedToken = credentials.token
        ? '••••••••' + credentials.token.slice(-4)
        : '';
      return res.json({
        success: true,
        credentials: {
          repoUrl: credentials.repoUrl,
          maskedToken,
          projectId: credentials.projectId || null,
          statusOptions: credentials.statusOptions || null
        }
      });
    }
    return res.json({ success: false, error: 'No credentials found' });
  } catch (error) {
    return res.json({ success: false, error: error.message });
  }
});

// Fetch tickets
app.post('/api/fetch-tickets', async (req, res) => {
  try {
    if (!githubService) {
      return res.json({ success: false, error: 'GitHub service not initialized' });
    }
    const tickets = await githubService.fetchTickets();
    return res.json({ success: true, tickets });
  } catch (error) {
    return res.json({ success: false, error: error.message });
  }
});

// Generate Report Leader
app.post('/api/generate-report-leader', async (req, res) => {
  try {
    const { tickets, filter } = req.body;
    const filtered = reportService.filterTickets(tickets, filter);
    const report = reportService.generateLeaderReport(filtered);
    return res.json({ success: true, report });
  } catch (error) {
    return res.json({ success: false, error: error.message });
  }
});

// Generate Report PMO
app.post('/api/generate-report-pmo', async (req, res) => {
  try {
    const { tickets, filter } = req.body;
    const filtered = reportService.filterTickets(tickets, filter);
    const report = reportService.generatePMOReport(filtered);
    return res.json({ success: true, report });
  } catch (error) {
    return res.json({ success: false, error: error.message });
  }
});

// Export report
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

app.post('/api/export-report', async (req, res) => {
  try {
    const { report, format } = req.body;
    let content = report;
    if (format === 'html') {
      content = `<html><body><pre>${escapeHtml(report)}</pre></body></html>`;
    }
    return res.json({ success: true, content });
  } catch (error) {
    return res.json({ success: false, error: error.message });
  }
});

// Start server
app.listen(PORT, '127.0.0.1', () => {
  console.log(`Dev server running at http://127.0.0.1:${PORT}`);
});
