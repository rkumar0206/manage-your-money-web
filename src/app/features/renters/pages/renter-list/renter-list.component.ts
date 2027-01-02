import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { RenterService } from '../../services/renter.service';
import { Property, RenterResponse } from '../../models/renters.model';
import { RenterFormDialogComponent } from '../../components/renter-form-dialog/renter-form-dialog.component';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { RenterDetailsDialogComponent } from '../../components/renter-details-dialog/renter-details-dialog.component';
import { PropertyService } from '../../services/property.service';
import { DATE_RANGE_PRESETS, DateRangePreset } from '../../../expense/models/expense.model';
import { FormsModule } from '@angular/forms';
import { InrCurrencyPipe } from '../../../shared/pipes/inr-currency.pipe';

@Component({
  selector: 'app-renter-list',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    RenterFormDialogComponent,
    ConfirmDialogComponent,
    RenterDetailsDialogComponent,
    FormsModule,
    InrCurrencyPipe,
  ],
  templateUrl: './renter-list.component.html',
  styleUrl: './renter-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RenterListComponent {
  private readonly renterService = inject(RenterService);
  private readonly propertyService = inject(PropertyService);

  // Comes from URL /renters/property/:propertyId
  readonly propertyId = input.required<string>();

  protected readonly renters = signal<RenterResponse[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly property = signal<Property | null>(null); // <-- Store property details
  protected readonly dateRange = signal<DateRangePreset>('THIS_MONTH'); // <-- Add filter state
  protected readonly presets = DATE_RANGE_PRESETS;

  // Dialog State
  protected readonly isFormOpen = signal(false);
  protected readonly renterToEdit = signal<RenterResponse | null>(null);
  protected readonly deleteTarget = signal<RenterResponse | null>(null);
  protected readonly isDeleting = signal(false);

  // Derive property name from the first renter (if any exist)
  protected readonly propertyName = computed(() => {
    return this.renters().length > 0 ? this.renters()[0].propertyName : 'Property Renters';
  });

  protected readonly viewDetailsTarget = signal<RenterResponse | null>(null);

  // Track which renter's status is currently being updated
  protected readonly updatingStatusId = signal<number | null>(null);

  // In renter-list.component.ts
  protected readonly activeRenters = computed(() =>
    this.renters().filter((r) => r.status === 'ACTIVE'),
  );
  protected readonly inactiveRenters = computed(() =>
    this.renters().filter((r) => r.status === 'INACTIVE'),
  );

  constructor(private router: Router) {
    effect(() => {
      const pId = Number(this.propertyId());
      const range = this.dateRange();

      if (pId) {
        this.loadRenters(pId);
        this.loadPropertyStats(pId, range); // <-- Fetch property stats on filter change
      }
    });
  }

  private loadPropertyStats(propertyId: number, range: DateRangePreset): void {
    this.propertyService.getPropertyById(propertyId, range).subscribe({
      next: (prop) => this.property.set(prop),
    });
  }

  protected loadRenters(propertyId: number): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.renterService
      .getRentersByProperty(propertyId)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (data) => this.renters.set(data ?? []),
        error: () => this.errorMessage.set('Could not load renters.'),
      });
  }

  protected openCreateForm(): void {
    this.renterToEdit.set(null);
    this.isFormOpen.set(true);
  }

  protected goToRenter(renterId: number): void {
    this.router.navigate(['/renters/renter', renterId]);
  }

  protected openEditForm(renter: RenterResponse, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.renterToEdit.set(renter);
    this.isFormOpen.set(true);
  }

  protected openDeleteConfirm(renter: RenterResponse, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.deleteTarget.set(renter);
  }

  protected formatDate(iso: string | null | undefined): string {
    if (!iso) return 'No payments yet';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'No payments yet';
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
  }

  protected onFormSaved(): void {
    this.isFormOpen.set(false);
    this.loadRenters(Number(this.propertyId()));
  }

  protected confirmDelete(): void {
    const target = this.deleteTarget();
    if (!target) return;

    this.isDeleting.set(true);
    this.renterService
      .deleteRenter(target.id)
      .pipe(finalize(() => this.isDeleting.set(false)))
      .subscribe({
        next: () => {
          this.deleteTarget.set(null);
          this.loadRenters(Number(this.propertyId()));
        },
        error: () => alert('Failed to delete renter.'),
      });
  }

  protected readonly Number = Number;

  protected openDetails(renter: RenterResponse, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.viewDetailsTarget.set(renter);
  }

  protected toggleStatus(renter: RenterResponse, event: Event): void {
    event.preventDefault();
    event.stopPropagation();

    if (this.updatingStatusId() === renter.id) return; // Prevent double clicks

    this.updatingStatusId.set(renter.id);

    this.renterService
      .updateRenterStatus(renter.id)
      .pipe(finalize(() => this.updatingStatusId.set(null)))
      .subscribe({
        next: () => {
          // Optimistically update the local list so the UI feels instant
          this.renters.update((list) =>
            list.map((r) =>
              r.id === renter.id
                ? { ...r, status: r.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }
                : r,
            ),
          );
        },
        error: () => alert('Failed to update renter status.'),
      });
  }
}
