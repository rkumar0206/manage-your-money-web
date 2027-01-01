import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../../../core/services/toast.service';
import { ToastItemComponent } from './toast-item.component';

@Component({
  selector: 'app-toast-stack',
  standalone: true,
  imports: [ToastItemComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-[70] flex flex-col items-center gap-2 px-4 md:bottom-6"
      aria-live="polite"
    >
      @for (t of toasts(); track t.id) {
        <app-toast-item [toast]="t" (dismissed)="onDismissed(t.id)" />
      }
    </div>
  `,
})
export class ToastStackComponent {
  private readonly toastService = inject(ToastService);
  protected readonly toasts = this.toastService.toasts;
  protected onDismissed(id: number): void {
    this.toastService.dismiss(id);
  }
}
