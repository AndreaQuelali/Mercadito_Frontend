import { Component, ComponentRef, ElementRef, OnDestroy, OnInit, ViewChild, ViewContainerRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AssistantService } from '../../services/assistant.service';
import type { AssistantPanelComponent } from './assistant-panel.component';

/** Pages that show the buying navbar and, with it, the assistant */
const MARKETPLACE_PATH = /^\/(home|products|product\/[^/]+|cart|checkout|orders)\/?$/;

export function isMarketplacePath(url: string): boolean {
  const path = url.split(/[?#]/)[0];
  return MARKETPLACE_PATH.test(path);
}

@Component({
  selector: 'app-assistant-launcher',
  standalone: true,
  imports: [CommonModule],
  template: `
    <ng-container *ngIf="visible()">
      <button
        #launcher
        id="assistant-launcher"
        type="button"
        class="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-[var(--radius)] bg-primary text-[color:var(--color-text-on-primary)] transition hover:-translate-y-0.5 hover:bg-primary-hover focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-light"
        [ngClass]="{ 'lg:right-[424px]': svc.open() }"
        aria-label="Abrir asistente de compras"
        aria-haspopup="dialog"
        [attr.aria-expanded]="svc.open()"
        aria-controls="assistant-panel"
        (click)="toggle()"
      >
        <svg viewBox="0 0 24 24" class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    </ng-container>
    <!-- The panel (the heaviest part of the assistant) is downloaded the first time it opens -->
    <ng-template #panelHost></ng-template>
  `,
})
export class AssistantLauncherComponent implements OnInit, OnDestroy {
  svc = inject(AssistantService);
  private router = inject(Router);

  @ViewChild('launcher') launcher?: ElementRef<HTMLButtonElement>;
  @ViewChild('panelHost', { read: ViewContainerRef, static: true }) private host!: ViewContainerRef;
  private panelRef?: ComponentRef<AssistantPanelComponent>;
  private loadingPanel = false;

  private url = signal(this.router.url);
  readonly visible = computed(() => this.svc.enabled() && isMarketplacePath(this.url()));

  constructor() {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => this.url.set(e.urlAfterRedirects || e.url));

    effect(() => {
      // On large screens the page makes room for the panel instead of sitting under it
      const show = this.visible() && this.svc.open();
      document.body.classList.toggle('assistant-open', show);
      untracked(() => void this.syncPanel(show));
    });
  }

  private async syncPanel(show: boolean): Promise<void> {
    if (!show) {
      this.panelRef?.destroy();
      this.panelRef = undefined;
      return;
    }
    if (this.panelRef || this.loadingPanel) return;
    this.loadingPanel = true;
    try {
      const { AssistantPanelComponent } = await import('./assistant-panel.component');
      // The person may have closed it while the file was downloading
      if (!(this.visible() && this.svc.open()) || this.panelRef) return;
      this.panelRef = this.host.createComponent(AssistantPanelComponent);
      this.panelRef.instance.close.subscribe(() => this.close());
    } finally {
      this.loadingPanel = false;
    }
  }

  ngOnDestroy(): void {
    this.panelRef?.destroy();
  }

  ngOnInit(): void {
    this.svc.loadStatus();
  }

  toggle(): void {
    if (this.svc.open()) this.close();
    else this.svc.openPanel();
  }

  close(): void {
    if (!this.svc.open()) return;
    this.svc.closePanel();
    // The panel is gone from the DOM after the next check; the button is always there
    this.launcher?.nativeElement.focus();
  }
}
