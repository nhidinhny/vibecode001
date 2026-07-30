const assert = require('node:assert/strict');
const { ReportService } = require('./src/services/report');

class MockGithubService {
  constructor() {
    this.owner = 'acme-demo';
    this.repo = 'project-dashboard';
  }
}

const mockTickets = [
  {
    id: 101,
    title: 'Account settings',
    state: 'open',
    project_status: 'In progress',
    progress_percent: 30,
    target_date: '2099-07-29',
    parent_epic: null,
    assignee: 'developer-a',
    url: 'https://github.com/acme-demo/project-dashboard/issues/101'
  },
  {
    id: 102,
    title: 'Add notification preferences',
    state: 'open',
    project_status: 'Done',
    progress_percent: 100,
    target_date: '2099-08-04',
    parent_epic: 101,
    assignee: 'developer-b',
    url: 'https://github.com/acme-demo/project-dashboard/issues/102'
  },
  {
    id: 103,
    title: 'Improve dashboard accessibility',
    state: 'open',
    project_status: 'Developer review',
    progress_percent: 80,
    target_date: '2099-08-10',
    parent_epic: 101,
    assignee: 'developer-a',
    url: 'https://github.com/acme-demo/project-dashboard/issues/103'
  }
];

const reportService = new ReportService(new MockGithubService());

const leaderReport = reportService.generateLeaderReport(mockTickets);
assert.match(leaderReport, /Repository: acme-demo\/project-dashboard/);
assert.match(leaderReport, /Overall progress: 50% \(1\/2 tasks done\)/);
assert.match(leaderReport, /Add notification preferences: Done 100%/);

const pmoReport = reportService.generatePMOReport(mockTickets);
assert.match(pmoReport, /リポジトリ: acme-demo\/project-dashboard/);
assert.match(pmoReport, /Improve dashboard accessibility/);

const filtered = reportService.filterTickets(mockTickets, {
  status: ['In progress']
});
assert.equal(filtered.length, 1);
assert.equal(filtered[0].id, 101);

console.log('All report-service smoke tests passed.');
