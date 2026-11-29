import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Roles } from '../auth/decorators';
import { CategoryService } from './category.service';
import { CreateCategoryRequest, type CategoryResponse } from './dto';

@Controller('api/categories')
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  @Get()
  list(): Promise<CategoryResponse[]> {
    return this.categoryService.listAll();
  }

  @Post()
  @HttpCode(201)
  @Roles('OWNER', 'MANAGER')
  create(@Body() request: CreateCategoryRequest): Promise<CategoryResponse> {
    return this.categoryService.create(request);
  }
}
