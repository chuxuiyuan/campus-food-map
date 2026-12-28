import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ProfilesModule } from '../profiles/profiles.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SupabaseAuthService } from './supabase-auth.service';
import { SupabaseTokenService } from './supabase-token.service';

@Module({
  imports: [ProfilesModule, JwtModule.register({})],
  controllers: [AuthController],
  providers: [AuthService, SupabaseAuthService, SupabaseTokenService],
  exports: [SupabaseTokenService],
})
export class AuthModule {}
