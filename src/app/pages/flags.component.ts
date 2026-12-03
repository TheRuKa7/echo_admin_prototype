import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-flags',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="page-head">
      <div>
        <div style="display:flex; align-items:center; gap:8px">
          <h1>Feature Flags</h1>
          <span class="pill pill-indigo">Phase 2 Preview</span>
        </div>
        <p>Targeted progressive rollouts per organization, customer role, and percentage rollout. Every change writes to the Audit Log.</p>
      </div>
    </div>

    <div class="callout" style="margin-bottom:16px">
      <span><b>Architecture note:</b> Backed by <b>PostHog</b> in Phase 2 and evaluated server-side inside Echo's API & voice runtime so customer browsers cannot spoof flag gates.</span>
    </div>

    <div style="display:grid; gap:12px">
      @for (f of store.state().flags; track f.key) {
        <div class="card card-pad" style="display:grid; gap:10px">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap">
            <div>
              <div style="display:flex; align-items:center; gap:8px">
                <b style="font-size:14.5px">{{ f.name }}</b>
                <code class="mono muted">{{ f.key }}</code>
                <span class="pill" [class.pill-green]="f.enabled">{{ f.enabled ? 'Enabled' : 'Disabled' }}</span>
              </div>
              <div class="sec" style="font-size:12.5px; margin-top:3px">{{ f.description }}</div>
            </div>
            <button
              class="btn btn-sm"
              [class.btn-primary]="!f.enabled"
              [disabled]="!store.can('flags.write')"
              [title]="store.can('flags.write') ? 'Toggle flag state' : store.whyDenied('flags.write')"
              (click)="store.updateFlag(f.key, { enabled: !f.enabled })"
            >{{ f.enabled ? 'Disable' : 'Enable' }}</button>
          </div>

          <div style="display:flex; flex-wrap:wrap; align-items:center; gap:16px; padding-top:8px; border-top:1px solid var(--ds-border)">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap">
              <span class="muted" style="font-size:12px">Target Orgs:</span>
              @for (o of store.state().orgs; track o.id) {
                <label class="pill" style="cursor:pointer" [class.pill-indigo]="f.targetOrgIds.includes(o.id)">
                  <input
                    type="checkbox"
                    [checked]="f.targetOrgIds.includes(o.id)"
                    [disabled]="!store.can('flags.write')"
                    (change)="toggleOrg(f.key, f.targetOrgIds, o.id)"
                  />
                  {{ o.name }}
                </label>
              }
            </div>

            <div style="display:flex; align-items:center; gap:8px; margin-left:auto">
              <span class="muted" style="font-size:12px">Rollout %:</span>
              <input
                type="range" min="0" max="100" step="5"
                [ngModel]="f.rolloutPct"
                [disabled]="!store.can('flags.write')"
                (ngModelChange)="store.updateFlag(f.key, { rolloutPct: +$event })"
              />
              <span class="mono" style="min-width:36px">{{ f.rolloutPct }}%</span>
            </div>
          </div>
          <div class="muted" style="font-size:11.5px">Roles: {{ f.targetRoles.join(', ') }} · Last updated by {{ f.updatedBy }}</div>
        </div>
      }
    </div>
  `,
})
export class FlagsComponent {
  readonly store = inject(MockStoreService);

  toggleOrg(key: string, current: string[], orgId: string): void {
    const next = current.includes(orgId) ? current.filter((x) => x !== orgId) : [...current, orgId];
    this.store.updateFlag(key, { targetOrgIds: next });
  }
}
