import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { PropertyService } from '../../services/property.service';
import { Property } from '../../models/renters.model';
import { ScrollLockDirective } from '../../../shared/directives/scroll-lock.directive';

@Component({
  selector: 'app-property-form-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ScrollLockDirective],
  templateUrl: './property-form-dialog.component.html',
  styleUrl: './property-form-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertyFormDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly propertyService = inject(PropertyService);

  readonly propertyToEdit = input<Property | null>(null);

  readonly saved = output<void>();
  readonly cancelled = output<void>();

  protected readonly isEdit = computed(() => !!this.propertyToEdit());
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(255)]],
    address: ['', [Validators.required]],
  });

  protected get name() {
    return this.form.controls.name;
  }
  protected get address() {
    return this.form.controls.address;
  }

  constructor() {
    effect(() => {
      const prop = this.propertyToEdit();
      if (prop) {
        this.form.patchValue({
          name: prop.name,
          address: prop.address,
        });
      }
    });
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const payload = this.form.getRawValue();

    const req$ = this.isEdit()
      ? this.propertyService.updateProperty(this.propertyToEdit()!.id, payload)
      : this.propertyService.createProperty(payload);

    req$.pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: () => this.saved.emit(),
      error: (err) => this.errorMessage.set(err?.error?.message || 'Failed to save property.'),
    });
  }
}
