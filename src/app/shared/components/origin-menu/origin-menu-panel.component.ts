import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  afterNextRender,
  inject,
  input,
  output,
} from '@angular/core';

export interface OriginMenuItem {
  id: string;
  label: string;
  iconPath?: string;
  danger?: boolean;
  disabled?: boolean;
}

@Component({
  selector: 'app-origin-menu-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="overflow-hidden rounded-xl border border-white/60 bg-white/95 p-1.5 shadow-xl shadow-slate-900/10 backdrop-blur-xl"
      role="menu"
      [style.width.px]="panelWidthPx()"
    >
      @for (item of items(); track item.id; let i = $index) {
        <button
          type="button"
          role="menuitem"
          [disabled]="item.disabled"
          (click)="pick(item.id)"
          class="menu-item flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40"
          [class.text-red-600]="item.danger"
          [class.hover:bg-red-50]="item.danger"
          [class.text-slate-700]="!item.danger"
          [class.hover:bg-slate-100]="!item.danger"
          [style.animation-delay.ms]="i * 28"
        >
          @if (item.iconPath) {
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke-width="1.8"
              stroke="currentColor"
              class="h-4 w-4 shrink-0 text-current opacity-80"
            >
              <path stroke-linecap="round" stroke-linejoin="round" [attr.d]="item.iconPath!" />
            </svg>
          }
          <span class="truncate">{{ item.label }}</span>
        </button>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        animation: origin-menu-in 160ms cubic-bezier(0.16, 1, 0.3, 1) both;
      }
      .menu-item {
        animation: origin-menu-item-in 180ms cubic-bezier(0.16, 1, 0.3, 1) both;
      }
      @keyframes origin-menu-in {
        from {
          opacity: 0;
          transform: scale(0.92);
        }
        to {
          opacity: 1;
          transform: scale(1);
        }
      }
      @keyframes origin-menu-item-in {
        from {
          opacity: 0;
          transform: translateY(-4px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        :host,
        .menu-item {
          animation: none;
        }
      }
    `,
  ],
})
export class OriginMenuPanelComponent {
  readonly items = input.required<OriginMenuItem[]>();
  readonly originX = input(0);
  readonly originY = input(0);
  readonly panelWidthPx = input(176);

  readonly selected = output<string>();
  readonly closed = output<void>();

  private readonly host = inject(ElementRef<HTMLElement>);

  constructor() {
    afterNextRender(() => {
      const el = this.host.nativeElement;
      const rect = el.getBoundingClientRect();
      const ox = Math.min(Math.max(this.originX() - rect.left, 0), rect.width);
      const oy = Math.min(Math.max(this.originY() - rect.top, 0), rect.height);
      el.style.transformOrigin = `${ox}px ${oy}px`;
    });
  }

  protected pick(id: string): void {
    this.selected.emit(id);
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.closed.emit();
  }
}
