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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles } from '../auth/decorators';
import { BusinessError } from '../common/errors';
import { ItemService } from './item.service';
import { CreateItemRequest, UpdateItemRequest } from './dto';

/** Spring's StringToBooleanConverter accepts these spellings. */
function parseBooleanParam(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined) return fallback;
  switch (raw.toLowerCase()) {
    case 'true':
    case 'on':
    case 'yes':
    case '1':
      return true;
    case 'false':
    case 'off':
    case 'no':
    case '0':
      return false;
    default:
      throw new BusinessError(`Failed to convert value of type 'java.lang.String' to required type 'boolean'`);
  }
}

function parseIntParam(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback;
  if (!/^[+-]?\d+$/.test(raw.trim())) {
    throw new BusinessError(`Failed to convert value of type 'java.lang.String' to required type 'int'`);
  }
  return Number.parseInt(raw, 10);
}

@Controller()
export class ItemController {
  constructor(private readonly service: ItemService) {}

  @Get('api/items')
  listItems(
    @Query('q') q?: string,
    @Query('active') activeRaw?: string,
    @Query('page') pageRaw?: string,
    @Query('size') sizeRaw?: string,
  ) {
    return this.service.search(
      q,
      parseBooleanParam(activeRaw, true),
      parseIntParam(pageRaw, 0),
      parseIntParam(sizeRaw, 20),
    );
  }

  @Get('api/items/:id')
  getItem(@Param('id', ParseIntPipe) id: number) {
    return this.service.get(id);
  }

  @Post('api/items')
  @Roles('OWNER', 'MANAGER')
  @HttpCode(201)
  createItem(@Body() req: CreateItemRequest) {
    return this.service.create(req);
  }

  @Put('api/items/:id')
  @Roles('OWNER', 'MANAGER')
  updateItem(@Param('id', ParseIntPipe) id: number, @Body() req: UpdateItemRequest) {
    return this.service.update(id, req);
  }

  @Post('api/items/import')
  @Roles('OWNER', 'MANAGER')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file'))
  importCsv(@UploadedFile() file?: { buffer?: Buffer }) {
    if (file?.buffer === undefined) {
      throw new BusinessError("Required part 'file' is not present.");
    }
    return this.service.importCsv(file.buffer);
  }

  @Delete('api/items/:id')
  @Roles('OWNER', 'MANAGER')
  @HttpCode(204)
  async deactivate(@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.service.deactivate(id);
  }
}
