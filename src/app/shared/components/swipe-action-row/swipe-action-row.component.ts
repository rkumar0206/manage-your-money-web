import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

export interface SwipeAction {
  id: string;
  label: string;
  iconPath: string;
  className: string;
}

@Component({
  selector: 'app-swipe-action-row',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host {
      display: block;
      width: 100%;
      min-width: 0;
    }
  `],
  template: `
    <div class="relative w-full min-w-0 overflow-hidden rounded-2xl" [class.select-none]="dragging()">
      <!-- Actions behind -->
      <div
        class="absolute inset-y-0 right-0 flex"
        [class.hidden]="reveal() === 0"
        [style.width.px]="actionsWidth()"
        (click)="$event.stopPropagation()"
      >
        @for (a of actions(); track a.id) {
          <button
            type="button"
            [attr.aria-label]="a.label"
            [class]="'flex h-full flex-col items-center justify-center gap-1 text-[11px] font-semibold ' + a.className"
            [style.width.px]="actionWidthPx()"
            [style.opacity]="reveal()"
            (click)="onAction(a.id)"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke-width="1.8"
              stroke="currentColor"
              class="h-5 w-5"
            >
              <path stroke-linecap="round" stroke-linejoin="round" [attr.d]="a.iconPath" />
            </svg>
            <span>{{ a.label }}</span>
          </button>
        }
      </div>

      <!-- Sliding content -->
      <div
        class="relative z-[1] w-full min-w-0 touch-pan-y"
        [style.transform]="'translateX(' + offset() + 'px)'"
        [style.transition]="dragging() ? 'none' : 'transform 280ms cubic-bezier(0.16,1,0.3,1)'"
        (pointerdown)="onPointerDown($event)"
        (pointermove)="onPointerMove($event)"
        (pointerup)="onPointerUp($event)"
        (pointercancel)="onPointerUp($event)"
        (click)="onContentClick($event)"
      >
        <ng-content></ng-content>

        @if (open()) {
          <button
            type="button"
            class="absolute inset-0 z-10 cursor-default"
            aria-label="Close actions"
            (click)="close()"
          ></button>
        }
      </div>
    </div>
  `,
})
export class SwipeActionRowComponent {
  readonly actions = input<SwipeAction[]>([]);
  readonly disabled = input(false);
  readonly actionWidthPx = input(76);

  readonly actionSelected = output<string>();

  private readonly el = inject(ElementRef<HTMLElement>);

  protected readonly offset = signal(0);
  protected readonly dragging = signal(false);
  protected readonly open = signal(false);

  protected readonly actionsWidth = computed(
    () => this.actions().length * this.actionWidthPx(),
  );

  protected readonly reveal = computed(() => {
    const w = this.actionsWidth();
    if (!w) return 0;
    return Math.min(1, Math.max(0, -this.offset() / w));
  });

  private pointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private baseOffset = 0;
  private captured = false;
  private suppressClick = false;

  constructor() {
    effect(() => {
      if (this.disabled()) this.close();
    });
  }

  @HostListener('document:pointerdown', ['$event'])
  protected onDocPointerDown(e: PointerEvent): void {
    if (!this.open()) return;
    const target = e.target as Node | null;
    if (target && !this.el.nativeElement.contains(target)) {
      this.close();
    }
  }

  protected onPointerDown(e: PointerEvent): void {
    if (this.disabled() || this.actions().length === 0) return;
    this.suppressClick = false;
    this.pointerId = e.pointerId;
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.baseOffset = this.open() ? -this.actionsWidth() : 0;
    this.captured = false;
  }

  protected onPointerMove(e: PointerEvent): void {
    if (this.pointerId !== e.pointerId) return;

    const dx = e.clientX - this.startX;
    const dy = e.clientY - this.startY;

    if (!this.captured) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
        this.pointerId = null;
        return;
      }
      if (Math.abs(dx) > 8) {
        this.captured = true;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        this.dragging.set(true);
      } else {
        return;
      }
    }

    e.preventDefault();

    const max = this.actionsWidth();
    let raw = this.baseOffset + dx;

    if (raw < -max) {
      const extra = raw + max;
      raw = -max + extra * 0.25;
    }
    raw = Math.min(0, raw);

    this.offset.set(raw);
  }

  protected onPointerUp(e: PointerEvent): void {
    if (this.pointerId !== e.pointerId) return;
    this.pointerId = null;

    if (!this.captured) return;
    this.captured = false;
    this.dragging.set(false);

    // Prevent the synthetic click from firing after a drag.
    this.suppressClick = true;
    setTimeout(() => (this.suppressClick = false), 0);

    const threshold = -this.actionsWidth() * 0.4;
    if (this.offset() < threshold) {
      this.open.set(true);
      this.offset.set(-this.actionsWidth());
      this.vibrate(8);
    } else {
      this.close();
    }
  }

  protected onContentClick(e: MouseEvent): void {
    if (this.suppressClick || this.dragging()) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (this.open()) {
      e.preventDefault();
      e.stopPropagation();
      this.close();
    }
  }

  protected close(): void {
    this.open.set(false);
    this.dragging.set(false);
    this.offset.set(0);
  }

  protected onAction(id: string): void {
    this.close();
    this.actionSelected.emit(id);
  }

  private vibrate(ms: number): void {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  }
}
