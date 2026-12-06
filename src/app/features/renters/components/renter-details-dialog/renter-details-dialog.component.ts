import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RenterResponse } from '../../models/renters.model';
import { ScrollLockDirective } from '../../../shared/directives/scroll-lock.directive';

@Component({
  selector: 'app-renter-details-dialog',
  standalone: true,
  imports: [CommonModule, ScrollLockDirective],
  templateUrl: './renter-details-dialog.component.html',
  styleUrl: './renter-details-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RenterDetailsDialogComponent {
  readonly renter = input.required<RenterResponse>();
  readonly closed = output<void>();

  protected formatDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(iso);
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  }
}
