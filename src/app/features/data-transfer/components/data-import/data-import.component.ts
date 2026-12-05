import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { finalize, Observable } from 'rxjs';
import { DataTransferService } from '../../services/data-transfer.service';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';

const ACCEPTED_EXTENSIONS = ['.json.gz', '.gz', '.json'];
const MAX_BYTES = 50 * 1024 * 1024;

@Component({
  selector: 'app-data-import',
  standalone: true,
  imports: [CommonModule, ConfirmDialogComponent],
  templateUrl: './data-import.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataImportComponent {
  private readonly transfer = inject(DataTransferService);

  readonly type = input.required<'expense' | 'renter'>();

  protected readonly isRenter = computed(() => this.type() === 'renter');
  protected readonly title = computed(() =>
    this.isRenter() ? 'Import Renter Data' : 'Import Expense Data',
  );
  protected readonly description = computed(() =>
    this.isRenter()
      ? 'Restore your properties, renters, and payments.'
      : 'Restore your categories and expenses.',
  );

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly isDragOver = signal(false);
  protected readonly isLoading = signal(false);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly confirmOpen = signal(false);

  // Renter specific logic
  protected readonly fromFirestore = signal(false);

  protected readonly accept = ACCEPTED_EXTENSIONS.join(',');

  // ---- Drag & drop ----
  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) this.considerFile(file);
  }

  protected onFileInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.considerFile(file);
    input.value = '';
  }

  private considerFile(file: File): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);

    if (file.size > MAX_BYTES) {
      this.errorMessage.set('File is larger than 50 MB. Please contact support.');
      this.selectedFile.set(null);
      return;
    }
    this.selectedFile.set(file);
  }

  protected clearFile(): void {
    this.selectedFile.set(null);
    this.errorMessage.set(null);
  }

  // ---- Submit flow ----

  protected requestImport(): void {
    // If Renter + From Firestore, no file needed
    if (this.isRenter() && this.fromFirestore()) {
      this.confirmOpen.set(true);
      return;
    }

    if (!this.selectedFile()) return;
    this.confirmOpen.set(true);
  }

  protected closeConfirm(): void {
    if (this.isLoading()) return;
    this.confirmOpen.set(false);
  }

  protected onConfirmImport(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    // FIX: Explicitly type req$ as an Observable
    let req$: Observable<any>;

    if (this.isRenter()) {
      req$ = this.transfer.importRenterData(this.fromFirestore(), this.selectedFile() || undefined);
    } else {
      const file = this.selectedFile();
      if (!file) {
        this.isLoading.set(false);
        return;
      }
      req$ = this.transfer.importExpenseData(file);
    }

    req$.pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: () => {
        this.confirmOpen.set(false);
        this.successMessage.set('Your data has been imported successfully.');
        this.selectedFile.set(null);
        this.fromFirestore.set(false);
      },
      error: () => {
        this.confirmOpen.set(false);
        this.errorMessage.set(
          'Import failed. The file may be corrupted or from an incompatible version.',
        );
      },
    });
  }

  protected formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}
