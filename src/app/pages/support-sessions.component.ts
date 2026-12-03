import { Component, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MockStoreService } from '../data/mock-store.service';
import { OrgPickerComponent } from '../shared/org-picker.component';

@Component({
  selector: 'app-support-sessions',
  standalone: true,
  imports: [FormsModule, RouterLink, OrgPickerComponent],
  template: `
    <div class="page-head">
      <div>
        <h1>Support Sessions</h1>
        <p>Time-boxed workspace access. All test calls run here are tagged <code>billing_exempt</code>.</p>
      </div>
      <button
        class="btn btn-primary"
        [disabled]="!store.can('sessions.start')"
        [title]="store.can('sessions.start') ? 'Start timed session' : store.whyDenied('sessions.start')"
        (click)="openStart()"
      >+ Start session</button>
    </div>

    @if (store.activeSession(); as sess) {
      <div class="card card-pad" style="border-color: var(--amber-border); margin-bottom: 16px; display:grid; gap:14px">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px">
          <div>
            <span class="pill pill-amber">LIVE · {{ store.orgName(sess.orgId) }}</span>
            <h2 style="margin:5px 0 2px; font-size:16px">{{ store.orgName(sess.orgId) }}</h2>
            <div class="sec" style="font-size:12.5px">Reason: "{{ sess.reason }}" · Exempt calls this session: <b>{{ sess.testCallsRun }}</b></div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap">
            <a class="btn btn-primary" href="https://theruka7.github.io/echo_prototype/" target="_blank" rel="noopener">Open Echo ↗</a>
            <button class="btn btn-danger" (click)="store.endSupportSession()">End session</button>
          </div>
        </div>

        <div class="grid-2">
          <div class="card card-pad" style="background:var(--ds-surface-sunken)">
            <h3 style="margin:0 0 6px; font-size:13.5px">Run Exempt Test Call</h3>
            <p class="muted" style="margin:0 0 10px; font-size:12px">Logs 0 customer minutes and tracks internal vendor cost.</p>
            <div style="display:flex; gap:8px">
              <input class="inp" [(ngModel)]="testAgentName" placeholder="Agent name…" />
              <button class="btn btn-primary" (click)="runTestCall(sess.orgId)">Run call</button>
            </div>
          </div>

          <div class="card card-pad" style="background:var(--ds-surface-sunken)">
            <h3 style="margin:0 0 6px; font-size:13.5px">Create Draft Agent</h3>
            <p class="muted" style="margin:0 0 10px; font-size:12px">Provisions a template agent inside {{ store.orgName(sess.orgId) }}.</p>
            <div style="display:flex; gap:8px">
              <input class="inp" [(ngModel)]="newAgentName" placeholder="Agent name…" />
              <select class="sel" [(ngModel)]="newAgentTpl" style="max-width:170px">
                <option value="PaaS 42-col OMT Acceptance">PaaS OMT</option>
                <option value="PI Open PO Multi-Row (v2)">PI Packaging</option>
                <option value="B2B Collections Follow-up">Collections</option>
              </select>
              <button class="btn" [disabled]="!store.can('agents.build') || !newAgentName.trim()" (click)="createAgent(sess.orgId)">Create</button>
            </div>
          </div>
        </div>
      </div>
    }

    <div class="card">
      <div class="card-head"><h3>Session History</h3></div>
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Organization</th><th>Staff</th><th>Reason</th><th>TTL</th><th>Notified</th><th class="r">Exempt Calls</th><th>Status</th></tr></thead>
          <tbody>
            @for (s of store.state().sessions; track s.id) {
              <tr>
                <td><a [routerLink]="['/orgs', s.orgId]"><b>{{ store.orgName(s.orgId) }}</b></a></td>
                <td>{{ s.staffName }}</td>
                <td class="sec">{{ s.reason }}</td>
                <td class="mono">{{ s.durationMin }}m</td>
                <td>{{ s.notifyAdmins ? 'Yes' : 'No' }}</td>
                <td class="r">{{ s.testCallsRun }}</td>
                <td><span class="st"><span class="dot" [class.dot-amber]="s.status === 'active'" [class.dot-green]="s.status === 'ended'"></span>{{ s.status }}</span></td>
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
            <div class="field">
              <label>Organization</label>
              <app-org-picker mode="single" [value]="orgId()" (valueChange)="orgId.set($event)" placeholder="Search workspace…" />
            </div>
            <div class="field"><label>Reason</label><input class="inp" [(ngModel)]="reason" placeholder="e.g. Debug OMT enrichment mismatch" /></div>
            <div class="field"><label>Duration</label>
              <select class="sel" [(ngModel)]="durationMin">
                <option [value]="15">15 minutes</option>
                <option [value]="30">30 minutes</option>
                <option [value]="60">60 minutes</option>
              </select>
            </div>
            <label style="display:flex; align-items:center; gap:8px"><input type="checkbox" [(ngModel)]="notifyAdmins" /> Notify org admins by email</label>
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="showStart.set(false)">Cancel</button>
            <button class="btn btn-primary" [disabled]="!orgId() || !reason.trim()" (click)="submitStart()">Start session</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class SupportSessionsComponent {
  readonly store = inject(MockStoreService);
  showStart = signal(false);
  orgId = signal('org_pi');

  reason = '';
  durationMin: 15 | 30 | 60 = 30;
  notifyAdmins = true;

  testAgentName = 'Priya Packaging Follow-up';
  newAgentName = '';
  newAgentTpl = 'PaaS 42-col OMT Acceptance';

  @HostListener('document:keydown.escape')
  onEsc(): void { this.showStart.set(false); }

  openStart(): void { this.reason = ''; this.showStart.set(true); }
  submitStart(): void {
    this.store.startSupportSession(this.orgId(), this.reason, +this.durationMin as 15 | 30 | 60, this.notifyAdmins);
    this.showStart.set(false);
  }
  runTestCall(orgId: string): void { this.store.runExemptTestCall(orgId, this.testAgentName || 'Sample Agent', 3); }
  createAgent(orgId: string): void {
    if (!this.newAgentName.trim()) return;
    this.store.createAgentInSession(orgId, this.newAgentName, this.newAgentTpl);
    this.newAgentName = '';
  }
}
