import { Module } from '@nestjs/common';
import { OfficesController } from './offices/offices.controller.js';
import { OfficesRepository } from './offices/offices.repository.js';
import { OfficesService } from './offices/offices.service.js';
import { UserImportController } from './users/import/user-import.controller.js';
import { UserImportService } from './users/import/user-import.service.js';
import { UsersController } from './users/users.controller.js';
import { UsersRepository } from './users/users.repository.js';
import { UsersService } from './users/users.service.js';

@Module({
  controllers: [OfficesController, UserImportController, UsersController],
  providers: [OfficesRepository, OfficesService, UsersRepository, UsersService, UserImportService],
  exports: [OfficesService, UsersService],
})
export class OrganizationModule {}
