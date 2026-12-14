import { Module } from '@nestjs/common';
import { ApropClient } from './aprop.client';

/**
 * Integration with AProp! (FiveGuys), which estimates how crowded a place
 * will be from the events nearby. Used by /routes to sort the routes.
 */
@Module({
  providers: [ApropClient],
  exports: [ApropClient],
})
export class ApropModule {}
