import type { LeadStatus } from "@/app/lib/constants/leadStatus";

export interface Lead {
  _id: string;
  name: string;
  email: string;
  phoneNo: string;
  status: LeadStatus;
  leadSource: string;
  /** Form-specific fields as {"Field Label": value} pairs */
  formData?: Record<string, string> | null;
  createdAt: string;
  updatedAt: string;
}