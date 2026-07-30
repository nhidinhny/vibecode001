const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { GithubService } = require('./services/github');
const { ReportService } = require('./services/report');

let mainWindow;
let githubService;
let reportService;

const CONFIG_DIR = path.join(os.homedir(), '.github-report-generator');
const CREDENTIALS_FILE = path.join(CONFIG_DIR, 'credentials.json');

// Ensure config directory exists
if (!fs.existsSync(CONFIG_DIR)) {
  fs.mkdirSync(CONFIG_DIR, { mode: 0o700, recursive: true });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  const isDev = process.env.NODE_ENV === 'development';
  const startUrl = isDev ? 'http://localhost:7777' : `file://${path.join(__dirname, '../renderer/index.html')}`;

  if (isDev) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.loadURL(startUrl);
}

app.on('ready', createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});

// IPC: Save credentials
ipcMain.handle('save-credentials', async (event, { token, repoUrl, statusLabels }) => {
  try {
    githubService = new GithubService(token, repoUrl);
    const isValid = await githubService.testConnection();

    if (!isValid) {
      return { success: false, error: 'Invalid token or repository URL' };
    }

    // Fetch available labels from repo
    const labels = await githubService.fetchLabels();

    const credentials = { token, repoUrl, statusLabels: statusLabels || [] };
    fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify(credentials), { mode: 0o600 });

    reportService = new ReportService(githubService);
    return { success: true, labels };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// IPC: Load credentials
ipcMain.handle('load-credentials', async () => {
  try {
    if (fs.existsSync(CREDENTIALS_FILE)) {
      const credentials = JSON.parse(fs.readFileSync(CREDENTIALS_FILE, 'utf-8'));
      githubService = new GithubService(credentials.token, credentials.repoUrl);
      reportService = new ReportService(githubService);

      // Fetch labels for UI
      const labels = await githubService.fetchLabels();

      return {
        success: true,
        credentials: {
          repoUrl: credentials.repoUrl,
          statusLabels: credentials.statusLabels || [],
          availableLabels: labels
        }
      };
    }
    return { success: false, error: 'No credentials found' };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// IPC: Fetch tickets
ipcMain.handle('fetch-tickets', async (event, statusLabels) => {
  try {
    if (!githubService) {
      return { success: false, error: 'GitHub service not initialized' };
    }
    const tickets = await githubService.fetchTickets(statusLabels);
    return { success: true, tickets };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// IPC: Generate Report Leader
ipcMain.handle('generate-report-leader', async (event, { tickets, filter }) => {
  try {
    const filtered = reportService.filterTickets(tickets, filter);
    const report = reportService.generateLeaderReport(filtered);
    return { success: true, report };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// IPC: Generate Report PMO
ipcMain.handle('generate-report-pmo', async (event, { tickets, filter }) => {
  try {
    const filtered = reportService.filterTickets(tickets, filter);
    const report = reportService.generatePMOReport(filtered);
    return { success: true, report };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// IPC: Export report
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

ipcMain.handle('export-report', async (event, { report, format }) => {
  try {
    let content = report;
    if (format === 'html') {
      content = `<html><body><pre>${escapeHtml(report)}</pre></body></html>`;
    }
    return { success: true, content };
  } catch (error) {
    return { success: false, error: error.message };
  }
});
