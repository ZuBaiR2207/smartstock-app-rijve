package com.smartstock.smartstock_api.supplier;

import com.smartstock.smartstock_api.common.ConflictException;
import com.smartstock.smartstock_api.item.ItemRepository;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class SupplierService {

    private final SupplierRepository supplierRepository;
    private final SupplierItemRepository supplierItemRepository;
    private final ItemRepository itemRepository;

    public SupplierService(SupplierRepository supplierRepository,
                           SupplierItemRepository supplierItemRepository,
                           ItemRepository itemRepository) {
        this.supplierRepository = supplierRepository;
        this.supplierItemRepository = supplierItemRepository;
        this.itemRepository = itemRepository;
    }

    @Transactional(readOnly = true)
    public List<SupplierResponse> listAll() {
        return supplierRepository.findByActiveTrueOrderByNameAsc().stream()
                .map(SupplierResponse::from)
                .toList();
    }

    public SupplierResponse create(SupplierRequest req) {
        if (supplierRepository.existsByNameIgnoreCase(req.name().trim())) {
            throw new ConflictException("Supplier already exists: " + req.name());
        }
        Supplier supplier = new Supplier();
        apply(supplier, req);
        return SupplierResponse.from(supplierRepository.save(supplier));
    }

    public SupplierResponse update(Long id, SupplierRequest req) {
        Supplier supplier = findSupplier(id);
        apply(supplier, req);
        return SupplierResponse.from(supplier);
    }

    public void deactivate(Long id) {
        findSupplier(id).setActive(false);
    }

    @Transactional(readOnly = true)
    public List<SupplierItemResponse> listSupplierItems(Long itemId) {
        List<SupplierItem> rows = itemId == null
                ? supplierItemRepository.findAllOrdered()
                : supplierItemRepository.findByItemIdOrdered(itemId);
        return rows.stream().map(SupplierItemResponse::from).toList();
    }

    public SupplierItemResponse createSupplierItem(SupplierItemRequest req) {
        if (supplierItemRepository.existsBySupplierIdAndItemId(req.supplierId(), req.itemId())) {
            throw new ConflictException("This item is already listed by that supplier");
        }
        SupplierItem supplierItem = new SupplierItem();
        apply(supplierItem, req);
        return SupplierItemResponse.from(supplierItemRepository.save(supplierItem));
    }

    public SupplierItemResponse updateSupplierItem(Long id, SupplierItemRequest req) {
        SupplierItem supplierItem = supplierItemRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Supplier item not found: " + id));
        apply(supplierItem, req);
        return SupplierItemResponse.from(supplierItem);
    }

    private void apply(SupplierItem supplierItem, SupplierItemRequest req) {
        supplierItem.setSupplier(findSupplier(req.supplierId()));
        supplierItem.setItem(itemRepository.findById(req.itemId())
                .orElseThrow(() -> new EntityNotFoundException("Item not found: " + req.itemId())));
        supplierItem.setUnitPrice(req.unitPrice());
        supplierItem.setLeadTimeDays(req.leadTimeDays());
        supplierItem.setPackSize(req.packSize());
        supplierItem.setMinOrderQty(req.minOrderQty());
        supplierItem.setPreferred(Boolean.TRUE.equals(req.preferred()));
    }

    private void apply(Supplier supplier, SupplierRequest req) {
        supplier.setName(req.name().trim());
        supplier.setPhone(blankToNull(req.phone()));
        supplier.setEmail(blankToNull(req.email()));
        supplier.setAddress(blankToNull(req.address()));
    }

    private Supplier findSupplier(Long id) {
        return supplierRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Supplier not found: " + id));
    }

    private String blankToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }
}
