import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MockStoreService } from '../data/mock-store.service';
import { PagerComponent } from '../shared/pager.component';

@Component({
  selector: 'app-retention',
  standalone: true,
  imports: [FormsModule, RouterLink, PagerComponent],
  template: `
    <div class="page-head">
      <div>
        <h1>Data Retention</h1>
        <p>Default: 90d recordings · 180d transcripts · 30d uploads/exports · Override or lock via Legal Hold.</p>
      </div>
    </div>

    <div class="toolbar">
      <input class="inp" [ngModel]="q()" (ngModelChange)="q.set($event); page.set(0)" placeholder="Filter organization…" />
      <label style="display:flex; align-items:center; gap:6px; font-size:12.5px">
        <input type="checkbox" [ngModel]="onlyHold()" (ngModelChange)="onlyHold.set($event); page.set(0)" />
        Legal Hold only
      </label>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Organization</th><th>Recordings</th><th>Transcripts</th><th>Uploads</th><th>Exports</th><th>Outputs</th><th>Legal Hold</th><th></th></tr></thead>
          <tbody>
            @for (r of paged(); track r.orgId) {
              <tr>
                <td><a [routerLink]="['/orgs', r.orgId]"><b>{{ store.orgName(r.orgId) }}</b></a></td>
                <td class="mono">{{ r.recordingsDays }}d</td>
                <td class="mono">{{ r.transcriptsDays }}d</td>
                <td class="mono">{{ r.uploadsDays }}d</td>
                <td class="mono">{{ r.exportsDays }}d</td>
                <td class="mono">{{ r.callOutputsDays }}d</td>
                <td><span class="pill" [class.pill-red]="r.legalHold" [class.pill-green]="!r.legalHold">{{ r.legalHold ? 'LEGAL HOLD' : 'Normal' }}</span></td>
                <td class="r"><a class="btn btn-sm" [routerLink]="['/orgs', r.orgId]">Edit</a></td>
              </tr>
            } @empty {
              <tr><td colspan="8"><div class="empty">No matching retention policies.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pager [total]="filtered().length" [page]="page()" [pageSize]="pageSize()" (pageChange)="page.set($event)" (pageSizeChange)="pageSize.set($event)" />
    </div>

    <div class="card">
      <div class="card-head"><h3>Recent Purge Jobs</h3></div>
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Run Time</th><th>Organization</th><th>Summary</th><th class="r">Deleted</th><th>Status</th></tr></thead>
          <tbody>
            @for (j of store.state().purgeJobs; track j.id) {
              <tr>
                <td class="mono muted">{{ j.runAt.slice(5, 16).replace('T', ' ') }}</td>
                <td><a [routerLink]="['/orgs', j.orgId]"><b>{{ j.orgName }}</b></a></td>
                <td class="sec">{{ j.artifactsSummary }}</td>
                <td class="r mono">{{ store.fmtNum(j.itemsDeleted) }}</td>
                <td><span class="pill" [class.pill-green]="j.status === 'completed'" [class.pill-red]="j.status === 'blocked_legal_hold'">{{ j.status }}</span></td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class RetentionComponent {
  readonly store = inject(MockStoreService);
  q = signal('');
  onlyHold = signal(false);
  page = signal(0);
  pageSize = signal(15);

  readonly filtered = computed(() => {
    const query = this.q().trim().toLowerCase();
    return this.store.state().retentionPolicies.filter((r) => {
      if (this.onlyHold() && !r.legalHold) return false;
      if (query && !this.store.orgName(r.orgId).toLowerCase().includes(query)) return false;
      return true;
    });
  });

  readonly paged = computed(() => {
    const s = this.page() * this.pageSize();
    return this.filtered().slice(s, s + this.pageSize());
  });
}
