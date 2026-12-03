import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MockStoreService } from '../data/mock-store.service';
import { OrgPickerComponent } from '../shared/org-picker.component';

@Component({
  selector: 'app-flags',
  standalone: true,
  imports: [FormsModule, OrgPickerComponent],
  template: `
    <div class="page-head">
      <div>
        <div style="display:flex; align-items:center; gap:8px">
          <h1>Feature Flags</h1>
          <span class="pill pill-indigo">Phase 2 Preview</span>
        </div>
        <p>Server-evaluated via PostHog SDK · Target orgs, customer roles, and rollout percentage.</p>
      </div>
    </div>

    <div style="display:grid; gap:12px">
      @for (f of store.state().flags; track f.key) {
        <div class="card card-pad" style="display:grid; gap:10px">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap">
            <div>
              <div style="display:flex; align-items:center; gap:8px">
                <span class="dot" [class.dot-green]="f.enabled"></span>
                <b style="font-size:14px">{{ f.name }}</b>
                <code class="mono muted">{{ f.key }}</code>
              </div>
              <div class="sec" style="font-size:12.5px; margin-top:2px">{{ f.description }}</div>
            </div>
            <button
              class="btn btn-sm"
              [class.btn-primary]="!f.enabled"
              [disabled]="!store.can('flags.write')"
              [title]="store.can('flags.write') ? 'Toggle flag' : store.whyDenied('flags.write')"
              (click)="store.updateFlag(f.key, { enabled: !f.enabled })"
            >{{ f.enabled ? 'Disable' : 'Enable' }}</button>
          </div>

          <div style="display:flex; flex-wrap:wrap; align-items:center; gap:14px; padding-top:8px; border-top:1px solid var(--ds-border)">
            <div style="flex:1; min-width:260px">
              <div class="muted" style="font-size:11px; margin-bottom:4px">Target Organizations</div>
              <app-org-picker
                mode="multi"
                [selectedIds]="f.targetOrgIds"
                [disabled]="!store.can('flags.write')"
                (selectedIdsChange)="store.updateFlag(f.key, { targetOrgIds: $event })"
                placeholder="+ Add organization…"
              />
            </div>

            <div style="display:flex; align-items:center; gap:8px">
              <span class="muted" style="font-size:12px">Rollout</span>
              <input
                type="range" min="0" max="100" step="5"
                [ngModel]="f.rolloutPct"
                [disabled]="!store.can('flags.write')"
                (ngModelChange)="store.updateFlag(f.key, { rolloutPct: +$event })"
              />
              <span class="mono" style="min-width:34px">{{ f.rolloutPct }}%</span>
            </div>
          </div>
          <div class="muted" style="font-size:11.5px">Roles: {{ f.targetRoles.join(', ') }} · Updated by {{ f.updatedBy }}</div>
        </div>
      }
    </div>
  `,
})
export class FlagsComponent {
  readonly store = inject(MockStoreService);
}
