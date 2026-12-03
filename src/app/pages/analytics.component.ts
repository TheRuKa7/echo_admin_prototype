import { Component, inject } from '@angular/core';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-analytics',
  standalone: true,
  template: `
    <div class="page-head">
      <div>
        <div style="display:flex; align-items:center; gap:8px">
          <h1>Product Analytics</h1>
          <span class="pill pill-indigo">Phase 2 Preview</span>
        </div>
        <p>Customer console adoption, daily active operators, and upload-to-completion campaign funnel telemetry.</p>
      </div>
    </div>

    <div class="callout" style="margin-bottom:16px">
      <span><b>PostHog embed · PII masked:</b> All caller phone numbers, contact names, Aadhaar/PAN/GSTIN values, and audio transcripts are scrubbed client-side & at ingestion before events leave Echo.</span>
    </div>

    <div class="grid-2">
      <div class="card card-pad">
        <h3 style="margin:0 0 12px; font-size:14.5px">Daily Active Customer Users (7d avg by Org)</h3>
        <div style="display:grid; gap:10px">
          @for (row of dauRows; track row.org) {
            <div>
              <div style="display:flex; justify-content:space-between; font-size:12.5px; margin-bottom:4px">
                <b>{{ row.org }}</b>
                <span class="mono">{{ row.dau }} DAU · {{ row.sessions }} sessions/d</span>
              </div>
              <div class="bar"><span [style.width.%]="row.pct"></span></div>
            </div>
          }
        </div>
      </div>

      <div class="card card-pad">
        <h3 style="margin:0 0 12px; font-size:14.5px">Campaign Creation Funnel (30d · PostHog)</h3>
        <div style="display:grid; gap:10px">
          @for (f of funnel; track f.step) {
            <div>
              <div style="display:flex; justify-content:space-between; font-size:12.5px; margin-bottom:4px">
                <span>{{ f.step }}</span>
                <span class="mono"><b>{{ store.fmtNum(f.count) }}</b> ({{ f.pct }}%)</span>
              </div>
              <div class="bar"><span [style.width.%]="f.pct"></span></div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class AnalyticsComponent {
  readonly store = inject(MockStoreService);
  readonly dauRows = [
    { org: 'Moglix', dau: 18, sessions: 54, pct: 90 },
    { org: 'PI Industries', dau: 7, sessions: 19, pct: 35 },
    { org: 'Cognilix Internal', dau: 9, sessions: 41, pct: 45 },
    { org: 'Acme Logistics', dau: 2, sessions: 4, pct: 10 },
  ];
  readonly funnel = [
    { step: '1. Opened New Campaign Modal', count: 312, pct: 100 },
    { step: '2. Uploaded Sheet & Previewed Conversion', count: 274, pct: 88 },
    { step: '3. Passed Validation & Launched Dial', count: 249, pct: 80 },
    { step: '4. Campaign Completed & Results Exported', count: 221, pct: 71 },
  ];
}
