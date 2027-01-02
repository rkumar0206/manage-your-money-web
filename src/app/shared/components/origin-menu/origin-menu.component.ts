import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { OriginMenuItem, OriginMenuPanelComponent } from './origin-menu-panel.component';

const DEFAULT_ICON =
  'M6.75 12a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM12.75 12a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM18.75 12a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z';

@Component({
  selector: 'app-origin-menu',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      :host {
        display: inline-flex;
        flex-shrink: 0;
      }
    `,
  ],
  template: `
    <button
      type="button"
      (click)="openMenu($event)"
      aria-haspopup="menu"
      [attr.aria-label]="ariaLabel()"
      class="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-slate-600 shadow-md backdrop-blur-sm transition-all duration-200 hover:bg-white hover:text-slate-900 hover:shadow-lg active:scale-95"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        stroke-width="2"
        stroke="currentColor"
        class="h-4 w-4"
      >
        <path stroke-linecap="round" stroke-linejoin="round" [attr.d]="triggerIconPath()" />
      </svg>
    </button>
  `,
})
export class OriginMenuComponent {
  readonly items = input.required<OriginMenuItem[]>();
  readonly ariaLabel = input('More actions');
  readonly triggerIconPath = input(DEFAULT_ICON);
  readonly panelWidthPx = input(176);

  readonly selected = output<string>();

  private readonly overlay = inject(Overlay);
  private readonly destroyRef = inject(DestroyRef);

  private overlayRef: OverlayRef | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.dispose());
  }

  protected openMenu(event: MouseEvent): void {
    event.stopPropagation();
    event.preventDefault();

    this.dispose();

    const trigger = event.currentTarget as HTMLElement;
    const rect = trigger.getBoundingClientRect();

    const hasPoint = event.clientX > 0 || event.clientY > 0;
    const originX = hasPoint ? event.clientX : rect.left + rect.width / 2;
    const originY = hasPoint ? event.clientY : rect.top + rect.height / 2;

    const positionStrategy = this.overlay
      .position()
      .flexibleConnectedTo(trigger)
      .withPositions([
        { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
        { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
      ])
      .withPush(true);

    this.overlayRef = this.overlay.create({
      positionStrategy,
      hasBackdrop: true,
      backdropClass: 'cdk-overlay-transparent-backdrop',
      scrollStrategy: this.overlay.scrollStrategies.reposition(),
    });

    const ref = this.overlayRef.attach(new ComponentPortal(OriginMenuPanelComponent));
    ref.setInput('items', this.items());
    ref.setInput('originX', originX);
    ref.setInput('originY', originY);
    ref.setInput('panelWidthPx', this.panelWidthPx());

    ref.instance.selected.subscribe((id: string) => {
      this.dispose();
      this.selected.emit(id);
    });
    ref.instance.closed.subscribe(() => this.dispose());
    this.overlayRef.backdropClick().subscribe(() => this.dispose());
  }

  private dispose(): void {
    this.overlayRef?.dispose();
    this.overlayRef = null;
  }
}
