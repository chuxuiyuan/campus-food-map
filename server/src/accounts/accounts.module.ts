import { Global, Module } from '@nestjs/common';
import { AccountStatusService } from './account-status.service';

@Global()
@Module({
  providers: [AccountStatusService],
  exports: [AccountStatusService],
})
export class AccountsModule {}
