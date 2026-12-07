import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-command-palette',
  standalone: true,
  imports: [FormsModule],
  template: `
    @if (store.cmdkOpen()) {
      <div class="modal-backdrop" (click)="close()">
        <div class="cmdk-box" (click)="$event.stopPropagation()">
          <div class="cmdk-top">
            <input
              class="cmdk-inp"
              [ngModel]="q()"
              (ngModelChange)="q.set($event)"
              placeholder="Jump to 4-digit org, 6-digit sub-org, 8-digit user ID, or email…"
              autofocus
            />
            <span class="pill" style="font-size:10.5px">ESC</span>
          </div>

          @if (store.isFull()) {
            <div class="cmdk-hints">
              <span><code>o:</code> Orgs</span>
              <span><code>u:</code> Users</span>
              <span><code>&gt;</code> Quick actions</span>
              <span class="muted" style="margin-left:auto">
                Indexed: {{ store.fmtNum(store.indexStats.totalOrgs) }} orgs · {{ store.fmtNum(store.indexStats.totalUsers) }} users · ~{{ store.indexStats.queryLatencyMs }}ms
              </span>
            </div>
          }

          <div class="cmdk-body">
            @if (store.isFull() && !q().trim() && store.pinnedOrgs().length) {
              <div class="cmdk-sec">★ Pinned Workspaces</div>
              @for (o of store.pinnedOrgs(); track o.id) {
                <button type="button" class="cmdk-row" (click)="go('/orgs/' + o.id)">
                  <div>
                    <span style="color:var(--warn); margin-right:6px">★</span>
                    <b class="mono">{{ o.id }}</b>
                    <span class="muted" style="margin-left:8px; font-size:12px">{{ o.name }} · {{ o.domains[0] || 'Email-only' }}</span>
                  </div>
                  <span class="pill" style="font-size:10.5px">{{ store.planName(o.planId) }}</span>
                </button>
              }
            }

            @if (store.isFull() && matchedActions().length) {
              <div class="cmdk-sec">Quick Actions</div>
              @for (act of matchedActions(); track act.id) {
                <button type="button" class="cmdk-row" (click)="runAction(act.route, act.queryParams)">
                  <div>
                    <span class="pill pill-indigo" style="font-size:10px; margin-right:7px">Action</span>
                    <b>{{ act.label }}</b>
                  </div>
                  <span class="muted" style="font-size:11.5px">{{ act.hint }}</span>
                </button>
              }
            }

            @if (matchedOrgs().length) {
              <div class="cmdk-sec">Organizations (top {{ matchedOrgs().length }})</div>
              @for (o of matchedOrgs(); track o.id) {
                <button type="button" class="cmdk-row" (click)="go('/orgs/' + o.id)">
                  <div>
                    <b class="mono">{{ o.id }}</b>
                    <span class="muted" style="margin-left:8px; font-size:12px">{{ o.name }} · {{ o.domains[0] || 'Email-only' }}</span>
                  </div>
                  <span class="pill" style="font-size:10.5px">{{ store.planName(o.planId) }}</span>
                </button>
              }
            }

            @if (matchedUsers().length) {
              <div class="cmdk-sec">Users (top {{ matchedUsers().length }})</div>
              @for (u of matchedUsers(); track u.id) {
                <button type="button" class="cmdk-row" (click)="go('/users/' + u.id)">
                  <div>
                    <b class="mono">{{ u.id }}</b>
                    @if (!store.isReadOnlyPiiMasked()) {
                      <span style="margin-left:8px; font-weight:500">{{ u.name }}</span>
                    }
                    <span class="mono muted" style="margin-left:8px">{{ store.maskEmail(u.email) }}</span>
                  </div>
                  <span class="muted" style="font-size:12px">{{ store.orgName(u.orgId) }}</span>
                </button>
              }
            }

            @if (matchedPages().length) {
              <div class="cmdk-sec">Pages</div>
              @for (p of matchedPages(); track p.path) {
                <button type="button" class="cmdk-row" (click)="go(p.path)">
                  <b>{{ p.label }}</b>
                  <span class="mono muted">{{ p.path }}</span>
                </button>
              }
            }

            @if (!matchedOrgs().length && !matchedUsers().length && !matchedPages().length && !matchedActions().length) {
              <div class="empty">No results for "{{ q() }}"</div>
            }
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .cmdk-box { width: 100%; max-width: 620px; background: var(--ds-surface-raised); border: 1px solid var(--ds-border-strong); border-radius: 12px; box-shadow: 0 24px 64px rgba(0,0,0,0.28); overflow: hidden; }
    .cmdk-top { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--ds-border); }
    .cmdk-hints { display: flex; align-items: center; gap: 12px; padding: 6px 16px; font-size: 11px; background: var(--ds-surface-sunken); border-bottom: 1px solid var(--ds-border); flex-wrap: wrap; }
    .cmdk-hints code { font-family: var(--font-mono); background: var(--ds-surface); border: 1px solid var(--ds-border); border-radius: 4px; padding: 0 4px; }
    .cmdk-inp { flex: 1; border: none; outline: none; background: transparent; font-size: 14px; color: var(--ds-text); }
    .cmdk-body { max-height: 410px; overflow-y: auto; padding: 8px; display: grid; gap: 2px; }
    .cmdk-sec { padding: 6px 10px 3px; font-size: 11px; font-weight: 650; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ds-text-muted); }
    .cmdk-row { display: flex; align-items: center; justify-content: space-between; width: 100%; text-align: left; border: none; background: transparent; padding: 8px 10px; border-radius: 7px; cursor: pointer; font-size: 13px; color: var(--ds-text); }
    .cmdk-row:hover { background: var(--admin-accent-soft); }
  `],
})
export class CommandPaletteComponent {
  readonly store = inject(MockStoreService);
  private readonly router = inject(Router);
  q = signal('');

