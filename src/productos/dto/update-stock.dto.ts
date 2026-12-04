import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

export class UpdateStockDto {
  @ApiProperty({
    description: 'Cantidad disponible en inventario',
    example: 25,
    minimum: 0,
  })
  @Type(() => Object)
  @IsInt()
  @Min(0)
  stock: number;
}
