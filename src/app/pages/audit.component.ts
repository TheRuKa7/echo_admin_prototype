import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MockStoreService } from '../data/mock-store.service';
import { OrgPickerComponent } from '../shared/org-picker.component';
import { PagerComponent } from '../shared/pager.component';

@Component({
  selector: 'app-audit',
  standalone: true,
  imports: [FormsModule, RouterLink, OrgPickerComponent, PagerComponent],
  template: `
    <div class="page-head">
      <div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap">
          <h1>Audit Log</h1>
          <span class="scale-badge">Indexed: {{ store.fmtNum(store.indexStats.auditEvents30d) }} events (30d) · ~{{ store.indexStats.queryLatencyMs }}ms</span>
        </div>
        <p>Partitioned monthly ledger · Filter by time window, action category, organization, or PII access.</p>
      </div>
      @if (store.can('audit.export')) { <button class="btn btn-primary" (click)="exportCsv()">Export CSV</button> }
    </div>

    <div class="toolbar">
      <input class="inp" [ngModel]="q()" (ngModelChange)="q.set($event); page.set(0)" placeholder="Search action, actor, or target…" />
      <select class="sel" [ngModel]="windowFilter()" (ngModelChange)="windowFilter.set($event); page.set(0)">
        <option value="all">Window: All (seeded)</option>
        <option value="24h">Window: Last 24 hours</option>
        <option value="7d">Window: Last 7 days</option>
        <option value="30d">Window: Last 30 days</option>
      </select>
      <select class="sel" [ngModel]="category()" (ngModelChange)="category.set($event); page.set(0)">
        <option value="">All categories</option>
        <option value="session">Support sessions & portal</option>
        <option value="user">Users & RBAC</option>
        <option value="org">Orgs & tenure</option>
        <option value="credits">Plans & credits</option>
        <option value="retention">Retention & legal hold</option>
        <option value="flag">Feature flags</option>
        <option value="change">Approvals & changes</option>
      </select>
      <app-org-picker mode="single" [allowAll]="true" [allowGlobal]="true" [value]="fOrg()" (valueChange)="fOrg.set($event); page.set(0)" placeholder="Filter organization…" />
      <label style="display:flex; align-items:center; gap:6px; font-size:12.5px">
        <input type="checkbox" [ngModel]="onlyPii()" (ngModelChange)="onlyPii.set($event); page.set(0)" />
        PII viewed only
      </label>
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>When</th><th>Actor</th><th>Role</th><th>Org ID</th><th>Action</th><th>Target</th><th>Reason</th><th>PII</th></tr></thead>
          <tbody>
            @for (a of paged(); track a.id) {
              <tr>
                <td class="mono muted">{{ a.timestamp.slice(5, 19).replace('T', ' ') }}</td>
                <td>{{ store.maskEmail(a.actor) }}</td>
                <td><span class="pill">{{ a.actorRole }}</span></td>
                <td>
                  @if (a.orgId === 'global') { <span>Global</span> }
                  @else { <a class="mono" [routerLink]="['/orgs', a.orgId]">{{ a.orgId }}</a> }
                </td>
                <td class="mono">{{ a.action }}</td>
                <td class="wrap-cell">{{ a.target }}</td>
                <td class="sec wrap-cell">{{ a.reason }}</td>
                <td>@if (a.piiViewed) { <span class="pill pill-amber">PII</span> } @else { — }</td>
              </tr>
            } @empty {
              <tr><td colspan="8"><div class="empty">No matching audit entries.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pager [total]="filtered().length" [page]="page()" [pageSize]="pageSize()" (pageChange)="page.set($event)" (pageSizeChange)="pageSize.set($event)" />
    </div>
  `,
  styles: [`
    table.tbl th, table.tbl td { padding: 8px 8px; font-size: 12px; }
    .wrap-cell { max-width: 190px; white-space: normal; word-break: break-word; }
  `],
})
export class AuditComponent {
  readonly store = inject(MockStoreService);
  q = signal('');
  fOrg = signal('');
  windowFilter = signal<'all' | '24h' | '7d' | '30d'>('all');
  category = signal('');
  onlyPii = signal(false);
  page = signal(0);
  pageSize = signal(15);

  readonly filtered = computed(() => {
    const query = this.q().trim().toLowerCase();
    const win = this.windowFilter();
    const cat = this.category();
    const cutoff =
      win === '24h' ? Date.now() - 86_400_000 : win === '7d' ? Date.now() - 7 * 86_400_000 : win === '30d' ? Date.now() - 30 * 86_400_000 : 0;

    return this.store.state().audit.filter((a) => {
      if (this.fOrg() && a.orgId !== this.fOrg()) return false;
      if (this.onlyPii() && !a.piiViewed) return false;
      if (cutoff && Date.parse(a.timestamp) < cutoff) return false;
      if (cat) {
        if (cat === 'session' && !a.action.startsWith('support_session') && !a.action.startsWith('customer_portal')) return false;
        if (cat === 'user' && !a.action.startsWith('user.')) return false;
        if (cat === 'org' && !a.action.startsWith('org.') && !a.action.startsWith('org.bulk')) return false;
        if (cat === 'credits' && !a.action.startsWith('credits.') && !a.action.startsWith('plan.') && !a.action.includes('plan')) return false;
        if (cat === 'retention' && !a.action.startsWith('retention.') && !a.action.includes('legal_hold')) return false;
        if (cat === 'flag' && !a.action.startsWith('feature_flag')) return false;
        if (cat === 'change' && !a.action.startsWith('change.')) return false;
      }
      if (query && !`${a.actor} ${a.action} ${a.target} ${a.reason} ${a.orgId}`.toLowerCase().includes(query)) return false;
      return true;
    });
  });

  readonly paged = computed(() => {
    const s = this.page() * this.pageSize();
    return this.filtered().slice(s, s + this.pageSize());
  });

  exportCsv(): void {
    this.store.downloadCsv(
      'echo_admin_audit_log.csv',
      ['Timestamp', 'Actor', 'Role', 'Org', 'Action', 'Target', 'Reason', 'PII Viewed'],
      this.filtered().map((a) => [a.timestamp, a.actor, a.actorRole, a.orgId, a.action, a.target, a.reason, a.piiViewed])
    );
  }
}
