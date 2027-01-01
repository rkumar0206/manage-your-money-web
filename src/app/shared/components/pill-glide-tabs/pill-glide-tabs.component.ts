import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

export interface PillOption {
  value: string;
  label: string;
  iconPath?: string;
  count?: number;
}

@Component({
  selector: 'app-pill-glide-tabs',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="no-scrollbar w-full overflow-x-auto">
      <div
        class="relative inline-grid min-w-full grid-flow-col rounded-xl border border-slate-200/60 bg-slate-100/80 p-1 shadow-inner backdrop-blur-sm"
        [style.grid-template-columns]="gridColumns()"
        role="group"
        [attr.aria-label]="ariaLabel() || null"
      >
        <span
          class="pointer-events-none absolute bottom-1 left-1 top-1 rounded-lg bg-white shadow-sm ring-1 ring-slate-200/70 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
          [style.width]="'calc((100% - 0.5rem) / ' + Math.max(options().length, 1) + ')'"
          [style.transform]="'translateX(' + index() * 100 + '%)'"
        ></span>

        @for (opt of options(); track opt.value) {
          <button
            type="button"
            [attr.aria-pressed]="value() === opt.value"
            (click)="select(opt.value)"
            class="relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 font-semibold transition-colors duration-200 active:scale-95"
            [class.text-indigo-600]="value() === opt.value"
            [class.text-slate-500]="value() !== opt.value"
            [class.hover:text-slate-800]="value() !== opt.value"
            [class.text-xs]="size() === 'sm'"
            [class.py-1.5]="size() === 'sm'"
            [class.text-sm]="size() === 'md'"
            [class.py-2]="size() === 'md'"
          >
            @if (opt.iconPath) {
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke-width="1.8"
                stroke="currentColor"
                class="h-4 w-4 shrink-0"
              >
                <path stroke-linecap="round" stroke-linejoin="round" [attr.d]="opt.iconPath" />
              </svg>
            }
            <span>{{ opt.label }}</span>
            @if (opt.count != null) {
              <span
                class="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold"
                [class.bg-indigo-100]="value() === opt.value"
                [class.text-indigo-700]="value() === opt.value"
                [class.bg-slate-200]="value() !== opt.value"
                [class.text-slate-600]="value() !== opt.value"
                >{{ opt.count }}</span
              >
            }
          </button>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .no-scrollbar {
        scrollbar-width: none;
        -ms-overflow-style: none;
      }
      .no-scrollbar::-webkit-scrollbar {
        display: none;
      }
    `,
  ],
})
export class PillGlideTabsComponent {
  readonly options = input.required<PillOption[]>();
  readonly value = input.required<string>();
  readonly size = input<'sm' | 'md'>('md');
  readonly ariaLabel = input('');

  readonly valueChange = output<string>();

  protected readonly Math = Math;

  protected readonly index = computed(() => {
    const opts = this.options();
    const i = opts.findIndex((o) => o.value === this.value());
    return Math.max(i, 0);
  });

  protected readonly gridColumns = computed(() => {
    const n = Math.max(this.options().length, 1);
    const min = this.size() === 'sm' ? '64px' : '80px';
    return `repeat(${n}, minmax(${min}, 1fr))`;
  });

  protected select(v: string): void {
    if (v !== this.value()) this.valueChange.emit(v);
  }
}
