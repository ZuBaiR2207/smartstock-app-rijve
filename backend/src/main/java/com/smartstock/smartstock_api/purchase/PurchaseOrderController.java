package com.smartstock.smartstock_api.purchase;

import com.smartstock.smartstock_api.user.User;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/purchase-orders")
public class PurchaseOrderController {

    private final PurchaseOrderService purchaseOrderService;
    private final AutoReorderService autoReorderService;

    public PurchaseOrderController(PurchaseOrderService purchaseOrderService,
                                   AutoReorderService autoReorderService) {
        this.purchaseOrderService = purchaseOrderService;
        this.autoReorderService = autoReorderService;
    }

    @GetMapping
    public List<PurchaseOrderResponse> list(
            @RequestParam(required = false) PurchaseOrderStatus status) {
        return purchaseOrderService.list(status);
    }

    @GetMapping("/{id}")
    public PurchaseOrderResponse get(@PathVariable Long id) {
        return purchaseOrderService.get(id);
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('OWNER','MANAGER')")
    @ResponseStatus(HttpStatus.CREATED)
    public PurchaseOrderResponse create(@Valid @RequestBody PurchaseOrderRequest request,
                                        @AuthenticationPrincipal User user) {
        return purchaseOrderService.create(request, user.getId());
    }

    @PostMapping("/from-suggestions")
    @PreAuthorize("hasAnyRole('OWNER','MANAGER')")
    @ResponseStatus(HttpStatus.CREATED)
    public FromSuggestionsResponse createFromSuggestions(
            @Valid @RequestBody FromSuggestionsRequest request,
            @AuthenticationPrincipal User user) {
        return purchaseOrderService.createFromSuggestions(request, user.getId());
    }

    /** Runs the same drafting the nightly job does, for anyone who does not want to wait. */
    @PostMapping("/auto-draft")
    @PreAuthorize("hasAnyRole('OWNER','MANAGER')")
    public AutoReorderResponse draftMissingOrders() {
        return autoReorderService.draftMissingOrders();
    }

    @PostMapping("/{id}/submit")
    @PreAuthorize("hasAnyRole('OWNER','MANAGER')")
    public PurchaseOrderResponse submit(@PathVariable Long id) {
        return purchaseOrderService.submit(id);
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("hasRole('OWNER')")
    public PurchaseOrderResponse approve(@PathVariable Long id,
                                         @AuthenticationPrincipal User user) {
        return purchaseOrderService.approve(id, user.getId());
    }

    @PostMapping("/{id}/reject")
    @PreAuthorize("hasRole('OWNER')")
    public PurchaseOrderResponse reject(@PathVariable Long id) {
        return purchaseOrderService.reject(id);
    }

    @PostMapping("/{id}/send")
    @PreAuthorize("hasAnyRole('OWNER','MANAGER')")
    public PurchaseOrderResponse send(@PathVariable Long id) {
        return purchaseOrderService.send(id);
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('OWNER','MANAGER')")
    public PurchaseOrderResponse cancel(@PathVariable Long id) {
        return purchaseOrderService.cancel(id);
    }

    @PostMapping("/{id}/receive")
    public ReceiveResponse receive(@PathVariable Long id,
                                   @Valid @RequestBody ReceiveRequest request,
                                   @AuthenticationPrincipal User user) {
        return purchaseOrderService.receive(id, request, user.getId());
    }
}
