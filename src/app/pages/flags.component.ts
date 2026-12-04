import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FeatureFlag, OrgSegment } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';
import { OrgPickerComponent } from '../shared/org-picker.component';

@Component({
  selector: 'app-flags',
  standalone: true,
  imports: [FormsModule, OrgPickerComponent],
  template: `
    <div class="page-head">
      <div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap">
          <h1>Feature Flags</h1>
          <span class="pill pill-indigo">Phase 2 Preview</span>
          <span class="scale-badge">Evaluated across {{ store.fmtNum(store.indexStats.totalOrgs) }} orgs · edge cache</span>
        </div>
        <p>Server-evaluated via PostHog SDK · Target all orgs, dynamic rule segments, or explicit org allow/exclude lists.</p>
      </div>
    </div>

    <div style="display:grid; gap:12px">
      @for (f of store.state().flags; track f.key) {
        @let reach = store.estimateFlagReach(f);
        <div class="card card-pad" style="display:grid; gap:12px">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap">
            <div>
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap">
                <span class="dot" [class.dot-green]="f.enabled"></span>
                <b style="font-size:14px">{{ f.name }}</b>
                <code class="mono muted">{{ f.key }}</code>
                <span class="pill" [class.pill-green]="f.enabled">
                  Est. reach: ~{{ store.fmtNum(reach.orgs) }} orgs ({{ reach.pct }}%)
                </span>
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

          <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; padding-top:10px; border-top:1px solid var(--ds-border)">
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
              <span class="muted" style="font-size:11.5px; font-weight:600">Target scope</span>
              <div class="seg-bar">
                <button type="button" class="seg-btn" [class.active]="mode(f) === 'all'" [disabled]="!store.can('flags.write')" (click)="setMode(f, 'all')">All orgs</button>
                <button type="button" class="seg-btn" [class.active]="mode(f) === 'segments'" [disabled]="!store.can('flags.write')" (click)="setMode(f, 'segments')">By segments</button>
                <button type="button" class="seg-btn" [class.active]="mode(f) === 'orgs'" [disabled]="!store.can('flags.write')" (click)="setMode(f, 'orgs')">Specific orgs</button>
              </div>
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

          @if (mode(f) === 'segments') {
            <div class="chips" style="margin-bottom:0">
              @for (seg of segments; track seg.key) {
                <button
                  type="button"
                  class="chip"
                  [class.on]="hasSeg(f, seg.key)"
                  [disabled]="!store.can('flags.write')"
                  (click)="toggleSeg(f, seg.key)"
                >{{ seg.label }}</button>
              }
            </div>
          }

          @if (mode(f) === 'orgs') {
            <div>
              <div class="muted" style="font-size:11px; margin-bottom:4px">Included Organizations</div>
              <app-org-picker
                mode="multi"
                [selectedIds]="f.targetOrgIds"
                [disabled]="!store.can('flags.write')"
                (selectedIdsChange)="store.updateFlag(f.key, { targetOrgIds: $event })"
                placeholder="+ Add organization…"
              />
            </div>
          }

          <div>
            <div class="muted" style="font-size:11px; margin-bottom:4px">Excluded Organizations (never receive this flag)</div>
            <app-org-picker
              mode="multi"
              [selectedIds]="f.excludeOrgIds || []"
              [disabled]="!store.can('flags.write')"
              (selectedIdsChange)="store.updateFlag(f.key, { excludeOrgIds: $event })"
              placeholder="+ Exclude organization…"
            />
          </div>

          <div class="muted" style="font-size:11.5px">Roles: {{ f.targetRoles.join(', ') }} · Updated by {{ f.updatedBy }}</div>
        </div>
      }
    </div>
  `,
})
export class FlagsComponent {
  readonly store = inject(MockStoreService);
  readonly segments: { key: OrgSegment; label: string }[] = [
    { key: 'paid', label: 'Tier: Paid' },
    { key: 'trial', label: 'Tier: Trial' },
    { key: 'free', label: 'Tier: Free' },
    { key: 'internal', label: 'Tier: Internal' },
    { key: 'expiring_7d', label: 'Expiring ≤ 7d' },
    { key: 'low_balance', label: 'Low balance (<20%)' },
  ];

  mode(f: FeatureFlag): 'all' | 'segments' | 'orgs' {
    return f.targetMode ?? 'orgs';
  }

  hasSeg(f: FeatureFlag, seg: OrgSegment): boolean {
    return (f.targetSegments ?? []).includes(seg);
  }

  setMode(f: FeatureFlag, targetMode: 'all' | 'segments' | 'orgs'): void {
    this.store.updateFlag(f.key, {
      targetMode,
      targetSegments: targetMode === 'segments' && !(f.targetSegments?.length) ? ['paid'] : f.targetSegments,
    });
  }

  toggleSeg(f: FeatureFlag, seg: OrgSegment): void {
    const cur = f.targetSegments ?? [];
    const next = cur.includes(seg) ? cur.filter((s) => s !== seg) : [...cur, seg];
    this.store.updateFlag(f.key, { targetSegments: next });
  }
}
