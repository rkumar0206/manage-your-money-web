import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';

import { ReminderStore } from '../../../features/recurring-bills/stores/reminder.store';
import { ReminderPanelComponent } from './reminder-panel.component';
import { CreateReminderDialogComponent } from '../../../features/recurring-bills/dialogs/create-reminder-dialog/create-reminder-dialog.component';

@Component({
  selector: 'app-reminder-bell',
  standalone: true,
  imports: [CreateReminderDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      (click)="toggle($event)"
      aria-haspopup="dialog"
      [attr.aria-expanded]="isOpen()"
      [attr.aria-label]="ariaLabel()"
      class="relative flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition-all duration-200 hover:bg-slate-100/80 hover:text-slate-900 active:scale-95"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        stroke-width="1.8"
        stroke="currentColor"
        class="h-5 w-5"
        [class.animate-bell-ring]="ringing()"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0"
        />
      </svg>

      @if (store.count() > 0) {
        <span
          class="pointer-events-none absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-red-500 px-1 text-[10px] font-bold text-white shadow-md shadow-red-500/30 ring-2 ring-white"
          [class.animate-badge-pop]="popping()"
        >
          {{ badgeLabel() }}
        </span>
      }
    </button>

    @if (createOpen()) {
      <app-create-reminder-dialog (closed)="createOpen.set(false)" />
    }
  `,
  styles: [
    `
      :host {
        display: inline-flex;
      }
      @keyframes bell-ring {
        0%,
        100% {
          transform: rotate(0deg);
        }
        15% {
          transform: rotate(14deg);
        }
        30% {
          transform: rotate(-12deg);
        }
        45% {
          transform: rotate(8deg);
        }
        60% {
          transform: rotate(-6deg);
        }
        75% {
          transform: rotate(3deg);
        }
      }
      .animate-bell-ring {
        animation: bell-ring 700ms cubic-bezier(0.16, 1, 0.3, 1) both;
        transform-origin: 50% 4px;
      }
      @keyframes badge-pop {
        0% {
          transform: scale(1);
        }
        45% {
          transform: scale(1.35);
        }
        100% {
          transform: scale(1);
        }
      }
      .animate-badge-pop {
        animation: badge-pop 320ms cubic-bezier(0.16, 1, 0.3, 1) both;
      }
      @media (prefers-reduced-motion: reduce) {
        .animate-bell-ring,
        .animate-badge-pop {
          animation: none;
        }
      }
    `,
  ],
})
export class ReminderBellComponent {
  protected readonly store = inject(ReminderStore);
  private readonly overlay = inject(Overlay);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isOpen = signal(false);
  protected readonly createOpen = signal(false);
  protected readonly popping = signal(false);
  protected readonly ringing = signal(false);

  private overlayRef: OverlayRef | null = null;
  private popTimer: ReturnType<typeof setTimeout> | null = null;
  private ringTimer: ReturnType<typeof setTimeout> | null = null;
  private lastCount = 0;
  private countInitialized = false;

  protected readonly badgeLabel = computed(() => {
    const c = this.store.count();
    return c > 99 ? '99+' : String(c);
  });

  protected readonly ariaLabel = computed(() => {
    const c = this.store.count();
    return c > 0 ? `Reminders, ${c} due` : 'Reminders';
  });

  constructor() {
    effect(() => {
      const count = this.store.count();
      if (!this.countInitialized) {
        this.countInitialized = true;
        this.lastCount = count;
        return;
      }
      if (count > this.lastCount) {
        this.triggerPop();
        this.triggerRing();
      }
      this.lastCount = count;
    });

    this.destroyRef.onDestroy(() => {
      this.disposeOverlay();
      if (this.popTimer) clearTimeout(this.popTimer);
      if (this.ringTimer) clearTimeout(this.ringTimer);
    });
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.disposeOverlay();
  }

  protected toggle(event: MouseEvent): void {
    if (this.overlayRef) {
      this.disposeOverlay();
      return;
    }

    event.stopPropagation();
    event.preventDefault();

    this.openOverlay(event);
  }

  private openOverlay(event: MouseEvent): void {
    const trigger = event.currentTarget as HTMLElement;
    const rect = trigger.getBoundingClientRect();
    const hasPoint = event.clientX > 0 || event.clientY > 0;
    const originX = hasPoint ? event.clientX : rect.left + rect.width / 2;
    const originY = hasPoint ? event.clientY : rect.top + rect.height / 2;

    this.store.loadPanel();

    const positionStrategy = this.overlay
      .position()
      .flexibleConnectedTo(trigger)
      .withPositions([
        { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 8 },
        { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -8 },
      ])
      .withPush(true);

    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 360;
    const panelWidth = Math.min(360, Math.max(280, viewportWidth - 24));

    this.overlayRef = this.overlay.create({
      positionStrategy,
      width: panelWidth,
      hasBackdrop: true,
      backdropClass: 'cdk-overlay-transparent-backdrop',
      scrollStrategy: this.overlay.scrollStrategies.reposition(),
    });

    const ref = this.overlayRef.attach(new ComponentPortal(ReminderPanelComponent));
    ref.setInput('originX', originX);
    ref.setInput('originY', originY);

    ref.instance.closed.subscribe(() => this.disposeOverlay());
    ref.instance.createReminder.subscribe(() => {
      this.disposeOverlay();
      this.createOpen.set(true);
    });

    this.overlayRef.backdropClick().subscribe(() => this.disposeOverlay());

    this.isOpen.set(true);
  }

  private disposeOverlay(): void {
    if (this.overlayRef) {
      this.overlayRef.dispose();
      this.overlayRef = null;
    }
    this.isOpen.set(false);
  }

  private triggerPop(): void {
    if (this.popTimer) clearTimeout(this.popTimer);
    this.popping.set(false);
    setTimeout(() => {
      this.popping.set(true);
      this.popTimer = setTimeout(() => this.popping.set(false), 340);
    }, 0);
  }

  private triggerRing(): void {
    if (this.ringTimer) clearTimeout(this.ringTimer);
    this.ringing.set(false);
    setTimeout(() => {
      this.ringing.set(true);
      this.ringTimer = setTimeout(() => this.ringing.set(false), 720);
    }, 0);
  }
}
