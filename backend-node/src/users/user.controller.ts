import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Roles } from '../auth/decorators';
import { CurrentUser } from '../auth/jwt-auth.guard';
import type { AuthUser } from '../auth/password';
import { CreateUserRequest, PatchUserRequest } from './dto';
import { UserService } from './user.service';

@Controller('api/users')
@Roles('OWNER')
export class UserController {
  constructor(private readonly service: UserService) {}

  @Get()
  list() {
    return this.service.listAll();
  }

  @Post()
  @HttpCode(201)
  create(@Body() request: CreateUserRequest) {
    return this.service.create(request);
  }

  @Patch(':id')
  patch(
    @Param('id', ParseIntPipe) id: number,
    @Body() request: PatchUserRequest,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.patch(id, request, user.id);
  }
}
