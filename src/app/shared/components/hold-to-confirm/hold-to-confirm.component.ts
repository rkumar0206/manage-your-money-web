import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

@Component({
  selector: 'app-hold-to-confirm',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      [disabled]="disabled()"
      [attr.aria-label]="ariaLabel() || label()"
      class="group relative inline-flex w-full select-none items-center justify-center gap-2 overflow-hidden rounded-xl px-5 py-3 text-sm font-semibold text-white shadow-lg transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
      [class.bg-red-600]="variant() === 'danger'"
      [class.shadow-red-600/30]="variant() === 'danger'"
      [class.bg-indigo-600]="variant() === 'primary'"
      [class.shadow-indigo-600/30]="variant() === 'primary'"
      [class.bg-slate-700]="variant() === 'neutral'"
      [class.shadow-slate-700/30]="variant() === 'neutral'"
      (pointerdown)="onPointerDown($event)"
      (pointerup)="cancel()"
      (pointercancel)="cancel()"
      (lostpointercapture)="cancel()"
      (keydown)="onKeyDown($event)"
      (keyup)="onKeyUp($event)"
    >
      <span
        class="pointer-events-none absolute inset-y-0 left-0 bg-white/25"
        [style.width.%]="progress() * 100"
        [style.transition]="holding() ? 'none' : 'width 220ms ease-out'"
      ></span>

      <span class="relative flex items-center gap-2">
        @if (completed()) {
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.4"
            class="h-4 w-4 animate-pop"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75 10 18.25 19.5 6.5" />
          </svg>
        } @else if (iconPath()) {
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            stroke-width="1.8"
            stroke="currentColor"
            class="h-4 w-4"
          >
            <path stroke-linecap="round" stroke-linejoin="round" [attr.d]="iconPath()!" />
          </svg>
        }
        <span>{{ currentLabel() }}</span>
      </span>
    </button>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      @keyframes pop {
        0% {
          transform: scale(0.6);
          opacity: 0;
        }
        60% {
          transform: scale(1.15);
        }
        100% {
          transform: scale(1);
          opacity: 1;
        }
      }
      .animate-pop {
        animation: pop 260ms cubic-bezier(0.16, 1, 0.3, 1) both;
      }
      @media (prefers-reduced-motion: reduce) {
        .animate-pop {
          animation: none;
        }
      }
    `,
  ],
})
export class HoldToConfirmButtonComponent {
  readonly label = input('Hold to confirm');
  readonly holdingLabel = input('Keep holding…');
  readonly doneLabel = input('Confirmed');
  readonly duration = input(1400);
  readonly disabled = input(false);
  readonly variant = input<'danger' | 'primary' | 'neutral'>('danger');
  readonly iconPath = input<string | null>(null);
  readonly ariaLabel = input('');

  readonly confirmed = output<void>();

  protected readonly progress = signal(0);
  protected readonly holding = signal(false);
  protected readonly completed = signal(false);

  private rafId: number | null = null;
  private startedAt = 0;
  private resetTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly destroyRef = inject(DestroyRef);

  protected readonly currentLabel = computed(() => {
    if (this.completed()) return this.doneLabel();
    if (this.holding()) return this.holdingLabel();
    return this.label();
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.cancelRaf();
      if (this.resetTimer) clearTimeout(this.resetTimer);
    });
  }

  protected onPointerDown(e: PointerEvent): void {
    if (e.button !== undefined && e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.start();
  }

  protected onKeyDown(e: KeyboardEvent): void {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (e.repeat) return;
    this.start();
  }

  protected onKeyUp(e: KeyboardEvent): void {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    this.cancel();
  }

  protected cancel(): void {
    if (!this.holding()) return;
    this.cancelRaf();
    this.holding.set(false);
    if (!this.completed()) this.progress.set(0);
  }

  private start(): void {
    if (this.disabled() || this.completed() || this.holding()) return;

    this.holding.set(true);
    this.progress.set(0);
    this.startedAt = performance.now();

    const step = (now: number) => {
      const p = Math.min(1, (now - this.startedAt) / this.duration());
      this.progress.set(p);
      if (p >= 1) {
        this.finish();
      } else {
        this.rafId = requestAnimationFrame(step);
      }
    };
    this.rafId = requestAnimationFrame(step);
  }

  private finish(): void {
    this.holding.set(false);
    this.progress.set(1);
    this.completed.set(true);

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(20);
    }

    this.confirmed.emit();

    this.resetTimer = setTimeout(() => {
      this.completed.set(false);
      this.progress.set(0);
    }, 1400);
  }

  private cancelRaf(): void {
    if (this.rafId != null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
