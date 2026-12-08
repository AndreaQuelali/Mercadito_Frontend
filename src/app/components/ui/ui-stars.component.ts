import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

const STAR_PATH =
  'M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.006 5.404.434c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.434 2.082-5.005Z';

/**
 * Read-only stars (SPEC 15). The visual stars are decorative: the value is read out as text
 * ("4.5 de 5 estrellas, 12 reseñas") by screen readers.
 */
@Component({
  selector: 'ui-stars',
  standalone: true,
  imports: [CommonModule],
  host: { class: 'inline-flex items-center gap-2' },
  template: `
    <span class="inline-flex gap-0.5" role="img" [attr.aria-label]="label">
      <svg
        *ngFor="let on of stars"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="currentColor"
        class="flex-none"
        [style.width.px]="size"
        [style.height.px]="size"
        [ngClass]="on ? 'text-secondary' : 'text-border-medium'"
        aria-hidden="true"
      ><path fill-rule="evenodd" [attr.d]="path" clip-rule="evenodd" /></svg>
    </span>
    <span *ngIf="showText && value !== null" class="text-text-muted" aria-hidden="true">
      {{ value | number: '1.1-1' }}<ng-container *ngIf="count !== null"> ({{ count }})</ng-container>
    </span>
  `,
})
export class UiStarsComponent {
  /** Average or rating, 1 to 5. null = no reviews */
  @Input() value: number | null = null;
  /** Number of reviews, shown next to the stars and read out */
  @Input() count: number | null = null;
  @Input() size = 18;
  /** Show "4.5 (12)" next to the stars */
  @Input() showText = true;

  readonly path = STAR_PATH;

  get stars(): boolean[] {
    const filled = this.value === null ? 0 : Math.round(this.value);
    return [1, 2, 3, 4, 5].map((n) => n <= filled);
  }

  get label(): string {
    if (this.value === null) return 'Sin reseñas todavía';
    const base = `${this.value} de 5 estrellas`;
    if (this.count === null) return base;
    return `${base}, ${this.count} ${this.count === 1 ? 'reseña' : 'reseñas'}`;
  }
}

let nextId = 0;

/**
 * Rating input: five native radio buttons, so the keyboard (Tab, arrows) and screen readers work
 * without extra code. Each option is read out as "3 estrellas".
 */
@Component({
  selector: 'ui-star-input',
  standalone: true,
  imports: [CommonModule],
  styles: [
    `
      .star-input__radio:focus-visible + .star-input__label {
        outline: 2px solid var(--color-primary);
        outline-offset: 2px;
        border-radius: 4px;
      }
    `,
  ],
  template: `
    <fieldset class="m-0 border-0 p-0">
      <legend class="ui-label">{{ legend }}</legend>
      <div class="flex gap-1" (mouseleave)="hover = 0">
        <ng-container *ngFor="let n of options">
          <input
            type="radio"
            class="star-input__radio sr-only"
            [id]="uid + '-' + n"
            [name]="uid"
            [value]="n"
            [checked]="value === n"
            [disabled]="disabled"
            (change)="select(n)"
          />
          <label
            class="star-input__label cursor-pointer"
            [for]="uid + '-' + n"
            (mouseenter)="hover = n"
          >
            <span class="sr-only">{{ n }} {{ n === 1 ? 'estrella' : 'estrellas' }}</span>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="currentColor"
              class="h-8 w-8"
              [ngClass]="n <= (hover || value) ? 'text-secondary' : 'text-border-medium'"
              aria-hidden="true"
            ><path fill-rule="evenodd" [attr.d]="path" clip-rule="evenodd" /></svg>
          </label>
        </ng-container>
      </div>
    </fieldset>
  `,
})
export class UiStarInputComponent {
  @Input() value = 0;
  @Input() legend = 'Tu calificación';
  @Input() disabled = false;
  @Output() valueChange = new EventEmitter<number>();

  readonly options = [1, 2, 3, 4, 5];
  readonly path = STAR_PATH;
  readonly uid = `star-input-${nextId++}`;
  hover = 0;

  select(n: number): void {
    this.value = n;
    this.valueChange.emit(n);
  }
}
