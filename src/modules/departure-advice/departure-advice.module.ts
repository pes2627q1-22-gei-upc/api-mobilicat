import { Module } from '@nestjs/common';
import { RoutesModule } from '../routes/routes.module';
import { DepartureAdviceController } from './departure-advice.controller';
import { DepartureAdviceService } from './departure-advice.service';

@Module({
  imports: [RoutesModule],
  controllers: [DepartureAdviceController],
  providers: [DepartureAdviceService],
})
export class DepartureAdviceModule {}
