import { toCategoryResponse } from './category.mapper';

describe('toCategoryResponse', () => {
  it('maps the row without changing the id type', () => {
    expect(toCategoryResponse({ id: 7, name: 'Dry goods' })).toEqual({
      id: 7,
      name: 'Dry goods',
    });
  });
});
