import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpEvent, HttpEventType } from '@angular/common/http';
import { Observable, filter, map } from 'rxjs';
import { environment } from '../../environments/environment';

export const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export const UPLOAD_ACCEPT = 'image/jpeg,image/png,image/webp';
const ALLOWED_TYPES = new Set(UPLOAD_ACCEPT.split(','));

export interface UploadedImage {
  id: string;
  url: string;
  thumbUrl: string;
}

export type UploadEvent =
  | { kind: 'progress'; percent: number }
  | { kind: 'done'; image: UploadedImage };

/** What is wrong with the file before sending it, or null when it can go (the server checks again) */
export function validateImageFile(file: Pick<File, 'type' | 'size'>): string | null {
  if (file.size === 0) return 'El archivo está vacío.';
  if (!ALLOWED_TYPES.has(file.type)) return 'Elige una imagen JPG, PNG o WebP.';
  if (file.size > UPLOAD_MAX_BYTES) return 'La imagen pesa más de 5 MB. Elige una más liviana.';
  return null;
}

/** The message to show for a failed upload, from the status the server answered */
export function uploadErrorMessage(status: number | undefined): string {
  switch (status) {
    case 400: return 'Ese archivo no es una imagen válida (JPG, PNG o WebP).';
    case 401: return 'Tu sesión venció. Inicia sesión de nuevo.';
    case 413: return 'La imagen pesa más de 5 MB. Elige una más liviana.';
    case 429: return 'Subiste muchas imágenes seguidas. Espera un momento e intenta de nuevo.';
    default: return 'No se pudo subir la imagen. Intenta de nuevo.';
  }
}

@Injectable({ providedIn: 'root' })
export class UploadService {
  private http = inject(HttpClient);

  /** Uploads one image, reporting progress; the last event carries the URLs */
  upload(file: File): Observable<UploadEvent> {
    const body = new FormData();
    body.append('file', file);
    return this.http
      .post<{ data: UploadedImage }>(`${environment.apiUrl}/upload/image`, body, { reportProgress: true, observe: 'events' })
      .pipe(
        map((event: HttpEvent<{ data: UploadedImage }>): UploadEvent | null => {
          if (event.type === HttpEventType.UploadProgress) {
            const percent = event.total ? Math.round((event.loaded / event.total) * 100) : 0;
            return { kind: 'progress', percent: Math.min(percent, 99) };
          }
          if (event.type === HttpEventType.Response && event.body) return { kind: 'done', image: event.body.data };
          return null;
        }),
        filter((e): e is UploadEvent => e !== null)
      );
  }
}
