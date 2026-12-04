import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RenterListComponent } from './renter-list.component';

describe('RenterList', () => {
  let component: RenterListComponent;
  let fixture: ComponentFixture<RenterListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RenterListComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(RenterListComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
