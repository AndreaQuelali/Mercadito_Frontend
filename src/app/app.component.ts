import { Component, inject, OnInit, effect, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HeaderComponent } from './components/header/header.component';
import { Router, RouterOutlet, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { ToastComponent } from './components/toast/toast.component';
import { AssistantLauncherComponent } from './components/assistant/assistant-launcher.component';
import { SocketService } from './services/socket.service';
import { AuthService } from './services/auth.service';
import { ThemeService } from './services/theme.service';
import { FooterComponent } from './components/footer/footer.component';
import { NotificationService } from './services/notification.service';

@Component({
  standalone: true,
  selector: 'app-root',
  imports: [CommonModule, HeaderComponent, RouterOutlet, ToastComponent, AssistantLauncherComponent, FooterComponent],
  template: `
    <app-header *ngIf="showGlobalHeader()"></app-header>
    <router-outlet></router-outlet>
    <app-footer *ngIf="showFooter()"></app-footer>
    <app-toast></app-toast>
    <app-assistant-launcher></app-assistant-launcher>
  `,
  styleUrls: ['./app.component.css'],
})
export class AppComponent implements OnInit {
  private auth = inject(AuthService);
  private socket = inject(SocketService);
  private router = inject(Router);
  private theme = inject(ThemeService);
  private notifications = inject(NotificationService);

  showGlobalHeader = signal(true);
  showFooter = signal(true);

  constructor() {
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd)
    ).subscribe((e: NavigationEnd) => {
      this.updateHeaderVisibility(e.urlAfterRedirects || e.url);
    });

    effect(() => {
      if (this.auth.isLoggedIn()) {
        // untracked by design: refreshing must not re-run this effect
        queueMicrotask(() => this.notifications.start());
        setTimeout(() => this.socket.connect(), 1000);
      } else {
        this.socket.disconnect();
        this.notifications.reset();
      }
    });
  }

  ngOnInit(): void {
    this.theme.init();
    this.updateHeaderVisibility(this.router.url);
  }

  private updateHeaderVisibility(url: string): void {
    const path = url.split('?')[0];
    const hide =
      path === '/' ||
      path === '' ||
      path.startsWith('/auth') ||
      path === '/reset-password' ||
      path.startsWith('/dashboard');
    this.showGlobalHeader.set(!hide);
    // landing has its own footer; seller dashboard and auth screens stay clean
    this.showFooter.set(!(hide));
  }
}
