import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  HostListener,
  inject,
  input,
  output,
  signal,
  afterNextRender,
  ElementRef,
} from '@angular/core';

@Component({
  selector: 'app-bottom-sheet',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="sheet-root fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      [class.closing]="closing()"
    >
      <div
        class="backdrop absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
        (click)="onBackdrop()"
      ></div>

      <div
        class="sheet-panel relative flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-white/60 bg-white/95 shadow-2xl shadow-slate-900/25 backdrop-blur-xl sm:rounded-2xl"
        [style.transform]="dragging() ? 'translateY(' + dragY() + 'px)' : null"
        role="dialog"
        aria-modal="true"
      >
        <!-- Grab area / header -->
        <div
          class="shrink-0 px-5 pb-3 pt-3 sm:pt-4"
          [style.touch-action]="'none'"
          (pointerdown)="onDragStart($event)"
          (pointermove)="onDragMove($event)"
          (pointerup)="onDragEnd($event)"
          (pointercancel)="onDragEnd($event)"
        >
          <div class="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden"></div>

          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              @if (title()) {
                <h2 class="truncate text-base font-bold text-slate-900">{{ title() }}</h2>
              }
              @if (subtitle()) {
                <p class="mt-0.5 text-xs text-slate-500">{{ subtitle() }}</p>
              }
            </div>

            @if (showClose() && dismissible()) {
              <button
                type="button"
                (click)="close()"
                aria-label="Close"
                class="-mr-1 rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 active:scale-90"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke-width="2"
                  stroke="currentColor"
                  class="h-5 w-5"
                >
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            }
          </div>
        </div>

        <!-- Content -->
        <div
          class="min-h-0 flex-1 overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] sm:pb-5"
        >
          <ng-content></ng-content>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        display: contents;
      }
      .backdrop {
        animation: sheet-fade-in 220ms ease-out both;
      }
      .sheet-panel {
        animation: sheet-up 320ms cubic-bezier(0.16, 1, 0.3, 1) backwards;
      }
      .sheet-root.closing .backdrop {
        animation: sheet-fade-out 200ms ease-in both;
      }
      .sheet-root.closing .sheet-panel {
        animation: sheet-down 220ms ease-in forwards;
      }
      @media (min-width: 640px) {
        .sheet-panel {
          animation: sheet-pop 220ms cubic-bezier(0.16, 1, 0.3, 1) backwards;
        }
        .sheet-root.closing .sheet-panel {
          animation: sheet-pop-out 200ms ease-in forwards;
        }
      }
      @keyframes sheet-fade-in {
        from {
          opacity: 0;
        }
        to {
          opacity: 1;
        }
      }
      @keyframes sheet-fade-out {
        to {
          opacity: 0;
        }
      }
      @keyframes sheet-up {
        from {
          transform: translateY(100%);
        }
        to {
          transform: translateY(0);
        }
      }
      @keyframes sheet-down {
        to {
          transform: translateY(100%);
        }
      }
      @keyframes sheet-pop {
        from {
          opacity: 0;
          transform: scale(0.96) translateY(8px);
        }
        to {
          opacity: 1;
          transform: scale(1) translateY(0);
        }
      }
      @keyframes sheet-pop-out {
        to {
          opacity: 0;
          transform: scale(0.96) translateY(8px);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .backdrop,
        .sheet-panel {
          animation-duration: 1ms !important;
        }
      }
    `,
  ],
})
export class BottomSheetComponent {
  readonly title = input('');
  readonly subtitle = input('');
  readonly dismissible = input(true);
  readonly showClose = input(true);

  readonly closed = output<void>();

  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private portalElement: HTMLElement | null = null;

  protected readonly closing = signal(false);
  protected readonly dragging = signal(false);
  protected readonly dragY = signal(0);

  private prevBodyOverflow = '';
  private prevBodyPaddingRight = '';

  private dragPointerId: number | null = null;
  private dragStartY = 0;
  private dragStartTime = 0;
  private closeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // Lock background scroll
    const body = this.document.body;
    this.prevBodyOverflow = body.style.overflow;
    this.prevBodyPaddingRight = body.style.paddingRight;
    body.style.overflow = 'hidden';

    // Escape any ancestor with backdrop-filter/transform that would trap `position: fixed`
    afterNextRender(() => {
      const el = this.host.nativeElement.querySelector<HTMLElement>('.sheet-root');
      if (el && this.document.body) {
        this.portalElement = el;
        this.document.body.appendChild(el);
      }
    });
  }

  /** Programmatic close (always allowed) — runs the exit animation then emits `closed`. */
  close(): void {
    if (this.closing()) return;
    this.closing.set(true);
    this.dragging.set(false);
    this.dragY.set(0);
    this.closeTimer = setTimeout(() => this.closed.emit(), 220);
  }

  ngOnDestroy(): void {
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.portalElement?.remove();
    this.portalElement = null;
    const body = this.document.body;
    body.style.overflow = this.prevBodyOverflow;
    body.style.paddingRight = this.prevBodyPaddingRight;
  }

  protected onBackdrop(): void {
    if (this.dismissible()) this.close();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.dismissible()) this.close();
  }

  // ---- drag to dismiss (mobile) ----

  protected onDragStart(e: PointerEvent): void {
    if (!this.dismissible() || this.closing()) return;

    // Don't hijack clicks on buttons/links/inputs inside the header
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select')) return;

    this.dragPointerId = e.pointerId;
    this.dragStartY = e.clientY;
    this.dragStartTime = performance.now();
  }

  protected onDragMove(e: PointerEvent): void {
    if (this.dragPointerId !== e.pointerId) return;

    const dy = Math.max(0, e.clientY - this.dragStartY);

    if (!this.dragging()) {
      // Wait until there's real downward movement before capturing
      if (dy <= 6) return;
      this.dragging.set(true);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }

    this.dragY.set(dy);
  }

  protected onDragEnd(e: PointerEvent): void {
    if (this.dragPointerId !== e.pointerId) return;

    const wasDragging = this.dragging();
    const elapsed = Math.max(1, performance.now() - this.dragStartTime);
    const velocity = this.dragY() / elapsed;
    const shouldClose = wasDragging && (this.dragY() > 96 || (velocity > 0.6 && this.dragY() > 24));

    this.dragPointerId = null;

    if (shouldClose) {
      this.close();
    } else {
      this.dragging.set(false);
      this.dragY.set(0);
    }
  }
}
