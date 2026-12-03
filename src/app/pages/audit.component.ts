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
        <h1>Audit Log</h1>
        <p>Immutable log of all staff actions, session launches, credit changes, and PII views.</p>
      </div>
      <button class="btn btn-primary" [disabled]="!store.can('audit.export')" (click)="exportCsv()">Export CSV</button>
    </div>

    <div class="toolbar">
      <input class="inp" [ngModel]="q()" (ngModelChange)="q.set($event); page.set(0)" placeholder="Search action, actor, or target…" />
      <app-org-picker mode="single" [allowAll]="true" [allowGlobal]="true" [value]="fOrg()" (valueChange)="fOrg.set($event); page.set(0)" placeholder="Filter organization…" />
      <label style="display:flex; align-items:center; gap:6px; font-size:12.5px">
        <input type="checkbox" [ngModel]="onlyPii()" (ngModelChange)="onlyPii.set($event); page.set(0)" />
        PII viewed only
      </label>
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>When</th><th>Actor</th><th>Role</th><th>Organization</th><th>Action</th><th>Target</th><th>Reason</th><th>PII</th></tr></thead>
          <tbody>
            @for (a of paged(); track a.id) {
              <tr>
                <td class="mono muted">{{ a.timestamp.slice(5, 19).replace('T', ' ') }}</td>
                <td>{{ store.maskEmail(a.actor) }}</td>
                <td><span class="pill">{{ a.actorRole }}</span></td>
                <td>
                  @if (a.orgId === 'global') { <span>Global</span> }
                  @else { <a [routerLink]="['/orgs', a.orgId]">{{ a.orgName }}</a> }
                </td>
                <td class="mono">{{ a.action }}</td>
                <td>{{ a.target }}</td>
                <td class="sec">{{ a.reason }}</td>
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
})
export class AuditComponent {
  readonly store = inject(MockStoreService);
  q = signal('');
  fOrg = signal('');
  onlyPii = signal(false);
  page = signal(0);
  pageSize = signal(15);

  readonly filtered = computed(() => {
    const query = this.q().trim().toLowerCase();
    return this.store.state().audit.filter((a) => {
      if (this.fOrg() && a.orgId !== this.fOrg()) return false;
      if (this.onlyPii() && !a.piiViewed) return false;
      if (query && !`${a.actor} ${a.action} ${a.target} ${a.reason} ${a.orgName}`.toLowerCase().includes(query)) return false;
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
      this.filtered().map((a) => [a.timestamp, a.actor, a.actorRole, a.orgName, a.action, a.target, a.reason, a.piiViewed])
    );
  }
}
