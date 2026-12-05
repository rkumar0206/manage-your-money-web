import { ChangeDetectionStrategy, Component, HostListener, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { PropertyService } from '../../services/property.service';
import { Property } from '../../models/renters.model';
import { PropertyFormDialogComponent } from '../../components/property-form-dialog/property-form-dialog.component';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { PageTab, PageTabsComponent } from '../../../../shared/components/page-tabs/page-tabs.component';
import { DATE_RANGE_PRESETS, DateRangePreset } from '../../../expense/models/expense.model';
import { InrCurrencyPipe } from '../../../shared/pipes/inr-currency.pipe';

@Component({
  selector: 'app-property-list',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    PropertyFormDialogComponent,
    ConfirmDialogComponent,
    PageTabsComponent,
    InrCurrencyPipe,
  ],
  templateUrl: './property-list.component.html',
  styleUrl: './property-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertyListComponent {
  private readonly propertyService = inject(PropertyService);

  protected readonly tabs: PageTab[] = [
    { label: 'Properties', route: '/renters' },
    { label: 'Payments', route: '/renters/payments', comingSoon: true },
  ];

  protected readonly properties = signal<Property[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  // Dialog State
  protected readonly isFormOpen = signal(false);
  protected readonly propertyToEdit = signal<Property | null>(null);

  protected readonly deleteTarget = signal<Property | null>(null);
  protected readonly isDeleting = signal(false);

  // Menu State
  protected readonly openMenuId = signal<number | null>(null);

  constructor() {
    this.loadProperties();
  }

  protected loadProperties(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.propertyService
      .getProperties('ALL_TIME')
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (data) => this.properties.set(data ?? []),
        error: () => this.errorMessage.set('Could not load properties.'),
      });
  }

  // --- Actions ---
  protected toggleMenu(id: number, event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    this.openMenuId.update((cur) => (cur === id ? null : id));
  }

  @HostListener('document:click')
  protected closeMenus(): void {
    this.openMenuId.set(null);
  }

  protected openCreateForm(event?: Event): void {
    event?.stopPropagation();
    this.propertyToEdit.set(null);
    this.isFormOpen.set(true);
  }

  protected openEditForm(property: Property, event?: Event): void {
    event?.stopPropagation();
    event?.preventDefault();
    this.openMenuId.set(null);
    this.propertyToEdit.set(property);
    this.isFormOpen.set(true);
  }

  protected onFormSaved(): void {
    this.isFormOpen.set(false);
    this.loadProperties();
  }

  protected confirmDelete(): void {
    const target = this.deleteTarget();
    if (!target) return;

    this.isDeleting.set(true);
    this.propertyService
      .deleteProperty(target.id)
      .pipe(finalize(() => this.isDeleting.set(false)))
      .subscribe({
        next: () => {
          this.deleteTarget.set(null);
          this.loadProperties();
        },
        error: () => alert('Failed to delete property.'),
      });
  }

  // Toast state
  protected readonly toastMessage = signal<string | null>(null);

  protected showComingSoonToast(tabLabel: string): void {
    this.toastMessage.set(`${tabLabel} feature is coming soon!`);
    setTimeout(() => this.toastMessage.set(null), 3000);
  }

  protected formatIndianCurrency(
    value: number | null | undefined,
    decimalPlaces: number = 2,
  ): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: decimalPlaces, // Ensures exactly 2 decimal places
      maximumFractionDigits: decimalPlaces, // Caps it at 2 decimal places
    }).format(Number(value) || 0);
  }
}
