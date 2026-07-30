const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  saveCredentials: (token, repoUrl, statusLabels) => ipcRenderer.invoke('save-credentials', { token, repoUrl, statusLabels }),
  loadCredentials: () => ipcRenderer.invoke('load-credentials'),
  fetchTickets: (statusLabels) => ipcRenderer.invoke('fetch-tickets', statusLabels),
  generateReportLeader: (tickets, filter) => ipcRenderer.invoke('generate-report-leader', { tickets, filter }),
  generateReportPMO: (tickets, filter) => ipcRenderer.invoke('generate-report-pmo', { tickets, filter }),
  exportReport: (report, format) => ipcRenderer.invoke('export-report', { report, format })
});
