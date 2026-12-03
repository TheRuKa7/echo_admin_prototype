import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-audit',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-head">
      <div>
        <h1>Immutable Audit Log</h1>
        <p>Append-only ledger of every Cognilix staff action, support session, credit change, and PII view event.</p>
      </div>
      <div class="head-actions">
        <button
          class="btn btn-primary"
          [disabled]="!store.can('audit.export')"
          [title]="store.can('audit.export') ? 'Export filtered audit trail CSV' : store.whyDenied('audit.export')"
          (click)="exportCsv()"
        >Export CSV</button>
      </div>
    </div>

    <div class="toolbar">
      <input class="inp" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Search action, target, reason or actor…" />
      <select class="sel" [ngModel]="fOrg()" (ngModelChange)="fOrg.set($event)">
        <option value="">All organizations</option>
        <option value="global">Global</option>
        @for (o of store.state().orgs; track o.id) { <option [value]="o.id">{{ o.name }}</option> }
      </select>
      <label style="display:flex; align-items:center; gap:6px; font-size:12.5px">
        <input type="checkbox" [ngModel]="onlyPii()" (ngModelChange)="onlyPii.set($event)" />
        Only PII viewed events
      </label>
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Timestamp</th><th>Actor</th><th>Role</th><th>Organization</th><th>Action</th><th>Target</th><th>Reason</th><th>PII</th></tr></thead>
          <tbody>
            @for (a of filtered(); track a.id) {
              <tr>
                <td class="mono muted">{{ a.timestamp.slice(0, 19).replace('T', ' ') }}</td>
                <td>{{ store.maskEmail(a.actor) }}</td>
                <td><span class="pill">{{ a.actorRole }}</span></td>
                <td>
                  @if (a.orgId === 'global') { <span>Global</span> }
                  @else { <a [routerLink]="['/orgs', a.orgId]">{{ a.orgName }}</a> }
                </td>
                <td class="mono">{{ a.action }}</td>
                <td>{{ a.target }}</td>
                <td class="sec">{{ a.reason }}</td>
                <td>@if (a.piiViewed) { <span class="pill pill-amber">PII viewed</span> } @else { — }</td>
              </tr>
            } @empty {
              <tr><td colspan="8"><div class="empty">No audit entries match filters.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class AuditComponent {
  readonly store = inject(MockStoreService);
  q = signal('');
  fOrg = signal('');
  onlyPii = signal(false);

  readonly filtered = computed(() => {
    const query = this.q().trim().toLowerCase();
    return this.store.state().audit.filter((a) => {
      if (this.fOrg() && a.orgId !== this.fOrg()) return false;
      if (this.onlyPii() && !a.piiViewed) return false;
      if (query && !`${a.actor} ${a.action} ${a.target} ${a.reason} ${a.orgName}`.toLowerCase().includes(query)) return false;
      return true;
    });
  });

  exportCsv(): void {
    this.store.downloadCsv(
      'echo_admin_audit_log.csv',
      ['Timestamp', 'Actor', 'Role', 'Org', 'Action', 'Target', 'Reason', 'PII Viewed'],
      this.filtered().map((a) => [a.timestamp, a.actor, a.actorRole, a.orgName, a.action, a.target, a.reason, a.piiViewed])
    );
  }
}
