package com.smartstock.smartstock_api.supplier;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api")
public class SupplierController {

    private final SupplierService supplierService;

    public SupplierController(SupplierService supplierService) {
        this.supplierService = supplierService;
    }

    @GetMapping("/suppliers")
    public List<SupplierResponse> list() {
        return supplierService.listAll();
    }

    @PostMapping("/suppliers")
    @PreAuthorize("hasAnyRole('OWNER','MANAGER')")
    @ResponseStatus(HttpStatus.CREATED)
    public SupplierResponse create(@Valid @RequestBody SupplierRequest request) {
        return supplierService.create(request);
    }

    @PutMapping("/suppliers/{id}")
    @PreAuthorize("hasAnyRole('OWNER','MANAGER')")
    public SupplierResponse update(@PathVariable Long id,
                                   @Valid @RequestBody SupplierRequest request) {
        return supplierService.update(id, request);
    }

    @DeleteMapping("/suppliers/{id}")
    @PreAuthorize("hasAnyRole('OWNER','MANAGER')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deactivate(@PathVariable Long id) {
        supplierService.deactivate(id);
    }

    @GetMapping("/supplier-items")
    public List<SupplierItemResponse> listSupplierItems(
            @RequestParam(required = false) Long itemId) {
        return supplierService.listSupplierItems(itemId);
    }

    @PostMapping("/supplier-items")
    @PreAuthorize("hasAnyRole('OWNER','MANAGER')")
    @ResponseStatus(HttpStatus.CREATED)
    public SupplierItemResponse createSupplierItem(
            @Valid @RequestBody SupplierItemRequest request) {
        return supplierService.createSupplierItem(request);
    }

    @PutMapping("/supplier-items/{id}")
    @PreAuthorize("hasAnyRole('OWNER','MANAGER')")
    public SupplierItemResponse updateSupplierItem(
            @PathVariable Long id, @Valid @RequestBody SupplierItemRequest request) {
        return supplierService.updateSupplierItem(id, request);
    }
}
