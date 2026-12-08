import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Asks for the reason of a moderation action before it runs. Every action is logged with it. */
@Component({
  selector: 'app-admin-reason',
  standalone: true,
  imports: [FormsModule],
  template: `
    <form (ngSubmit)="submit()" class="ui-panel space-y-3 mt-3" aria-label="Confirmar acción">
      <p class="font-semibold m-0">{{ title }}</p>
      <label class="block">
        <span class="text-sm text-text-muted">Motivo (queda en el registro)</span>
        <input class="ui-input w-full" name="reason" [(ngModel)]="reason" maxlength="300" autocomplete="off" />
      </label>
      <div class="flex gap-2">
        <button type="submit" class="ui-btn ui-btn-sm" [class.ui-btn-danger]="danger" [disabled]="busy || !reason.trim()">
          {{ confirmText }}
        </button>
        <button type="button" class="ui-btn ui-btn-sm ui-btn-ghost" (click)="cancel.emit()">Cancelar</button>
      </div>
    </form>
  `,
})
export class AdminReasonComponent {
  @Input() title = '';
  @Input() confirmText = 'Confirmar';
  @Input() danger = false;
  @Input() busy = false;
  @Output() confirmed = new EventEmitter<string>();
  @Output() cancel = new EventEmitter<void>();
  reason = '';

  submit(): void {
    const reason = this.reason.trim();
    if (reason) this.confirmed.emit(reason);
  }
}
