import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CategoryDrilldownComponent } from './category-drilldown.component';

describe('CategoryDrilldownComponent', () => {
  let component: CategoryDrilldownComponent;
  let fixture: ComponentFixture<CategoryDrilldownComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CategoryDrilldownComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CategoryDrilldownComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
