import { Module } from '@nestjs/common';
import { HandlersModule } from '../handlers/handlers.module';
import { SystemController } from './system.controller';
import { SystemService } from './system.service';

@Module({
  imports: [HandlersModule],
  controllers: [SystemController],
  providers: [SystemService],
})
export class SystemModule {}
