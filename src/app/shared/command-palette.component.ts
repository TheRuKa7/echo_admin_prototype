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
              placeholder="Jump to organization, user email, plan, or page…"
              autofocus
            />
            <span class="pill" style="font-size:10.5px">ESC</span>
          </div>

          <div class="cmdk-body">
            @if (matchedOrgs().length) {
              <div class="cmdk-sec">Organizations (top {{ matchedOrgs().length }})</div>
              @for (o of matchedOrgs(); track o.id) {
                <button type="button" class="cmdk-row" (click)="go('/orgs/' + o.id)">
                  <div>
                    <b class="mono">{{ o.id }}</b>
                    <span class="muted" style="margin-left:8px; font-size:12px">{{ o.domains[0] }}</span>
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

            @if (!matchedOrgs().length && !matchedUsers().length && !matchedPages().length) {
              <div class="empty">No results for "{{ q() }}"</div>
            }
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .cmdk-box { width: 100%; max-width: 580px; background: var(--ds-surface-raised); border: 1px solid var(--ds-border-strong); border-radius: 12px; box-shadow: 0 24px 64px rgba(0,0,0,0.28); overflow: hidden; }
    .cmdk-top { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--ds-border); }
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

  readonly matchedOrgs = computed(() => {
    const query = this.q().trim().toLowerCase();
    const list = this.store.state().orgs.filter((o) => !query || `${o.name} ${o.domains.join(' ')} ${o.id}`.toLowerCase().includes(query));
    return list.slice(0, query ? 6 : 4);
  });

  readonly matchedUsers = computed(() => {
    const query = this.q().trim().toLowerCase();
    if (!query) return [];
    return this.store.state().users.filter((u) => `${u.id} ${u.email}`.toLowerCase().includes(query)).slice(0, 6);
  });

  readonly matchedPages = computed(() => {
    const query = this.q().trim().toLowerCase();
    return this.pages.filter((p) => !query || p.label.toLowerCase().includes(query) || p.path.includes(query)).slice(0, query ? 6 : 4);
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
}
