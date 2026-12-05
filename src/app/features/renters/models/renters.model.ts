// features/renters/models/renters.model.ts

export interface Property {
  id: number;
  name: string;
  address: string;
  created: string;
  modified: string;
  totalRenters: number;
  totalRevenue: number;
}
export interface PropertyRequest {
  name: string;
  address: string;
}

export interface RenterDocument {
  documentName: string;
  documentValue: string;
}

export interface RenterRequest {
  propertyId: number;
  name: string;
  mobileNumber: string;
  emailId?: string;
  roomNumber: string;
  occupation?: string;
  noOfFamilyMembers?: number;
  imageUrl?: string;
  documents?: RenterDocument[];
}

export interface RenterResponse {
  id: number;
  propertyId: number;
  propertyName: string;
  name: string;
  mobileNumber: string;
  emailId: string | null;
  roomNumber: string;
  occupation: string | null;
  noOfFamilyMembers: number;
  renterId: string | null;
  status: string;
  imageUrl: string | null;
  documents: RenterDocument[];
  created: string;
  modified: string;
  dueOrAdvanceAmount?: number;
  lastPaymentDate?: string | null;
  totalPaymentAmount?: number;
}
