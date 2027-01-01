import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Toast } from '../../../core/services/toast.service';

@Component({
  selector: 'app-toast-item',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="toast-item pointer-events-auto relative w-full max-w-sm select-none overflow-hidden rounded-2xl border border-white/10 bg-slate-900/95 text-white shadow-2xl shadow-slate-900/30 backdrop-blur-xl"
      [class.toast-leaving]="leaving()"
      [style.transform]="dragTransform()"
      [style.opacity]="dragOpacity()"
      [style.transition]="dragging() ? 'none' : 'opacity 180ms ease, transform 180ms ease'"
      role="status"
      (pointerdown)="onPointerDown($event)"
      (pointermove)="onPointerMove($event)"
      (pointerup)="onPointerUp($event)"
      (pointercancel)="onPointerCancel()"
      (pointerenter)="onHover(true)"
      (pointerleave)="onHover(false)"
    >
      <div class="flex items-start gap-3 px-4 py-3">
        <span class="mt-0.5 shrink-0" [class]="iconColor()">
          @switch (toast().type) {
            @case ('success') {
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke-width="2"
                stroke="currentColor"
                class="h-5 w-5"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                />
              </svg>
            }
            @case ('error') {
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke-width="2"
                stroke="currentColor"
                class="h-5 w-5"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="m9.75 9.75 4.5 4.5m0-4.5-4.5 4.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                />
              </svg>
            }
            @case ('warning') {
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke-width="2"
                stroke="currentColor"
                class="h-5 w-5"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"
                />
              </svg>
            }
            @default {
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke-width="2"
                stroke="currentColor"
                class="h-5 w-5"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z"
                />
              </svg>
            }
          }
        </span>

        <p class="min-w-0 flex-1 break-words text-sm font-medium leading-snug">
          {{ toast().message }}
        </p>

        @if (toast().action; as action) {
          <button
            type="button"
            (click)="runAction()"
            class="shrink-0 rounded-lg px-2 py-1 text-xs font-bold text-indigo-300 transition-colors hover:bg-white/10 active:scale-95"
          >
            {{ action.label }}
          </button>
        }

        <button
          type="button"
          (click)="requestDismiss()"
          aria-label="Dismiss notification"
          class="-mr-1 shrink-0 rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white active:scale-90"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            stroke-width="2"
            stroke="currentColor"
            class="h-4 w-4"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      @if (toast().duration > 0) {
        <span
          class="toast-progress absolute bottom-0 left-0 h-0.5 w-full origin-left bg-current opacity-60"
          [style.animation-duration.ms]="toast().duration"
          [class.paused]="paused() || dragging()"
        ></span>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        max-width: 24rem;
      }
      .toast-item {
        animation: toast-in 280ms cubic-bezier(0.16, 1, 0.3, 1) backwards;
      }
      .toast-item.toast-leaving {
        opacity: 0;
        transform: translateY(-10px) scale(0.96) !important;
      }
      .toast-progress {
        animation-name: toast-progress;
        animation-timing-function: linear;
        animation-fill-mode: forwards;
      }
      .toast-progress.paused {
        animation-play-state: paused;
      }
      @keyframes toast-in {
        from {
          opacity: 0;
          transform: translateY(14px) scale(0.96);
        }
        to {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }
      @keyframes toast-progress {
        from {
          transform: scaleX(1);
        }
        to {
          transform: scaleX(0);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .toast-item {
          animation: none;
        }
        .toast-item.toast-leaving {
          transform: none !important;
        }
      }
    `,
  ],
})
export class ToastItemComponent implements OnInit {
  readonly toast = input.required<Toast>();
  readonly dismissed = output<void>();

  private readonly destroyRef = inject(DestroyRef);

  protected readonly leaving = signal(false);
  protected readonly dragging = signal(false);
  protected readonly dragY = signal(0);
  protected readonly paused = signal(false);

  private timerId: ReturnType<typeof setTimeout> | null = null;
  private leaveTimerId: ReturnType<typeof setTimeout> | null = null;
  private remainingMs = 0;
  private startedAt = 0;

  // drag tracking
  private pointerId: number | null = null;
  private startY = 0;
  private startX = 0;
  private captured = false;

  protected readonly dragTransform = computed(() =>
    this.dragging() ? `translateY(${this.dragY()}px)` : null,
  );
  protected readonly dragOpacity = computed(() =>
    this.dragging() ? Math.max(0.4, 1 - Math.abs(this.dragY()) / 160) : null,
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.clearTimer();
      if (this.leaveTimerId) clearTimeout(this.leaveTimerId);
    });
  }

  ngOnInit(): void {
    this.remainingMs = this.toast().duration;
    this.resumeTimer();
  }

  protected iconColor(): string {
    switch (this.toast().type) {
      case 'success':
        return 'text-emerald-400';
      case 'error':
        return 'text-red-400';
      case 'warning':
        return 'text-amber-400';
      default:
        return 'text-indigo-300';
    }
  }

  protected runAction(): void {
    this.toast().action?.run();
    this.requestDismiss();
  }

  // ---- auto-dismiss timer ----

  private resumeTimer(): void {
    if (this.toast().duration <= 0 || this.leaving() || this.paused()) return;
    this.startedAt = Date.now();
    this.timerId = setTimeout(() => this.requestDismiss(), this.remainingMs);
  }

  private pauseTimer(): void {
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
      this.remainingMs = Math.max(0, this.remainingMs - (Date.now() - this.startedAt));
    }
  }

  private clearTimer(): void {
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  protected onHover(entering: boolean): void {
    if (entering) {
      this.paused.set(true);
      this.pauseTimer();
    } else {
      this.paused.set(false);
      this.resumeTimer();
    }
  }

  // ---- dismissal ----

  protected requestDismiss(): void {
    if (this.leaving()) return;
    this.leaving.set(true);
    this.clearTimer();
    this.leaveTimerId = setTimeout(() => this.dismissed.emit(), 190);
  }

  // ---- swipe up to dismiss ----

  protected onPointerDown(e: PointerEvent): void {
    if (this.leaving()) return;
    this.pointerId = e.pointerId;
    this.startY = e.clientY;
    this.startX = e.clientX;
    this.captured = false;
  }

  protected onPointerMove(e: PointerEvent): void {
    if (this.pointerId !== e.pointerId || this.leaving()) return;

    const dx = e.clientX - this.startX;
    const dy = e.clientY - this.startY;

    if (!this.captured) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        this.captured = true;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        this.dragging.set(true);
        this.pauseTimer();
      } else {
        return;
      }
    }

    // Only upward drag dismisses; downward gets slight resistance.
    const next = dy < 0 ? Math.max(dy, -84) : Math.min(dy * 0.25, 12);
    this.dragY.set(next);
  }

  protected onPointerUp(e: PointerEvent): void {
    if (this.pointerId !== e.pointerId) return;
    const wasDragging = this.dragging();
    const dy = this.dragY();

    this.resetDrag();

    if (wasDragging) {
      if (dy <= -48) {
        this.requestDismiss();
      } else {
        this.resumeTimer();
      }
    }
  }

  protected onPointerCancel(): void {
    const wasDragging = this.dragging();
    this.resetDrag();
    if (wasDragging) this.resumeTimer();
  }

  private resetDrag(): void {
    this.pointerId = null;
    this.captured = false;
    this.dragging.set(false);
    this.dragY.set(0);
  }
}
