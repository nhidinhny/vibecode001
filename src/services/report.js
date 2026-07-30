class ReportService {
  constructor(githubService) {
    this.githubService = githubService;
  }

  filterTickets(tickets, filter = {}) {
    let filtered = [...tickets];

    if (filter.status && filter.status.length > 0) {
      filtered = filtered.filter(t => filter.status.includes(t.project_status));
    }

    if (filter.assignee && filter.assignee.length > 0) {
      filtered = filtered.filter(t => filter.assignee.includes(t.assignee));
    }

    if (filter.dateFrom && filter.dateTo) {
      filtered = filtered.filter(t => {
        if (!t.target_date) return false;
        const date = this.parseDate(t.target_date);
        return date >= this.parseDate(filter.dateFrom) && date <= this.parseDate(filter.dateTo);
      });
    }

    return filtered;
  }

  generateLeaderReport(tickets) {
    const epics = this.buildEpicTree(tickets);
    const overallStatus = this.calculateOverallStatus(epics, tickets);

    const totalTasks = tickets.filter(t => t.parent_epic).length;
    const doneTasks = tickets.filter(t => t.parent_epic && t.project_status === 'Done').length;
    const overallProgress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

    let report = 'Github Report Generator — Report to Leaders\n';
    report += `Date: ${this.formatDate(new Date())}\n`;
    report += `Repository: ${this.githubService.owner}/${this.githubService.repo}\n\n`;

    report += `Overall status: ${overallStatus}\n`;
    report += `Overall progress: ${overallProgress}% (${doneTasks}/${totalTasks} tasks done)\n\n`;
    report += 'Tasks progress:\n';

    for (const epic of epics) {
      report += this.formatEpicNode(epic, tickets, 0);
    }

    return report;
  }

  generatePMOReport(tickets) {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const todayProgress = tickets.filter(t =>
      t.project_status && ['In progress', 'Developer review'].includes(t.project_status)
    );

    const tomorrowPlan = tickets.filter(t => {
      if (!t.target_date) return false;
      const tDate = this.parseDate(t.target_date);
      return tDate.toDateString() === tomorrow.toDateString();
    });

    const overallStatus = this.calculateScheduleStatus(tickets, today);

    let report = 'GitHub チケットレポート — Report to PMO\n';
    report += `日付: ${this.formatDate(today)}\n`;
    report += `リポジトリ: ${this.githubService.owner}/${this.githubService.repo}\n\n`;

    report += '■ 本日の進捗\n';
    if (todayProgress.length === 0) {
      report += '*(本日進行中のタスクはありません)*\n';
    } else {
      for (const ticket of todayProgress) {
        const jpStatus = ticket.project_status === 'In progress' ? '対応中' : 'レビュー中';
        report += `* [#${ticket.id}] ${ticket.title}\n`;
        report += `  - 進捗: ${jpStatus}\n`;
      }
    }

    report += '\n■ 明日の予定\n';
    if (tomorrowPlan.length === 0) {
      report += '*(明日の予定タスクはありません)*\n';
    } else {
      for (const ticket of tomorrowPlan) {
        const tProgress = ticket.progress_percent || 0;
        report += `* [#${ticket.id}] ${ticket.title}\n`;
        report += `  - 進捗: ${ticket.project_status || ticket.status_label} ${tProgress}%\n`;
        report += `  - 見込み: ${ticket.target_date}\n`;
      }
    }

    report += `\n■ 全体スケジュール: ${overallStatus}\n`;
    report += '■ 相談事項・懸念点: なし\n';

    return report;
  }

  buildEpicTree(tickets) {
    // Find root epics (no parent)
    const epics = tickets.filter(t => !t.parent_epic);
    return epics;
  }

  formatEpicNode(epic, allTickets, indent = 0) {
    const children = allTickets.filter(t => t.parent_epic === epic.id);

    const epicProgress = epic.progress_percent || 0;
    const targetStr = epic.target_date ? ` (${epic.target_date})` : '';
    const progressStr = epicProgress > 0 ? ` ${epicProgress}%` : '';

    let output = ' '.repeat(indent) + `${epic.title}${progressStr}${targetStr}\n`;

    for (const child of children) {
      const childProgress = child.progress_percent || 0;
      const childProgressStr = childProgress > 0 ? ` ${childProgress}%` : '';
      const childPrefix = ' '.repeat(indent + 2) + `+ ${child.title}: ${child.project_status || child.status_label}${childProgressStr}`;
      const childTarget = child.target_date ? ` (Target: ${child.target_date})` : '';
      output += childPrefix + childTarget + '\n';
    }

    return output;
  }

  calculateOverallStatus(epics, allTickets) {
    const overdue = allTickets.filter(t => {
      if (!t.target_date || t.project_status === 'Done') return false;
      const tDate = this.parseDate(t.target_date);
      return tDate < new Date();
    });

    if (overdue.length === 0) return 'On-schedule';
    if (overdue.length <= 2) return 'At-risk';
    return 'Delayed';
  }

  calculateScheduleStatus(tickets, today) {
    const overdue = tickets.filter(t => {
      if (!t.target_date || t.project_status === 'Done') return false;
      const tDate = this.parseDate(t.target_date);
      return tDate < today;
    });

    if (overdue.length === 0) return '予定通り';
    if (overdue.length <= 2) return '要注意';
    return '遅延';
  }

  parseDate(dateStr) {
    // Parse formats like "July.20", "July.end", "2026.July.15", "2026-07-23"
    if (!dateStr) return null;

    // Try YYYY-MM-DD format (from GitHub Project Date field)
    if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
      const parts = dateStr.split('-');
      return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    }

    // Try YYYY.Month.DD format
    if (dateStr.match(/\d{4}\.\w+\.\d+/)) {
      const parts = dateStr.split('.');
      const year = parseInt(parts[0]);
      const month = this.parseMonth(parts[1]);
      const day = parseInt(parts[2]);
      return new Date(year, month, day);
    }

    // Try Month.DD format (assume current year)
    if (dateStr.match(/\w+\.\d+/)) {
      const parts = dateStr.split('.');
      const month = this.parseMonth(parts[0]);
      const day = parseInt(parts[1]);
      const now = new Date();
      return new Date(now.getFullYear(), month, day);
    }

    return null;
  }

  parseMonth(monthStr) {
    const months = {
      'january': 0, 'february': 1, 'march': 2, 'april': 3, 'may': 4, 'june': 5,
      'july': 6, 'august': 7, 'september': 8, 'october': 9, 'november': 10, 'december': 11
    };
    return months[monthStr.toLowerCase()] || 0;
  }

  formatDate(date) {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${date.getFullYear()}.${monthNames[date.getMonth()]}.${date.getDate()}`;
  }
}

module.exports = { ReportService };
