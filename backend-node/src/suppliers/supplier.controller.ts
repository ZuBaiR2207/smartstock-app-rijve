import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Roles } from '../auth/decorators';
import {
  SupplierItemRequest,
  SupplierRequest,
  type SupplierItemResponse,
  type SupplierResponse,
} from './dto';
import { SupplierService } from './supplier.service';

@Controller('api')
export class SupplierController {
  constructor(private readonly supplierService: SupplierService) {}

  @Get('suppliers')
  list(): Promise<SupplierResponse[]> {
    return this.supplierService.listAll();
  }

  @Post('suppliers')
  @HttpCode(201)
  @Roles('OWNER', 'MANAGER')
  create(@Body() request: SupplierRequest): Promise<SupplierResponse> {
    return this.supplierService.create(request);
  }

  @Put('suppliers/:id')
  @Roles('OWNER', 'MANAGER')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() request: SupplierRequest,
  ): Promise<SupplierResponse> {
    return this.supplierService.update(id, request);
  }

  @Delete('suppliers/:id')
  @HttpCode(204)
  @Roles('OWNER', 'MANAGER')
  async deactivate(@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.supplierService.deactivate(id);
  }

  @Get('supplier-items')
  listSupplierItems(
    @Query('itemId', new ParseIntPipe({ optional: true })) itemId?: number,
  ): Promise<SupplierItemResponse[]> {
    return this.supplierService.listSupplierItems(itemId);
  }

  @Post('supplier-items')
  @HttpCode(201)
  @Roles('OWNER', 'MANAGER')
  createSupplierItem(@Body() request: SupplierItemRequest): Promise<SupplierItemResponse> {
    return this.supplierService.createSupplierItem(request);
  }

  @Put('supplier-items/:id')
  @Roles('OWNER', 'MANAGER')
  updateSupplierItem(
    @Param('id', ParseIntPipe) id: number,
    @Body() request: SupplierItemRequest,
  ): Promise<SupplierItemResponse> {
    return this.supplierService.updateSupplierItem(id, request);
  }
}
