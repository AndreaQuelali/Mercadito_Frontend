import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { ProductCard } from '../../components/product-card/product-card.component';
import { ProductService, SearchResult } from '../../services/products.service';
import { UiEmptyComponent } from '../../components/ui/ui-empty.component';
import { ProductsComponent, SEARCH_DEBOUNCE_MS } from './products.component';

const card = (id: number, name: string, price = 10, category = 'verduras', description = ''): ProductCard => ({
  id,
  name,
  description,
  price,
  unit: 'kilogramo',
  category,
  stock: 5,
  image: 'x.jpg',
});

const CATALOG = [
  card(1, 'Tomate', 8, 'verduras', 'rojo'),
  card(2, 'Lechuga', 5, 'verduras', 'hoja verde'),
  card(3, 'Queso fresco', 30, 'lacteos', 'del valle'),
];

describe('ProductsComponent search (SPEC 19)', () => {
  let fixture: ComponentFixture<ProductsComponent>;
  let component: ProductsComponent;
  let search: jasmine.Spy;
  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  function setup(searchImpl: (p: any) => any) {
    search = jasmine.createSpy('search').and.callFake(searchImpl);
    params$ = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      imports: [ProductsComponent],
      providers: [
        { provide: ProductService, useValue: { list: () => of(CATALOG), search } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { get queryParamMap() { return params$.value; } }, queryParamMap: params$.asObservable() },
        },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
      ],
    }).overrideComponent(ProductsComponent, {
      set: { imports: [CommonModule, FormsModule, UiEmptyComponent], schemas: [NO_ERRORS_SCHEMA] },
    });
    fixture = TestBed.createComponent(ProductsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const result = (...items: ProductCard[]): SearchResult => ({ mode: 'hybrid', items });
  const names = () => component.filtered().map((p) => p.name);

  it('does not search when there is no text and lists the whole catalog', fakeAsync(() => {
    setup(() => of(result()));
    tick(SEARCH_DEBOUNCE_MS);

    expect(search).not.toHaveBeenCalled();
    expect(names()).toEqual(['Lechuga', 'Queso fresco', 'Tomate']);
  }));

  it('searches once after the last key and shows the results in relevance order', fakeAsync(() => {
    setup(() => of(result(CATALOG[1], CATALOG[0])));

    for (const text of ['a', 'al', 'algo para una ensalada']) {
      component.onQueryChange(text);
      tick(100);
    }
    expect(search).not.toHaveBeenCalled();

    tick(SEARCH_DEBOUNCE_MS);

    expect(search).toHaveBeenCalledTimes(1);
    expect(search.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ q: 'algo para una ensalada', includeOutOfStock: true })
    );
    expect(component.sort()).toBe('relevance');
    expect(names()).toEqual(['Lechuga', 'Tomate']);
  }));

  it('sends the category and applies price and order on top of the results', fakeAsync(() => {
    setup(() => of(result(CATALOG[2], CATALOG[0], CATALOG[1])));
    component.selectCategory('verduras');
    component.onQueryChange('algo fresco');
    tick(SEARCH_DEBOUNCE_MS);

    expect(search.calls.mostRecent().args[0].category).toBe('verduras');

    component.onMinPriceChange(6);
    expect(names()).toEqual(['Tomate']);

    component.onMinPriceChange(null);
    component.onSortChange('price_asc');
    expect(names()).toEqual(['Lechuga', 'Tomate']);
  }));

  it('never shows the answer of an older query', fakeAsync(() => {
    const first = new Subject<SearchResult>();
    let calls = 0;
    setup(() => (++calls === 1 ? first : of(result(CATALOG[0]))));

    component.onQueryChange('queso');
    tick(SEARCH_DEBOUNCE_MS);
    component.onQueryChange('tomate');
    tick(SEARCH_DEBOUNCE_MS);
    first.next(result(CATALOG[2]));

    expect(names()).toEqual(['Tomate']);
  }));

  it('falls back to the simple filter when the semantic search finds nothing', fakeAsync(() => {
    setup(() => of(result()));
    component.onQueryChange('queso');
    tick(SEARCH_DEBOUNCE_MS);

    expect(component.searchResults()).toBeNull();
    expect(names()).toEqual(['Queso fresco']);
  }));

  it('falls back to the simple filter with a notice on 429', fakeAsync(() => {
    setup(() => throwError(() => new HttpErrorResponse({ status: 429 })));
    component.onQueryChange('tomate');
    tick(SEARCH_DEBOUNCE_MS);

    expect(names()).toEqual(['Tomate']);
    expect(component.searchNotice()).toContain('muchas búsquedas');
    expect(component.searching()).toBeFalse();
  }));

  it('falls back silently when the search service fails', fakeAsync(() => {
    setup(() => throwError(() => new HttpErrorResponse({ status: 503 })));
    component.onQueryChange('lechuga');
    tick(SEARCH_DEBOUNCE_MS);

    expect(names()).toEqual(['Lechuga']);
    expect(component.searchNotice()).toBeNull();
  }));

  it('goes back to the plain catalog when the text is cleared', fakeAsync(() => {
    setup(() => of(result(CATALOG[0])));
    component.onQueryChange('tomate');
    tick(SEARCH_DEBOUNCE_MS);
    component.onQueryChange('');

    expect(component.searchResults()).toBeNull();
    expect(component.sort()).toBe('name_asc');
    expect(names().length).toBe(3);
    tick(SEARCH_DEBOUNCE_MS);
    expect(search).toHaveBeenCalledTimes(1);
  }));

  it('does not override the order the person picked', fakeAsync(() => {
    setup(() => of(result(CATALOG[1], CATALOG[0])));
    component.onSortChange('price_desc');
    component.onQueryChange('verdura');
    tick(SEARCH_DEBOUNCE_MS);

    expect(component.sort()).toBe('price_desc');
    expect(names()).toEqual(['Tomate', 'Lechuga']);
  }));
});
