import { Component, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-support-sessions',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-head">
      <div>
        <h1>Support Sessions & Exempt Calling</h1>
        <p>Time-boxed troubleshooting access into customer workspaces. All calls inside a session are tagged <code>billing_exempt</code> (0 customer minutes deducted).</p>
      </div>
      <div class="head-actions">
        <button
          class="btn btn-primary"
          [disabled]="!store.can('sessions.start')"
          [title]="store.can('sessions.start') ? 'Start a timed support session' : store.whyDenied('sessions.start')"
          (click)="openStart()"
        >+ Start support session</button>
      </div>
    </div>

    @if (store.activeSession(); as sess) {
      <div class="card card-pad" style="border-color: var(--amber-border); margin-bottom: 18px; display:grid; gap:14px">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px">
          <div>
            <span class="pill pill-amber">LIVE SESSION · {{ store.orgName(sess.orgId) }}</span>
            <h2 style="margin:6px 0 2px; font-size:16px">Troubleshooting workspace: {{ store.orgName(sess.orgId) }}</h2>
            <div class="sec" style="font-size:12.5px">Reason: "{{ sess.reason }}" · Test calls logged this session: <b>{{ sess.testCallsRun }}</b></div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap">
            <a class="btn btn-primary" href="https://theruka7.github.io/echo_prototype/" target="_blank" rel="noopener">Open workspace in Echo ↗</a>
            <button class="btn btn-danger" (click)="store.endSupportSession()">End session</button>
          </div>
        </div>

        <div class="grid-2">
          <div class="card card-pad" style="background:var(--ds-surface-sunken)">
            <h3 style="margin:0 0 8px; font-size:13.5px">Run Exempt Test Call</h3>
            <p class="muted" style="margin:0 0 10px; font-size:12px">Simulates a 3-minute diagnostic dial in {{ store.orgName(sess.orgId) }}. Logs an <code>exempt_usage</code> ledger entry with <b>0 customer min</b> and records internal Cognilix cost.</p>
            <div style="display:flex; gap:8px">
              <input class="inp" [(ngModel)]="testAgentName" placeholder="Agent name (e.g. Priya Packaging Follow-up)" />
              <button class="btn btn-primary" (click)="runTestCall(sess.orgId)">Run test call</button>
            </div>
          </div>

          <div class="card card-pad" style="background:var(--ds-surface-sunken)">
            <h3 style="margin:0 0 8px; font-size:13.5px">Create Agent for Customer</h3>
            <p class="muted" style="margin:0 0 10px; font-size:12px">Provisions a draft vertical agent inside {{ store.orgName(sess.orgId) }} for the customer team to test and publish.</p>
            <div style="display:grid; gap:8px">
              <div style="display:flex; gap:8px">
                <input class="inp" [(ngModel)]="newAgentName" placeholder="e.g. Vendor Dispatch Reminder v2" />
                <select class="sel" [(ngModel)]="newAgentTpl" style="max-width:190px">
                  <option value="PaaS 42-col OMT Acceptance">PaaS OMT Acceptance</option>
                  <option value="PI Open PO Multi-Row (v2)">PI Multi-Row Packaging</option>
                  <option value="B2B Collections Follow-up">Collections Follow-up</option>
                </select>
              </div>
              <button
                class="btn"
                [disabled]="!store.can('agents.build') || !newAgentName.trim()"
                [title]="store.can('agents.build') ? 'Create draft agent' : store.whyDenied('agents.build')"
                (click)="createAgent(sess.orgId)"
              >+ Create agent for {{ store.orgName(sess.orgId) }}</button>
            </div>
          </div>
        </div>
      </div>
    }

    <div class="card">
      <div class="card-head"><h3>Support Session History</h3></div>
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Organization</th><th>Staff Member</th><th>Reason</th><th>Duration</th><th>Notified Admins</th><th>Exempt Calls</th><th>Status</th></tr></thead>
          <tbody>
            @for (s of store.state().sessions; track s.id) {
              <tr>
                <td><a [routerLink]="['/orgs', s.orgId]"><b>{{ store.orgName(s.orgId) }}</b></a></td>
                <td>{{ s.staffName }}</td>
                <td class="sec">{{ s.reason }}</td>
                <td class="mono">{{ s.durationMin }}m</td>
                <td>{{ s.notifyAdmins ? 'Yes' : 'No' }}</td>
                <td class="num">{{ s.testCallsRun }}</td>
                <td>
                  <span class="pill" [class.pill-amber]="s.status === 'active'" [class.pill-green]="s.status === 'ended'">{{ s.status }}</span>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    @if (showStart()) {
      <div class="modal-backdrop" (click)="showStart.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head"><h3>Start Support Session</h3><button class="btn btn-sm" (click)="showStart.set(false)">×</button></div>
          <div class="modal-body">
            <div class="field"><label>Target organization</label>
              <select class="sel" [(ngModel)]="orgId">
                @for (o of store.state().orgs; track o.id) { <option [value]="o.id">{{ o.name }} ({{ o.type }})</option> }
              </select>
            </div>
            <div class="field"><label>Reason (required for audit & customer transparency)</label><input class="inp" [(ngModel)]="reason" placeholder="e.g. Troubleshoot OMT supplier_id enrichment mismatch" /></div>
            <div class="field"><label>Session expiry</label>
              <select class="sel" [(ngModel)]="durationMin">
                <option [value]="15">15 minutes</option>
                <option [value]="30">30 minutes</option>
                <option [value]="60">60 minutes</option>
              </select>
            </div>
            <label style="display:flex; align-items:center; gap:8px"><input type="checkbox" [(ngModel)]="notifyAdmins" /> Notify customer org admins when session begins</label>
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="showStart.set(false)">Cancel</button>
            <button class="btn btn-primary" [disabled]="!reason.trim()" (click)="submitStart()">Start timed session</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class SupportSessionsComponent {
  readonly store = inject(MockStoreService);
  showStart = signal(false);

  orgId = 'org_pi';
  reason = '';
  durationMin: 15 | 30 | 60 = 30;
  notifyAdmins = true;

  testAgentName = 'Priya Packaging Follow-up';
  newAgentName = '';
  newAgentTpl = 'PaaS 42-col OMT Acceptance';

  @HostListener('document:keydown.escape')
  onEsc(): void { this.showStart.set(false); }

  openStart(): void {
    this.reason = '';
    this.showStart.set(true);
  }
  submitStart(): void {
    this.store.startSupportSession(this.orgId, this.reason, +this.durationMin as 15 | 30 | 60, this.notifyAdmins);
    this.showStart.set(false);
  }
  runTestCall(orgId: string): void {
    this.store.runExemptTestCall(orgId, this.testAgentName || 'Sample Agent', 3);
  }
  createAgent(orgId: string): void {
    if (!this.newAgentName.trim()) return;
    this.store.createAgentInSession(orgId, this.newAgentName, this.newAgentTpl);
    this.newAgentName = '';
  }
}
