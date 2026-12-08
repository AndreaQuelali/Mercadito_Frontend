import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  standalone: true,
  selector: 'app-footer',
  imports: [RouterLink],
  template: `
    <footer class="app-footer" role="contentinfo">
      <div class="app-footer__inner">
        <span>© {{ year }} Mercadito</span>
        <nav aria-label="Información legal y ayuda">
          <a routerLink="/terminos">Términos</a>
          <a routerLink="/privacidad">Privacidad</a>
          <a routerLink="/ayuda">Ayuda</a>
        </nav>
      </div>
    </footer>
  `,
  styles: [`
    .app-footer { border-top: 1px solid rgba(128,128,128,.25); padding: 1.25rem 1rem; margin-top: 3rem; font-size: .875rem; }
    .app-footer__inner { max-width: 72rem; margin: 0 auto; display: flex; flex-wrap: wrap; gap: .75rem 1.5rem; justify-content: space-between; align-items: center; }
    nav { display: flex; gap: 1.25rem; }
    a { text-decoration: underline; text-underline-offset: 3px; }
  `],
})
export class FooterComponent {
  readonly year = new Date().getFullYear();
}
