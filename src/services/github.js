const { Octokit } = require('octokit');

class GithubService {
  constructor(token, repoUrl, projectId = null, statusFieldId = null, statusOptions = null) {
    this.token = token;
    this.repoUrl = repoUrl;
    this.projectId = projectId;
    this.statusFieldId = statusFieldId;
    this.statusOptions = statusOptions;
    this.octokit = new Octokit({ auth: token });

    const match = repoUrl.match(/github\.com\/([^/]+)\/([^/]+)/);
    if (match) {
      this.owner = match[1];
      this.repo = match[2];
    } else {
      throw new Error('Invalid GitHub repository URL');
    }
  }

  async testConnection() {
    try {
      await this.octokit.rest.repos.get({
        owner: this.owner,
        repo: this.repo
      });
      return true;
    } catch (error) {
      return false;
    }
  }

  async fetchLabels() {
    try {
      const labels = await this.octokit.paginate('GET /repos/{owner}/{repo}/labels', {
        owner: this.owner,
        repo: this.repo,
        per_page: 100
      });
      return labels.map(l => ({ name: l.name, color: l.color, description: l.description }));
    } catch (error) {
      throw new Error(`Failed to fetch labels: ${error.message}`);
    }
  }

  async fetchProjects() {
    const projects = [];

    // Query projects linked to the repository.
    try {
      const data = await this.octokit.graphql(`
        query($owner: String!, $repo: String!) {
          repository(owner: $owner, name: $repo) {
            projectsV2(first: 50) {
              nodes { id title number }
            }
          }
        }
      `, { owner: this.owner, repo: this.repo });
      for (const node of data.repository?.projectsV2?.nodes || []) {
        projects.push({ id: node.id, title: node.title, number: node.number });
      }
    } catch { /* skip */ }

    // Queries organization-owned projects if owner is an org
    try {
      const data = await this.octokit.graphql(`
        query($owner: String!) {
          organization(login: $owner) {
            projectsV2(first: 50) {
              nodes { id title number }
            }
          }
        }
      `, { owner: this.owner });
      const seen = new Set(projects.map(p => p.id));
      for (const node of data.organization?.projectsV2?.nodes || []) {
        if (!seen.has(node.id)) {
          projects.push({ id: node.id, title: node.title, number: node.number });
        }
      }
    } catch { /* owner is not an organization — skip */ }

    return projects;
  }

  async fetchProjectStatusField(projectId) {
    try {
      const data = await this.octokit.graphql(`
        query($projectId: ID!) {
          node(id: $projectId) {
            ... on ProjectV2 {
              fields(first: 20) {
                nodes {
                  ... on ProjectV2SingleSelectField {
                    id
                    name
                    options { id name }
                  }
                }
              }
            }
          }
        }
      `, { projectId });

      const fields = data.node?.fields?.nodes || [];
      const statusField = fields.find(f => f.name === 'Status');
      if (!statusField) return { fieldId: null, options: [] };

      return {
        fieldId: statusField.id,
        options: statusField.options.map(o => o.name)
      };
    } catch (error) {
      throw new Error(`Failed to fetch project status field: ${error.message}`);
    }
  }

