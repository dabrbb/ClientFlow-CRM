import { Module } from '@nestjs/common';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { PrismaModule } from 'src/prisma/prisma.module';
import { UsersModule } from 'src/users/users.module';
import { InvitationsController } from './invitations.controller';
import { InvitationsRepository } from './invitations.repository';
import { InvitationsService } from './invitations.service';

@Module({
  imports: [PrismaModule, UsersModule],
  controllers: [InvitationsController],
  providers: [InvitationsRepository, InvitationsService, RolesGuard],
  exports: [InvitationsService],
})
export class InvitationsModule {}
