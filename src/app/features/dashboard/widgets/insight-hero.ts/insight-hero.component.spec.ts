import { ComponentFixture, TestBed } from '@angular/core/testing';

import { InsightHeroComponent } from './insight-hero.component.ts';

describe('InsightHeroComponent', () => {
  let component: InsightHeroComponent;
  let fixture: ComponentFixture<InsightHeroComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InsightHeroComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(InsightHeroComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
