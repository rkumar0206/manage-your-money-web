import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RenterFormDialogComponent } from './renter-form-dialog.component';

describe('RenterFormDialog', () => {
  let component: RenterFormDialogComponent;
  let fixture: ComponentFixture<RenterFormDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RenterFormDialogComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(RenterFormDialogComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
