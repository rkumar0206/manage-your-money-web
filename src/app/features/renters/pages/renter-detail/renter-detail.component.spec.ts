import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RenterDetailComponent } from './renter-detail.component';

describe('RenterDetail', () => {
  let component: RenterDetailComponent;
  let fixture: ComponentFixture<RenterDetailComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RenterDetailComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(RenterDetailComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
