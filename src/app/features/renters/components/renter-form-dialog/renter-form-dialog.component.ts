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
import { RenterService } from '../../services/renter.service';
import { RenterDocument, RenterRequest, RenterResponse } from '../../models/renters.model';
import { ScrollLockDirective } from '../../../shared/directives/scroll-lock.directive';

@Component({
  selector: 'app-renter-form-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ScrollLockDirective],
  templateUrl: './renter-form-dialog.component.html',
  styleUrl: './renter-form-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RenterFormDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly renterService = inject(RenterService);

  readonly propertyId = input.required<number>();
  readonly renterToEdit = input<RenterResponse | null>(null);

  readonly saved = output<void>();
  readonly cancelled = output<void>();

  protected readonly isEdit = computed(() => !!this.renterToEdit());
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    mobileNumber: ['', Validators.required],
    roomNumber: ['', Validators.required],
    emailId: [''],
    occupation: [''],
    noOfFamilyMembers: [1],
    imageUrl: [''], // <-- Add this
    documents: this.fb.array([]),
  });

  protected get documents() {
    return this.form.controls.documents as import('@angular/forms').FormArray;
  }

  constructor() {
    effect(() => {
      const renter = this.renterToEdit();
      if (renter) {
        this.form.patchValue({
          name: renter.name,
          mobileNumber: renter.mobileNumber,
          roomNumber: renter.roomNumber,
          emailId: renter.emailId || '',
          occupation: renter.occupation || '',
          noOfFamilyMembers: renter.noOfFamilyMembers,
          imageUrl: renter.imageUrl || '', // <-- Add this
        });

        // Populate Documents FormArray
        this.documents.clear();
        if (renter.documents) {
          renter.documents.forEach((doc) => {
            this.addDocument(doc.documentName, doc.documentValue);
          });
        }
      }
    });
  }

  // --- Document Array Management ---
  protected addDocument(name = '', value = ''): void {
    const docGroup = this.fb.nonNullable.group({
      documentName: [name, Validators.required],
      documentValue: [value, Validators.required],
    });
    this.documents.push(docGroup);
  }

  protected removeDocument(index: number): void {
    this.documents.removeAt(index);
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const formValue = this.form.getRawValue();

    // Cast the payload to RenterRequest and explicitly cast the documents array
    const payload: RenterRequest = {
      propertyId: this.propertyId(),
      name: formValue.name,
      mobileNumber: formValue.mobileNumber,
      roomNumber: formValue.roomNumber,
      emailId: formValue.emailId,
      occupation: formValue.occupation,
      noOfFamilyMembers: formValue.noOfFamilyMembers,
      imageUrl: formValue.imageUrl.trim() || undefined, // <-- Add this
      documents: formValue.documents as RenterDocument[],
    };

    const req$ = this.isEdit()
      ? this.renterService.updateRenter(this.renterToEdit()!.id, payload)
      : this.renterService.createRenter(payload);

    req$.pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: () => this.saved.emit(),
      error: (err) => this.errorMessage.set(err?.error?.message || 'Failed to save renter.'),
    });
  }

  protected getInitial(): string {
    const name = this.form.controls.name.value;
    return name ? name.charAt(0).toUpperCase() : '?';
  }
}
