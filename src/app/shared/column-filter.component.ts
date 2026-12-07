import { Component, ElementRef, HostListener, inject, input, output, signal } from '@angular/core';

@Component({
  selector: 'app-col-filter',
  standalone: true,
  template: `
    <span class="cf-wrap">
      <button
        type="button"
        class="cf-btn"
        [class.on]="active() || open()"
        [title]="'Filter ' + label()"
        [attr.aria-label]="'Filter ' + label()"
        (click)="toggle($event)"
      >
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M2 3h12l-4.5 5.2v4.1l-3 1.4V8.2L2 3z" />
        </svg>
        @if (active()) {
          <span class="cf-dot"></span>
        }
      </button>

      @if (open()) {
        <div
          class="cf-pop"
          [style.top.px]="posY()"
          [style.left.px]="posX()"
          (click)="$event.stopPropagation()"
        >
          <div class="cf-pop-head">
            <b>{{ label() }}</b>
            <div style="display:flex; gap:6px; align-items:center">
              @if (active()) {
                <button type="button" class="cf-clear" (click)="clear.emit(); open.set(false)">Clear</button>
              }
              <button type="button" class="cf-x" aria-label="Close filter" (click)="open.set(false)">×</button>
            </div>
          </div>
          <div class="cf-pop-body">
            <ng-content />
          </div>
        </div>
      }
    </span>
  `,
  styles: [`
    .cf-wrap { position: relative; display: inline-flex; align-items: center; vertical-align: middle; }
    .cf-btn { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border: 1px solid transparent; border-radius: 5px; background: transparent; color: var(--ds-text-muted); cursor: pointer; padding: 0; }
    .cf-btn:hover { background: var(--ds-hover); color: var(--ds-text); }
    .cf-btn.on { background: var(--admin-accent-soft); border-color: var(--admin-accent-border); color: var(--admin-accent); }
    .cf-dot { position: absolute; top: 2px; right: 2px; width: 5px; height: 5px; border-radius: 999px; background: var(--admin-accent); }
    .cf-pop { position: fixed; width: 228px; max-width: calc(100vw - 16px); background: var(--ds-surface-raised); border: 1px solid var(--ds-border-strong); border-radius: 9px; box-shadow: 0 14px 36px rgba(0,0,0,0.22); z-index: 870; overflow: hidden; text-transform: none; letter-spacing: 0; font-weight: 400; color: var(--ds-text); }
    .cf-pop-head { display: flex; align-items: center; justify-content: space-between; padding: 8px 11px; border-bottom: 1px solid var(--ds-border); background: var(--ds-surface-sunken); font-size: 12px; }
    .cf-pop-body { padding: 8px; display: grid; gap: 4px; max-height: 260px; overflow-y: auto; }
    .cf-clear { border: none; background: transparent; color: var(--admin-accent); font-size: 11px; font-weight: 600; cursor: pointer; padding: 0; }
    .cf-clear:hover { text-decoration: underline; }
    .cf-x { border: none; background: transparent; color: var(--ds-text-muted); font-size: 15px; line-height: 1; cursor: pointer; padding: 0 2px; }
    .cf-x:hover { color: var(--ds-text); }
  `],
})
export class ColumnFilterComponent {
  private readonly host = inject(ElementRef<HTMLElement>);

  label = input.required<string>();
  active = input<boolean>(false);
  clear = output<void>();

  open = signal(false);
  posX = signal(16);
  posY = signal(80);

  toggle(ev: MouseEvent): void {
    ev.stopPropagation();
    if (this.open()) {
      this.open.set(false);
      return;
    }
    const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    this.posX.set(Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - 238)));
    this.posY.set(Math.min(rect.bottom + 6, Math.max(8, window.innerHeight - 260)));
    this.open.set(true);
  }

  close(): void {
    this.open.set(false);
  }

  @HostListener('document:click', ['$event'])
  onDocClick(ev: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(ev.target as Node)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEsc(): void {
    this.open.set(false);
  }

  @HostListener('window:resize')
  onResize(): void {
    this.open.set(false);
  }
}
