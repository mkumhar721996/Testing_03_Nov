export const ORGANIZATION_REPOSITORY = Symbol('ORGANIZATION_REPOSITORY');

export interface Organization {
  id: string;
  name: string;
  address: string;
  admin: { name: string; email: string };
  createdBy: string;
  financeContact: { role: string; name: string; email: string | null; phone: string | null };
}

export interface OrganizationRepository {
  /** Returns the stored organization, or null when no row has that id. Never writes. */
  findById(id: string): Promise<Organization | null>;
}
