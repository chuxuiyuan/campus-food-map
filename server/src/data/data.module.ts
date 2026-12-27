import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Shop } from '../shops/entities/shop.entity';
import { ShopsModule } from '../shops/shops.module';
import { DataController } from './data.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Shop]), ShopsModule],
  controllers: [DataController],
})
export class DataModule {}
