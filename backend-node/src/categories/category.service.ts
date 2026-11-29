import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { ConflictError } from '../common/errors';
import { DbService } from '../db/db.service';
import { toCategoryResponse } from './category.mapper';
import type { CategoryResponse, CreateCategoryRequest } from './dto';

@Injectable()
export class CategoryService {
  constructor(private readonly db: DbService) {}

  /** `findAll(Sort.by("name"))` in CategoryService. */
  async listAll(): Promise<CategoryResponse[]> {
    const rows = await this.db.db
      .selectFrom('categories')
      .select(['id', 'name'])
      .orderBy('name', 'asc')
      .execute();
    return rows.map(toCategoryResponse);
  }

  async create(request: CreateCategoryRequest): Promise<CategoryResponse> {
    // CategoryService trims first, then checks ignore-case, and the message
    // uses the trimmed name.
    const name = request.name.trim();
    const existing = await this.db.db
      .selectFrom('categories')
      .select('id')
      .where(sql<boolean>`lower(name) = lower(${name})`)
      .executeTakeFirst();
    if (existing) {
      throw new ConflictError(`Category already exists: ${name}`);
    }

    const row = await this.db.db
      .insertInto('categories')
      .values({ name })
      .returning(['id', 'name'])
      .executeTakeFirstOrThrow();
    return toCategoryResponse(row);
  }
}
