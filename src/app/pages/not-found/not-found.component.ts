import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Meta, Title } from '@angular/platform-browser';

@Component({
  standalone: true,
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <main class="nf">
      <p class="nf__code">404</p>
      <h1>No encontramos esta página</h1>
      <p>Puede que el enlace esté roto o que la página ya no exista.</p>
      <div class="nf__links">
        <a routerLink="/">Ir al inicio</a>
        <a routerLink="/products">Ver productos</a>
        <a routerLink="/ayuda">Ayuda</a>
      </div>
    </main>
  `,
  styles: [`
    .nf { max-width: 36rem; margin: 5rem auto; padding: 0 1rem; text-align: center; }
    .nf__code { font-size: 4rem; font-weight: 800; opacity: .25; }
    h1 { font-size: 1.75rem; font-weight: 700; margin: .5rem 0; }
    .nf__links { display: flex; gap: 1.25rem; justify-content: center; margin-top: 1.5rem; }
    a { text-decoration: underline; text-underline-offset: 3px; font-weight: 600; }
  `],
})
export class NotFoundComponent implements OnInit {
  private title = inject(Title);
  private meta = inject(Meta);
  ngOnInit(): void {
    this.title.setTitle('Página no encontrada · Mercadito');
    this.meta.updateTag({ name: 'robots', content: 'noindex' });
  }
}
