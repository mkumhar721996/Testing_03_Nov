import { BadRequestException, Controller, Get, Inject, Query } from '@nestjs/common';
import { CurrentIdentity, type Identity } from '../capacity/identity';
import { RECORD_TYPES, type RecordType } from './audit.model';
import { AuditService, type AuditList } from './audit.service';

/** Read-only on purpose: no PUT, PATCH, POST or DELETE route exists for audit entries. */
@Controller()
export class AuditController {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  @Get('audit-entries')
  list(
    @CurrentIdentity() identity: Identity,
    @Query('recordType') recordType?: string,
    @Query('operatorId') operatorId?: string,
  ): Promise<AuditList> {
    if (recordType && !(RECORD_TYPES as readonly string[]).includes(recordType)) {
      throw new BadRequestException(`recordType must be one of ${RECORD_TYPES.join(', ')}`);
    }
    return this.audit.list(identity, { recordType: (recordType || undefined) as RecordType | undefined, operatorId });
  }
}