  readonly allPages = [
    { label: 'Overview', path: '/overview' },
    { label: 'Organizations', path: '/orgs' },
    { label: 'Users (Cross-Org)', path: '/users' },
    { label: 'Support Sessions', path: '/sessions' },
    { label: 'Plans', path: '/plans' },
    { label: 'Billing & Usage', path: '/billing' },
    { label: 'Approvals', path: '/approvals' },
    { label: 'Data Retention', path: '/retention' },
    { label: 'Audit Log', path: '/audit' },
    { label: 'Staff & Roles', path: '/staff' },
    { label: 'Feature Flags (Phase 2)', path: '/flags' },
    { label: 'Product Analytics (Phase 2)', path: '/analytics' },
  ];

  get pages() {
    return this.allPages.filter((p) => this.store.routeEnabled(p.path));
  }

  readonly quickActions: { id: string; label: string; hint: string; route: string; queryParams?: Record<string, string> }[] = [
    { id: 'act_exp', label: 'Find orgs expiring ≤ 7 days', hint: 'Open Orgs filter', route: '/orgs', queryParams: { chip: 'expiring' } },
    { id: 'act_low', label: 'Find low-balance orgs (<20%)', hint: 'Open Orgs filter', route: '/orgs', queryParams: { chip: 'low' } },
    { id: 'act_mfa', label: 'Audit MFA-disabled users', hint: 'Open Users query', route: '/users', queryParams: { q: 'mfa:off' } },
    { id: 'act_apr', label: 'Review pending Change Requests', hint: 'Open Approvals', route: '/approvals', queryParams: undefined },
  ];

  readonly matchedActions = computed(() => {
    const raw = this.q().trim().toLowerCase();
    const isCmd = raw.startsWith('>');
    const term = isCmd ? raw.slice(1).trim() : raw;
    if (raw && !isCmd) return [];
    return this.quickActions
      .filter((a) => this.store.routeEnabled(a.route) && (!term || a.label.toLowerCase().includes(term)))
      .slice(0, 4);
  });

  readonly matchedOrgs = computed(() => {
    const raw = this.q().trim().toLowerCase();
    if (raw.startsWith('u:') || raw.startsWith('>')) return [];
    const query = raw.startsWith('o:') ? raw.slice(2).trim() : raw;
    const list = this.store.state().orgs.filter((o) => !query || `${o.name} ${o.domains.join(' ')} ${o.id}`.toLowerCase().includes(query));
    return list.slice(0, query ? 6 : 3);
  });

  readonly matchedUsers = computed(() => {
    const raw = this.q().trim().toLowerCase();
    if (raw.startsWith('o:') || raw.startsWith('>')) return [];
    const query = raw.startsWith('u:') ? raw.slice(2).trim() : raw;
    if (!query && !raw.startsWith('u:')) return [];
    return this.store.state().users.filter((u) => !query || `${u.id} ${u.email} ${u.name} ${u.orgId} ${u.subOrgId}`.toLowerCase().includes(query)).slice(0, 6);
  });

  readonly matchedPages = computed(() => {
    const raw = this.q().trim().toLowerCase();
    if (raw.startsWith('o:') || raw.startsWith('u:') || raw.startsWith('>')) return [];
    return this.pages.filter((p) => !raw || p.label.toLowerCase().includes(raw) || p.path.includes(raw)).slice(0, raw ? 6 : 4);
  });

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (this.store.signedIn()) {
        this.q.set('');
        this.store.cmdkOpen.set(!this.store.cmdkOpen());
      }
    } else if (e.key === 'Escape' && this.store.cmdkOpen()) {
      this.close();
    }
  }

  close(): void {
    this.store.cmdkOpen.set(false);
  }

  go(path: string): void {
    this.close();
    this.router.navigateByUrl(path);
  }

  runAction(route: string, queryParams?: Record<string, string>): void {
    this.close();
    this.router.navigate([route], queryParams ? { queryParams } : undefined);
  }
}
