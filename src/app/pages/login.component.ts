import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MockStoreService } from '../data/mock-store.service';
import { ROLE_LABELS } from '../data/seed';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="login-wrap">
      <div class="login-card card">
        <div class="brand-row">
          <img class="logo-img" src="favicon.svg" alt="Echo" />
          <div>
            <div class="title">Echo Admin</div>
            <div class="sub">Vanik internal staff console</div>
          </div>
          <span class="pill pill-indigo">STAFF CONSOLE</span>
        </div>

        @if (step() === 'sso') {
          <h2>Staff Single Sign-On</h2>
          <p class="sec">Sign in with your verified <code>&#64;cognilix.ai</code> Google Workspace account. Customer accounts are not permitted here.</p>
          <div class="field" style="margin-top: 14px">
            <label>Work email</label>
            <select class="sel" [(ngModel)]="email">
              @for (s of store.state().staff; track s.id) {
                <option [value]="s.email">{{ s.email }} · {{ roleLabels[s.role] }}</option>
              }
            </select>
          </div>
          @if (err()) { <div class="err-txt">{{ err() }}</div> }
          <button class="btn btn-primary full" (click)="nextSso()">Sign in with Google Workspace (&#64;cognilix.ai)</button>
        } @else {
          <h2>Two-Factor Verification</h2>
          <p class="sec">Enter your 6-digit authenticator code for <b>{{ email }}</b> (demo: any 6 digits work).</p>
          <div class="field" style="margin-top: 14px">
            <label>6-digit MFA code</label>
            <input class="inp mono" maxlength="6" [(ngModel)]="mfaCode" (keyup.enter)="verifyMfa()" placeholder="123456" />
          </div>
          @if (err()) { <div class="err-txt">{{ err() }}</div> }
          <div style="display:flex; gap:8px; margin-top: 12px">
            <button class="btn" (click)="step.set('sso')">Back</button>
            <button class="btn btn-primary" style="flex:1" (click)="verifyMfa()">Verify & Enter Console</button>
          </div>
        }

        <div class="posture">
          Staff only · IP allowlisted · 8h session
        </div>
      </div>
    </div>
  `,
  styles: [`
    .login-wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 16px; background: var(--ds-surface-sunken); }
    .login-card { width: 100%; max-width: 420px; padding: 24px; display: grid; gap: 10px; }
    .brand-row { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; flex-wrap: wrap; }
    .logo-dot { width: 32px; height: 32px; flex-shrink: 0; border-radius: 8px; background: var(--admin-accent); color: var(--admin-accent-ink); font-weight: 800; display: grid; place-items: center; font-size: 16px; }
    .title { font-weight: 700; font-size: 15px; }
    .sub { font-size: 12px; color: var(--ds-text-muted); }
    .brand-row .pill { margin-left: auto; }
    h2 { margin: 4px 0 0; font-size: 17px; }
    p { margin: 0; font-size: 13px; }
    .full { width: 100%; margin-top: 10px; padding: 9px 14px; }
    .err-txt { color: var(--red); font-size: 12px; margin-top: 4px; }
    .posture { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--ds-border); text-align: center; font-size: 12px; color: var(--ds-text-muted); }
  `],
})
export class LoginComponent {
  readonly store = inject(MockStoreService);
  readonly roleLabels = ROLE_LABELS;
  private readonly router = inject(Router);

  email = 'rushil@cognilix.ai';
  mfaCode = '482910';
  step = signal<'sso' | 'mfa'>('sso');
  err = signal('');

  nextSso(): void {
    const v = this.email.trim().toLowerCase();
    if (!v.endsWith('@cognilix.ai')) {
      this.err.set('Only @cognilix.ai staff accounts can sign in.');
      return;
    }
    this.err.set('');
    this.step.set('mfa');
  }

  verifyMfa(): void {
    if (!/^\d{6}$/.test(this.mfaCode.trim())) {
      this.err.set('Enter any 6 digits for the demo MFA challenge.');
      return;
    }
    const staff = this.store.state().staff.find((s) => s.email.toLowerCase() === this.email.trim().toLowerCase());
    this.store.signIn(staff?.id);
    this.router.navigateByUrl('/overview');
  }
}
