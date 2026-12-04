import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PropertyFormDialogComponent } from './property-form-dialog.component';

describe('PropertyFormDialog', () => {
  let component: PropertyFormDialogComponent;
  let fixture: ComponentFixture<PropertyFormDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PropertyFormDialogComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PropertyFormDialogComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
