package com.smartstock.smartstock_api.item;

import com.smartstock.smartstock_api.common.ConflictException;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@Transactional
public class ItemService {

    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 100;
    private static final int QUANTITY_SCALE = 3;

    private final ItemRepository itemRepository;
    private final CategoryRepository categoryRepository;

    public ItemService(ItemRepository itemRepository, CategoryRepository categoryRepository) {
        this.itemRepository = itemRepository;
        this.categoryRepository = categoryRepository;
    }

    @Transactional(readOnly = true)
    public ItemPageResponse search(String query, Boolean active, int page, int size) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        String term = (query == null || query.isBlank())
                ? null
                : "%" + query.trim().toLowerCase(Locale.ROOT) + "%";

        Page<Item> result = itemRepository.search(
                term,
                active,
                PageRequest.of(safePage, safeSize, Sort.by("nameEn")));

        return new ItemPageResponse(
                result.getContent().stream().map(ItemResponse::from).toList(),
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages());
    }

    @Transactional(readOnly = true)
    public ItemResponse get(Long id) {
        return ItemResponse.from(findItem(id));
    }

    public ItemResponse create(CreateItemRequest req) {
        String sku = normalizeSku(req.sku());
        if (itemRepository.existsBySku(sku)) {
            throw new ConflictException("An item with SKU " + sku + " already exists");
        }

        Item item = new Item();
        item.setSku(sku);
        applyEditableFields(item, req.nameEn(), req.nameMs(), req.unit(),
                req.categoryId(), req.perishable(), req.safetyStock(), req.targetLevel(),
                req.reviewDays());
        // R2: new items start empty; stock arrives through stock movements.
        item.setQuantity(BigDecimal.ZERO.setScale(QUANTITY_SCALE, RoundingMode.HALF_UP));

        return ItemResponse.from(itemRepository.save(item));
    }

    public ItemResponse update(Long id, UpdateItemRequest req) {
        Item item = findItem(id);
        String sku = normalizeSku(req.sku());
        if (itemRepository.existsBySkuAndIdNot(sku, id)) {
            throw new ConflictException("An item with SKU " + sku + " already exists");
        }

        item.setSku(sku);
        applyEditableFields(item, req.nameEn(), req.nameMs(), req.unit(),
                req.categoryId(), req.perishable(), req.safetyStock(), req.targetLevel(),
                req.reviewDays());

        return ItemResponse.from(item);
    }

    /**
     * CSV import (TEST I3): a bad header rejects the whole file, otherwise valid rows
     * are saved and each bad row is reported with its line number.
     */
    public ItemImportResponse importCsv(MultipartFile file) {
        List<ItemImportResponse.RowError> errors = new ArrayList<>();
        List<Item> accepted = new ArrayList<>();
        Set<String> seenSkus = new HashSet<>();

        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8))) {
            String header = reader.readLine();
            if (header == null || !normalizeHeader(header).equals(EXPECTED_HEADER)) {
                throw new ConflictException(
                        "The header must be: " + String.join(",", EXPECTED_COLUMNS));
            }

            String line;
            int lineNumber = 1;
            while ((line = reader.readLine()) != null) {
                lineNumber++;
                if (line.isBlank()) continue;
                try {
                    Item item = itemFromCsv(splitCsv(line), seenSkus);
                    accepted.add(item);
                } catch (RuntimeException ex) {
                    errors.add(new ItemImportResponse.RowError(lineNumber, ex.getMessage()));
                }
            }
        } catch (IOException ex) {
            throw new ConflictException("The file could not be read.");
        }

        if (!accepted.isEmpty()) {
            itemRepository.saveAll(accepted);
        }
        return new ItemImportResponse(accepted.size(), errors);
    }

    private static final List<String> EXPECTED_COLUMNS = List.of(
            "sku", "name_en", "name_ms", "unit", "category", "perishable",
            "safety_stock", "target_level", "review_days");
    private static final String EXPECTED_HEADER = String.join(",", EXPECTED_COLUMNS);

    private Item itemFromCsv(List<String> fields, Set<String> seenSkus) {
        if (fields.size() != EXPECTED_COLUMNS.size()) {
            throw new BusinessImportException(
                    "Expected " + EXPECTED_COLUMNS.size() + " columns, found " + fields.size());
        }

        String sku = normalizeSku(fields.get(0));
        if (sku.isEmpty()) throw new BusinessImportException("SKU is required");
        if (sku.length() > 60) throw new BusinessImportException("SKU is longer than 60 characters");
        if (!seenSkus.add(sku)) throw new BusinessImportException("SKU appears twice in the file: " + sku);
        if (itemRepository.existsBySku(sku)) throw new BusinessImportException("An item with SKU " + sku + " already exists");

        String nameEn = field(fields, 1);
        if (nameEn.isEmpty()) throw new BusinessImportException("name_en is required");
        if (nameEn.length() > 200) throw new BusinessImportException("name_en is longer than 200 characters");

        String nameMs = field(fields, 2);
        if (nameMs.length() > 200) throw new BusinessImportException("name_ms is longer than 200 characters");

        String unit = field(fields, 3).toLowerCase(Locale.ROOT);
        if (unit.isEmpty()) throw new BusinessImportException("unit is required");
        if (unit.length() > 20) throw new BusinessImportException("unit is longer than 20 characters");

        Item item = new Item();
        item.setSku(sku);
        item.setNameEn(nameEn);
        item.setNameMs(nameMs.isEmpty() ? null : nameMs);
        item.setUnit(unit);
        item.setCategory(resolveCsvCategory(field(fields, 4)));
        item.setPerishable(parseBoolean(field(fields, 5)));
        item.setSafetyStock(parseQuantity(field(fields, 6), "safety_stock", true));
        item.setTargetLevel(parseQuantity(field(fields, 7), "target_level", false));
        int reviewDays = field(fields, 8).isEmpty() ? 7 : Integer.parseInt(field(fields, 8));
        if (reviewDays < 1) throw new BusinessImportException("review_days must be 1 or more");
        item.setReviewDays(reviewDays);
        item.setQuantity(BigDecimal.ZERO.setScale(QUANTITY_SCALE, RoundingMode.HALF_UP));
        item.setActive(true);
        return item;
    }

    private Category resolveCsvCategory(String name) {
        if (name.isEmpty()) return null;
        return categoryRepository.findByNameIgnoreCase(name)
                .orElseThrow(() -> new BusinessImportException("Unknown category: " + name));
    }

    private boolean parseBoolean(String value) {
        String normalized = value.toLowerCase(Locale.ROOT);
        if (normalized.isEmpty() || normalized.equals("false") || normalized.equals("no")) return false;
        if (normalized.equals("true") || normalized.equals("yes")) return true;
        throw new BusinessImportException("perishable must be true or false");
    }

    private BigDecimal parseQuantity(String value, String column, boolean defaultValue) {
        if (value.isEmpty()) {
            return defaultValue
                    ? BigDecimal.ZERO.setScale(QUANTITY_SCALE, RoundingMode.HALF_UP)
                    : null;
        }
        try {
            BigDecimal parsed = new BigDecimal(value);
            if (parsed.signum() < 0) throw new BusinessImportException(column + " cannot be negative");
            if (parsed.scale() > QUANTITY_SCALE) {
                throw new BusinessImportException(column + " allows at most 3 decimals");
            }
            return parsed.setScale(QUANTITY_SCALE, RoundingMode.HALF_UP);
        } catch (NumberFormatException ex) {
            throw new BusinessImportException(column + " must be a number");
        }
    }

    private String field(List<String> fields, int index) {
        return fields.get(index).trim();
    }

    private String normalizeHeader(String header) {
        return header.replace("\uFEFF", "").trim().toLowerCase(Locale.ROOT)
                .replace(" ", "");
    }

    // Minimal CSV reader: handles quoted values and doubled quotes inside them.
    List<String> splitCsv(String line) {
        List<String> fields = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i < line.length(); i++) {
            char ch = line.charAt(i);
            if (quoted) {
                if (ch == '"') {
                    if (i + 1 < line.length() && line.charAt(i + 1) == '"') {
                        current.append('"');
                        i++;
                    } else {
                        quoted = false;
                    }
                } else {
                    current.append(ch);
                }
            } else if (ch == '"') {
                quoted = true;
            } else if (ch == ',') {
                fields.add(current.toString());
                current.setLength(0);
            } else {
                current.append(ch);
            }
        }
        fields.add(current.toString());
        return fields;
    }

    /** Row-level import failure, reported against its line rather than as a 400. */
    static class BusinessImportException extends RuntimeException {
        BusinessImportException(String message) {
            super(message);
        }
    }

    // R20: soft delete. History (movements, PO lines) stays intact.
    public void deactivate(Long id) {
        findItem(id).setActive(false);
    }

    private Item findItem(Long id) {
        return itemRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Item not found: " + id));
    }

    private void applyEditableFields(Item item, String nameEn, String nameMs,
                                     String unit, Long categoryId, Boolean perishable,
                                     BigDecimal safetyStock, BigDecimal targetLevel,
                                     Integer reviewDays) {
        item.setNameEn(nameEn.trim());
        item.setNameMs(blankToNull(nameMs));
        item.setUnit(unit.trim().toLowerCase(Locale.ROOT));
        item.setCategory(resolveCategory(categoryId));
        item.setPerishable(Boolean.TRUE.equals(perishable));
        item.setSafetyStock(quantityOrZero(safetyStock));
        item.setTargetLevel(targetLevel == null
                ? null
                : targetLevel.setScale(QUANTITY_SCALE, RoundingMode.HALF_UP));
        item.setReviewDays(reviewDays == null ? 7 : reviewDays);
    }

    private Category resolveCategory(Long categoryId) {
        if (categoryId == null) return null;
        return categoryRepository.findById(categoryId)
                .orElseThrow(() -> new EntityNotFoundException("Category not found: " + categoryId));
    }

    private String normalizeSku(String sku) {
        return sku.trim().toUpperCase(Locale.ROOT);
    }

    private BigDecimal quantityOrZero(BigDecimal value) {
        return (value == null ? BigDecimal.ZERO : value)
                .setScale(QUANTITY_SCALE, RoundingMode.HALF_UP);
    }

    private String blankToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }
}
