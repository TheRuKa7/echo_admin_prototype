import { Component, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApprovalItem } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-approvals',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-head">
      <div>
        <h1>Four-Eyes Credit Approvals</h1>
        <p>Manual minute grants above 1,000 minutes and all clawbacks require a second reviewer (requester cannot self-approve).</p>
      </div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-head"><h3>Pending & Decided Requests ({{ store.state().approvals.length }})</h3></div>
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Organization</th><th>Adjustment</th><th>Reason</th><th>Requested By</th><th>Status</th><th class="r">Decision</th></tr></thead>
          <tbody>
            @for (a of store.state().approvals; track a.id) {
              <tr>
                <td><a [routerLink]="['/orgs', a.orgId]"><b>{{ store.orgName(a.orgId) }}</b></a></td>
                <td>
                  <span class="pill" [class.pill-green]="a.kind === 'manual_grant'" [class.pill-red]="a.kind === 'clawback'">
                    {{ a.kind === 'manual_grant' ? '+' : '-' }}{{ store.fmtNum(a.minutes) }} min
                  </span>
                </td>
                <td class="sec">{{ a.reason }}</td>
                <td>{{ a.requesterName }}</td>
                <td>
                  <span class="pill" [class.pill-amber]="a.status === 'pending'" [class.pill-green]="a.status === 'approved'" [class.pill-red]="a.status === 'rejected'">
                    {{ a.status }}
                  </span>
                  @if (a.decidedByName) {
                    <div class="muted" style="font-size:11px">by {{ a.decidedByName }}</div>
                  }
                </td>
                <td class="r">
                  @if (a.status === 'pending') {
                    <button
                      class="btn btn-sm btn-primary"
                      [disabled]="!canDecide(a)"
                      [title]="decideTip(a)"
                      (click)="openDecide(a, 'approved')"
                    >Approve</button>
                    <button
                      class="btn btn-sm btn-danger"
                      style="margin-left:4px"
                      [disabled]="!canDecide(a)"
                      [title]="decideTip(a)"
                      (click)="openDecide(a, 'rejected')"
                    >Reject</button>
                  } @else {
                    <span class="muted" style="font-size:12px">{{ a.decisionNote || 'Completed' }}</span>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="6"><div class="empty">No credit approvals queued.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    @if (deciding(); as d) {
      <div class="modal-backdrop" (click)="deciding.set(null)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head"><h3>{{ d.mode === 'approved' ? 'Approve' : 'Reject' }} · {{ store.orgName(d.item.orgId) }}</h3><button class="btn btn-sm" (click)="deciding.set(null)">×</button></div>
          <div class="modal-body">
            <div>Adjustment: <b>{{ d.item.kind === 'manual_grant' ? '+' : '-' }}{{ store.fmtNum(d.item.minutes) }} minutes</b></div>
            <div class="field"><label>Reviewer note (required)</label><input class="inp" [(ngModel)]="note" placeholder="Verified commercial approval" /></div>
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="deciding.set(null)">Cancel</button>
            <button class="btn" [class.btn-primary]="d.mode === 'approved'" [class.btn-danger]="d.mode === 'rejected'" [disabled]="!note.trim()" (click)="confirmDecide()">Confirm {{ d.mode }}</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ApprovalsComponent {
  readonly store = inject(MockStoreService);
  deciding = signal<{ item: ApprovalItem; mode: 'approved' | 'rejected' } | null>(null);
  note = '';

  @HostListener('document:keydown.escape')
  onEsc(): void { this.deciding.set(null); }

  canDecide(a: ApprovalItem): boolean {
    return this.store.can('approvals.decide') && a.requesterStaffId !== this.store.activeStaffId();
  }

  decideTip(a: ApprovalItem): string {
    if (!this.store.can('approvals.decide')) return this.store.whyDenied('approvals.decide');
    if (a.requesterStaffId === this.store.activeStaffId()) return 'Four-eyes rule: requester cannot approve or reject their own request.';
    return 'Review request';
  }

  openDecide(item: ApprovalItem, mode: 'approved' | 'rejected'): void {
    this.note = '';
    this.deciding.set({ item, mode });
  }

  confirmDecide(): void {
    const d = this.deciding();
    if (!d) return;
    this.store.decideApproval(d.item.id, d.mode, this.note);
    this.deciding.set(null);
  }
}
