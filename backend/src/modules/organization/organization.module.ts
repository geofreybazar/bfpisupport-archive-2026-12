import { Module } from '@nestjs/common';
import { OfficesController } from './offices/offices.controller.js';
import { OfficesRepository } from './offices/offices.repository.js';
import { OfficesService } from './offices/offices.service.js';

@Module({
  controllers: [OfficesController],
  providers: [OfficesRepository, OfficesService],
  exports: [OfficesService],
})
export class OrganizationModule {}
