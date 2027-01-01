import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';

@Component({
  selector: 'app-odometer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="inline-flex items-baseline leading-none tabular-nums">
      @if (prefix()) {
        <span class="odo-static">{{ prefix() }}</span>
      }
      @for (ch of chars(); track $index) {
        @if (isDigit(ch)) {
          <span class="odo-digit" aria-hidden="true">
            <span
              class="odo-strip"
              [style.transform]="'translateY(-' + +ch * 10 + '%)'"
              [style.transition-delay.ms]="(chars().length - 1 - $index) * 25"
            >
              @for (d of digits; track d) {
                <span class="odo-num">{{ d }}</span>
              }
            </span>
          </span>
        } @else {
          <span class="odo-static">{{ ch }}</span>
        }
      }
    </span>
  `,
  styles: [
    `
      :host {
        display: inline-block;
      }
      .odo-digit {
        display: inline-block;
        height: 1em;
        overflow: hidden;
        vertical-align: bottom;
      }
      .odo-strip {
        display: flex;
        flex-direction: column;
        transition: transform 650ms cubic-bezier(0.16, 1, 0.3, 1);
        will-change: transform;
      }
      .odo-num {
        display: block;
        height: 1em;
        line-height: 1;
        text-align: center;
      }
      .odo-static {
        display: inline-block;
      }
      @media (prefers-reduced-motion: reduce) {
        .odo-strip {
          transition: none;
        }
      }
    `,
  ],
})
export class OdometerComponent {
  /** Number to display (null/undefined → 0). */
  readonly value = input<number | null | undefined>(0);
  /** Format with 2 decimals (e.g. ₹14,29,684.00). */
  readonly showDecimals = input(false);
  /** Rendered before the number, e.g. '₹'. */
  readonly prefix = input('');

  protected readonly digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  protected readonly display = signal(0);

  private firstRender = true;

  constructor() {
    effect(() => {
      const target = Number(this.value()) || 0;

      if (this.firstRender) {
        this.firstRender = false;
        // Let "0" paint once, then roll to the real value.
        if (typeof requestAnimationFrame !== 'undefined') {
          requestAnimationFrame(() => this.display.set(Number(this.value()) || 0));
        } else {
          this.display.set(target);
        }
        return;
      }

      this.display.set(target);
    });
  }

  protected readonly formatted = computed(() =>
    new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: this.showDecimals() ? 2 : 0,
      maximumFractionDigits: this.showDecimals() ? 2 : 0,
    }).format(this.display()),
  );

  protected readonly chars = computed(() => this.formatted().split(''));

  protected isDigit(ch: string): boolean {
    return ch >= '0' && ch <= '9';
  }
}
