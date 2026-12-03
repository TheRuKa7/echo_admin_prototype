import { Component, inject } from '@angular/core';
import { MockStoreService } from '../data/mock-store.service';
import { StaffRole } from '../data/models';
import { ALL_PERMISSION_META, ROLE_LABELS, ROLE_PERMISSIONS } from '../data/seed';

@Component({
  selector: 'app-staff',
  standalone: true,
  template: `
    <div class="page-head">
      <div>
        <h1>Staff Roster & Internal RBAC Matrix</h1>
        <p>Cognilix internal staff roles kept strictly separate from customer workspace RBAC roles.</p>
      </div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-head"><h3>Cognilix Staff Accounts ({{ store.state().staff.length }})</h3></div>
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Name</th><th>Email</th><th>Staff Role</th><th>Status</th><th>Last Login</th><th></th></tr></thead>
          <tbody>
            @for (s of store.state().staff; track s.id) {
              <tr>
                <td><b>{{ s.name }}</b></td>
                <td class="mono">{{ store.maskEmail(s.email) }}</td>
                <td><span class="pill pill-indigo">{{ roleLabels[s.role] }}</span></td>
                <td><span class="pill pill-green">{{ s.active ? 'Active' : 'Disabled' }}</span></td>
                <td class="mono muted">{{ s.lastLogin.slice(0, 16).replace('T', ' ') }}</td>
                <td class="r">
                  <button class="btn btn-sm" (click)="store.activeStaffId.set(s.id)" [disabled]="store.activeStaffId() === s.id">
                    {{ store.activeStaffId() === s.id ? 'Current actor' : 'Act as' }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h3>Staff Role × Permission Matrix</h3></div>
      <div class="scroll-x">
        <table class="tbl">
          <thead>
            <tr>
              <th>Permission</th>
              @for (r of roleKeys; track r) { <th>{{ roleLabels[r] }}</th> }
            </tr>
          </thead>
          <tbody>
            @for (p of permMeta; track p.key) {
              <tr>
                <td>
                  <div>{{ p.label }}</div>
                  <div class="mono muted" style="font-size:11px">{{ p.group }} · {{ p.key }}</div>
                </td>
                @for (r of roleKeys; track r) {
                  <td>
                    @if (hasPerm(r, p.key)) {
                      <span class="pill pill-green">Yes</span>
                    } @else {
                      <span class="muted">—</span>
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class StaffComponent {
  readonly store = inject(MockStoreService);
  readonly roleLabels = ROLE_LABELS;
  readonly roleKeys: StaffRole[] = ['super_admin', 'support', 'billing_ops', 'solutions_engineer', 'read_only'];
  readonly permMeta = ALL_PERMISSION_META;

  hasPerm(role: StaffRole, perm: typeof ALL_PERMISSION_META[number]['key']): boolean {
    return ROLE_PERMISSIONS[role].includes(perm);
  }
}
