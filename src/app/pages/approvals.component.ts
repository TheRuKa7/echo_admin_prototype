import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApprovalItem } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';

const KIND_LABELS: Record<ApprovalItem['kind'], string> = {
  org_status: 'Org status',
  org_settings: 'Org settings',
  org_access: 'Access tenure',
  org_addons: 'Add-ons & seats',
  bulk_org_access: 'Bulk tenure',
  plan_assign: 'Plan assignment',
  plan_save: 'Plan catalog',
  user_role: 'User role',
  user_status: 'User status',
  user_add: 'Add user',
  user_remove: 'Remove user',
};

@Component({
  selector: 'app-approvals',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-head">
      <div>
        <h1>Approvals</h1>
        <p>Changes raised by admins, account managers and developers. A super admin gives the final confirmation; an admin can add a first review.</p>
      </div>
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Request</th><th>Type</th><th>Org ID</th><th>Raised by</th><th>Raised</th><th>Status</th><th class="r"></th></tr></thead>
          <tbody>
            @for (a of list(); track a.id) {
              <tr>
                <td>
                  <b>{{ a.summary }}</b>
                  @if (a.priorApprovals.length) { <div class="muted" style="font-size:11.5px">Reviewed by {{ a.priorApprovals[0].byEmail }}</div> }
                </td>
                <td><span class="pill">{{ kindLabels[a.kind] }}</span></td>
                <td>@if (a.orgId === 'global') { <span class="muted">—</span> } @else { <a class="mono" [routerLink]="['/orgs', a.orgId]">{{ a.orgId }}</a> }</td>
                <td class="mono">{{ a.requesterEmail }}</td>
                <td class="mono muted">{{ a.requestedAt.slice(5, 16).replace('T', ' ') }}</td>
                <td>
                  <span class="st">
                    <span class="dot" [class.dot-amber]="a.status === 'pending'" [class.dot-green]="a.status === 'approved'" [class.dot-red]="a.status === 'rejected'"></span>
                    {{ a.status === 'pending' && a.priorApprovals.length ? 'awaiting super admin' : a.status }}
                  </span>
                </td>
                <td class="r">
                  @if (store.canDecide(a)) {
                    <button class="btn btn-sm btn-primary" (click)="open(a, 'approved')">Approve</button>
                    <button class="btn btn-sm btn-danger" style="margin-left:4px" (click)="open(a, 'rejected')">Reject</button>
                  } @else {
                    <button class="btn btn-sm" (click)="open(a, null)">View</button>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7"><div class="empty">No change requests.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    @if (preview(); as p) {
      <div class="modal-backdrop" (click)="preview.set(null)">
        <div class="modal" style="max-width:560px" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>{{ p.mode === 'approved' ? 'Approve request' : p.mode === 'rejected' ? 'Reject request' : 'Request details' }}</h3>
            <button class="btn btn-sm" (click)="preview.set(null)">×</button>
          </div>
          <div class="modal-body" style="display:grid; gap:12px">
            <div><b>{{ p.item.summary }}</b> <span class="pill" style="margin-left:6px">{{ kindLabels[p.item.kind] }}</span></div>
            <div class="kv"><span>Org ID</span><span class="mono">{{ p.item.orgId === 'global' ? 'All orgs (catalog)' : p.item.orgId }}</span></div>
            <div class="kv"><span>Raised by</span><span class="mono">{{ p.item.requesterEmail }}</span></div>
            <div class="kv"><span>Raised at</span><span class="mono">{{ fmt(p.item.requestedAt) }}</span></div>
            <div class="kv"><span>Reason</span><span>{{ p.item.reason || '—' }}</span></div>

            <table class="tbl">
              <thead><tr><th>Field</th><th>Current</th><th>After approval</th></tr></thead>
              <tbody>
                @for (d of p.item.diff; track d.field) {
                  <tr><td>{{ d.field }}</td><td class="muted">{{ d.from || '—' }}</td><td><b>{{ d.to }}</b></td></tr>
                }
              </tbody>
            </table>

            @if (p.item.priorApprovals.length) {
              <div class="callout">
                <div>
                  <b>Earlier review</b>
                  @for (x of p.item.priorApprovals; track x.at) {
                    <div style="font-size:12.5px">Approved by <span class="mono">{{ x.byEmail }}</span> on {{ fmt(x.at) }}{{ x.note ? ' · “' + x.note + '”' : '' }}</div>
                  }
                </div>
              </div>
            }
            @if (p.item.status !== 'pending') {
              <div class="callout"><span>{{ p.item.status }} by <span class="mono">{{ p.item.decidedByEmail }}</span> on {{ fmt(p.item.decidedAt || '') }}{{ p.item.decisionNote ? ' · “' + p.item.decisionNote + '”' : '' }}</span></div>
            }
            @if (p.mode) {
              @if (p.mode === 'approved' && !store.isSuperAdmin()) {
                <div class="callout callout-warn"><span>Your approval is a first review; a super admin confirms before anything changes.</span></div>
              }
              <div class="field"><label>Note {{ p.mode === 'rejected' ? '(required)' : '(optional)' }}</label><input class="inp" [(ngModel)]="note" /></div>
            }
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="preview.set(null)">Close</button>
            @if (p.mode) {
              <button class="btn" [class.btn-primary]="p.mode === 'approved'" [class.btn-danger]="p.mode === 'rejected'" [disabled]="p.mode === 'rejected' && !note.trim()" (click)="confirm()">
                {{ p.mode === 'approved' ? (store.isSuperAdmin() ? 'Approve and apply' : 'Approve for super admin') : 'Reject' }}
              </button>
            }
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .kv { display: grid; grid-template-columns: 100px 1fr; gap: 10px; font-size: 13px; }
    .kv > span:first-child { color: var(--ds-text-muted); }
  `],
})
export class ApprovalsComponent {
  readonly store = inject(MockStoreService);
  readonly kindLabels = KIND_LABELS;
  preview = signal<{ item: ApprovalItem; mode: 'approved' | 'rejected' | null } | null>(null);
  note = '';

  /** Pending first, then newest. */
  readonly list = computed(() =>
    [...this.store.state().approvals].sort((a, b) =>
      a.status === b.status ? b.requestedAt.localeCompare(a.requestedAt) : a.status === 'pending' ? -1 : b.status === 'pending' ? 1 : 0
    )
  );

  @HostListener('document:keydown.escape')
  onEsc(): void { this.preview.set(null); }

  open(item: ApprovalItem, mode: 'approved' | 'rejected' | null): void {
    this.note = '';
    this.preview.set({ item, mode });
  }

  confirm(): void {
    const p = this.preview();
    if (!p?.mode) return;
    this.store.decideApproval(p.item.id, p.mode, this.note);
    this.preview.set(null);
  }

  fmt(iso: string): string {
    return iso ? iso.slice(0, 16).replace('T', ' ') : '—';
  }
}
