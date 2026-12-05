import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RenterDetailsDialogComponent } from './renter-details-dialog.component';

describe('RenterDetailsDialog', () => {
  let component: RenterDetailsDialogComponent;
  let fixture: ComponentFixture<RenterDetailsDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RenterDetailsDialogComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(RenterDetailsDialogComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