  async fetchProjectItems() {
    if (!this.projectId || !this.statusFieldId) return [];

    try {
      let allItems = [];
      let cursor = null;
      let hasNext = true;

      while (hasNext) {
        const query = cursor
          ? `query($projectId: ID!, $cursor: String!) {
              node(id: $projectId) {
                ... on ProjectV2 {
                  items(first: 100, after: $cursor) {
                    nodes {
                      content {
                        ... on Issue { number }
                        ... on PullRequest { number }
                      }
                      fieldValues(first: 20) {
                        nodes {
                          ... on ProjectV2ItemFieldSingleSelectValue {
                            name
                            field { ... on ProjectV2SingleSelectField { id } }
                          }
                          ... on ProjectV2ItemFieldDateValue {
                            date
                          }
                        }
                      }
                    }
                    pageInfo { hasNextPage endCursor }
                  }
                }
              }
            }`
          : `query($projectId: ID!) {
              node(id: $projectId) {
                ... on ProjectV2 {
                  items(first: 100) {
                    nodes {
                      content {
                        ... on Issue { number }
                        ... on PullRequest { number }
                      }
                      fieldValues(first: 20) {
                        nodes {
                          ... on ProjectV2ItemFieldSingleSelectValue {
                            name
                            field { ... on ProjectV2SingleSelectField { id } }
                          }
                          ... on ProjectV2ItemFieldDateValue {
                            date
                          }
                        }
                      }
                    }
                    pageInfo { hasNextPage endCursor }
                  }
                }
              }
            }`;

        const vars = cursor ? { projectId: this.projectId, cursor } : { projectId: this.projectId };
        const data = await this.octokit.graphql(query, vars);
        const items = data.node?.items?.nodes || [];
        const pageInfo = data.node?.items?.pageInfo;

        for (const item of items) {
          if (!item.content || !item.content.number) continue;
          const statusValue = (item.fieldValues?.nodes || []).find(
            v => v && v.field && v.field.id === this.statusFieldId
          );
          const dateValue = (item.fieldValues?.nodes || []).find(
            v => v && v.date
          );
          allItems.push({
            issueNumber: item.content.number,
            status: statusValue?.name || null,
            target_date: dateValue?.date || null
          });
        }

        hasNext = pageInfo?.hasNextPage || false;
        cursor = pageInfo?.endCursor || null;
      }

      return allItems;
    } catch (error) {
      throw new Error(`Failed to fetch project items: ${error.message}`);
    }
  }

  mapProjectStatusToTickets(tickets, projectItems) {
    const itemMap = {};
    for (const item of projectItems) {
      itemMap[item.issueNumber] = item;
    }

    return tickets.map(t => {
      const project = itemMap[t.id];
      if (!project) return { ...t, project_status: null };
      return {
        ...t,
        project_status: project.status || null,
        target_date: project.target_date || t.target_date
      };
    });
  }

  async fetchTickets() {
    try {
      const issues = await this.octokit.paginate('GET /repos/{owner}/{repo}/issues', {
        owner: this.owner,
        repo: this.repo,
        state: 'all',
        per_page: 100
      });

      let tickets = issues
        .filter(issue => !issue.pull_request)
        .map(issue => this.parseTicket(issue));

      tickets = tickets.map(t => {
        // Use sub_issues_summary from REST API for progress
        const summary = issues.find(i => i.number === t.id)?.sub_issues_summary;
        if (summary && summary.total > 0) {
          return { ...t, progress_percent: summary.percent_completed };
        }
        return t;
      });

      if (this.projectId && this.statusFieldId) {
        const projectItems = await this.fetchProjectItems();
        tickets = this.mapProjectStatusToTickets(tickets, projectItems);
      }

      return tickets;
    } catch (error) {
      throw new Error(`Failed to fetch tickets: ${error.message}`);
    }
  }

  parseTicket(issue) {
    const body = issue.body || '';

    const progress_percent = 0;

    const targetDateMatch = body.match(/target\s+date:\s*([^\n]+)/i);
    const target_date = targetDateMatch ? targetDateMatch[1].trim() : null;

    const parent_epic = issue.parent_issue_url
      ? parseInt(issue.parent_issue_url.match(/\/(\d+)$/)?.[1] || '0') || null
      : null;

    let status_label = null;
    const issueLabels = issue.labels.map(l => l.name);

    if (issue.state === 'closed') {
      status_label = 'done';
    } else {
      status_label = issueLabels.find(l =>
        l.toLowerCase().includes('progress') ||
        l.toLowerCase().includes('wip') ||
        l.toLowerCase().includes('in progress')
      ) || null;
    }

    if (!status_label) {
      status_label = issueLabels.find(l =>
        l.toLowerCase().includes('review') ||
        l.toLowerCase().includes('pr') ||
        l.toLowerCase().includes('pending')
      ) || null;
    }

    if (!status_label) {
      status_label = issueLabels.find(l =>
        l.toLowerCase().includes('blocked') ||
        l.toLowerCase().includes('stuck')
      ) || null;
    }

    return {
      id: issue.number,
      title: issue.title,
      state: issue.state,
      status_label: status_label || 'unknown',
      project_status: null,
      progress_percent,
      target_date,
      parent_epic,
      assignee: issue.assignee?.login || null,
      url: issue.html_url,
      labels: issueLabels
    };
  }
}

module.exports = { GithubService };
