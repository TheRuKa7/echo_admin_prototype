import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-retention',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="page-head">
      <div>
        <h1>Data Retention & Artifact Expiry</h1>
        <p>Global default TTLs, per-organization retention overrides, Legal Hold locks, and automated purge history.</p>
      </div>
    </div>

    <div class="callout" style="margin-bottom:16px">
      <span><b>Global Baseline Policy:</b> Recordings 90d · Transcripts 180d · Uploaded Sheets 30d · Exports 30d · Call Outputs 180d. Edit per-org overrides on each organization's Data retention tab.</span>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-head"><h3>Organization Retention Policies</h3></div>
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Organization</th><th>Recordings</th><th>Transcripts</th><th>Uploads</th><th>Exports</th><th>Outputs</th><th>Legal Hold</th><th>Updated</th><th></th></tr></thead>
          <tbody>
            @for (r of store.state().retentionPolicies; track r.orgId) {
              <tr>
                <td><a [routerLink]="['/orgs', r.orgId]"><b>{{ store.orgName(r.orgId) }}</b></a></td>
                <td class="mono">{{ r.recordingsDays }}d</td>
                <td class="mono">{{ r.transcriptsDays }}d</td>
                <td class="mono">{{ r.uploadsDays }}d</td>
                <td class="mono">{{ r.exportsDays }}d</td>
                <td class="mono">{{ r.callOutputsDays }}d</td>
                <td>
                  <span class="pill" [class.pill-red]="r.legalHold" [class.pill-green]="!r.legalHold">{{ r.legalHold ? 'LEGAL HOLD' : 'Normal' }}</span>
                </td>
                <td class="mono muted">{{ r.updatedAt }}</td>
                <td class="r"><a class="btn btn-sm" [routerLink]="['/orgs', r.orgId]">Configure</a></td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h3>Purge Jobs Log</h3></div>
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Run Time</th><th>Organization</th><th>Summary</th><th class="r">Items Deleted</th><th>Triggered By</th><th>Status</th></tr></thead>
          <tbody>
            @for (j of store.state().purgeJobs; track j.id) {
              <tr>
                <td class="mono muted">{{ j.runAt.slice(0, 16).replace('T', ' ') }}</td>
                <td><a [routerLink]="['/orgs', j.orgId]"><b>{{ j.orgName }}</b></a></td>
                <td class="sec">{{ j.artifactsSummary }}</td>
                <td class="r mono">{{ store.fmtNum(j.itemsDeleted) }}</td>
                <td>{{ j.scheduledBy }}</td>
                <td>
                  <span class="pill" [class.pill-green]="j.status === 'completed'" [class.pill-red]="j.status === 'blocked_legal_hold'">{{ j.status }}</span>
                </td>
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
}
