import { Component, EventEmitter, Input, OnDestroy, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { UPLOAD_ACCEPT, UploadService, uploadErrorMessage, validateImageFile } from '../../services/upload.service';

/**
 * Image field (SPEC 14): choose a file (gallery or camera on a phone) or drop it here, see a preview,
 * a progress bar and a readable error. It uploads right away and reports the final URL with
 * (valueChange); the parent form saves that URL when the person publishes.
 */
@Component({
  selector: 'ui-image-upload',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="space-y-2">
      <span class="ui-label" [id]="inputId + '-label'">{{ label }}</span>

      <div
        class="flex flex-wrap items-center gap-4 border-2 border-dashed p-4 transition-colors"
        [ngClass]="dragging() ? 'border-primary bg-surface-subtle' : 'border-border-medium'"
        (dragover)="onDragOver($event)"
        (dragleave)="dragging.set(false)"
        (drop)="onDrop($event)"
      >
        <div class="h-24 w-24 flex-none overflow-hidden bg-surface-subtle" [class.hidden]="!shown()">
          <img *ngIf="shown() as src" [src]="src" [alt]="previewAlt" class="h-full w-full object-cover" />
        </div>

        <div class="min-w-0 flex-1 space-y-2">
          <p class="text-sm text-text-muted">
            {{ shown() ? 'Puedes cambiar la imagen.' : 'Arrastra una foto aquí o elígela de tu dispositivo.' }}
            JPG, PNG o WebP, hasta 5 MB.
          </p>
          <div class="flex flex-wrap gap-2">
            <label [for]="inputId" class="ui-btn ui-btn-sm ui-btn-ghost cursor-pointer" [class.opacity-50]="uploading()">
              {{ shown() ? 'Cambiar imagen' : 'Elegir imagen' }}
            </label>
            <button *ngIf="value && !uploading()" type="button" class="ui-btn ui-btn-sm ui-btn-ghost" (click)="remove()">Quitar</button>
          </div>
          <input
            #fileInput
            [id]="inputId"
            type="file"
            class="sr-only"
            [accept]="accept"
            [disabled]="uploading()"
            [attr.aria-labelledby]="inputId + '-label'"
            (change)="onPick($event)"
          />
        </div>
      </div>

      <div
        *ngIf="uploading()"
        class="h-2 w-full overflow-hidden bg-surface-hover"
        role="progressbar"
        aria-label="Subiendo la imagen"
        aria-valuemin="0"
        aria-valuemax="100"
        [attr.aria-valuenow]="percent()"
      >
        <div class="h-full bg-primary transition-all" [style.width.%]="percent()"></div>
      </div>
      <p *ngIf="uploading()" class="sr-only" role="status">Subiendo la imagen, {{ percent() }} por ciento</p>

      <p *ngIf="error()" class="ui-alert-error" role="alert">{{ error() }}</p>
    </div>
  `,
})
export class UiImageUploadComponent implements OnDestroy {
  private uploads = inject(UploadService);

  /** URL of the current image ('' or null = none) */
  @Input() value: string | null | undefined = '';
  @Input() label = 'Imagen';
  @Input() previewAlt = 'Vista previa de la imagen';
  @Input() inputId = 'image-upload';
  @Output() valueChange = new EventEmitter<string>();
  /** True while a file is being sent: lets the parent block "Publicar" */
  @Output() busyChange = new EventEmitter<boolean>();

  readonly accept = UPLOAD_ACCEPT;
  dragging = signal(false);
  uploading = signal(false);
  percent = signal(0);
  error = signal<string | null>(null);
  /** Local preview of the file being sent, shown until the final URL arrives */
  private localPreview = signal<string | null>(null);
  shown = () => this.localPreview() ?? (this.value || null);
  private sub?: Subscription;

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.uploading()) this.dragging.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file && !this.uploading()) this.start(file);
  }

  onPick(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // picking the same file again must fire a change
    if (file) this.start(file);
  }

  remove(): void {
    this.error.set(null);
    this.valueChange.emit('');
  }

  start(file: File): void {
    const problem = validateImageFile(file);
    if (problem) {
      this.error.set(problem);
      return;
    }
    this.error.set(null);
    this.percent.set(0);
    this.setBusy(true);
    this.clearPreview();
    this.localPreview.set(URL.createObjectURL(file));

    this.sub?.unsubscribe();
    this.sub = this.uploads.upload(file).subscribe({
      next: (e) => {
        if (e.kind === 'progress') {
          this.percent.set(e.percent);
        } else {
          this.percent.set(100);
          this.clearPreview();
          this.setBusy(false);
          this.valueChange.emit(e.image.url);
        }
      },
      error: (err) => {
        this.clearPreview();
        this.setBusy(false);
        this.error.set(uploadErrorMessage(err?.status));
      },
    });
  }

  private setBusy(busy: boolean): void {
    this.uploading.set(busy);
    this.busyChange.emit(busy);
  }

  private clearPreview(): void {
    const url = this.localPreview();
    if (url) URL.revokeObjectURL(url);
    this.localPreview.set(null);
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.clearPreview();
  }
}
